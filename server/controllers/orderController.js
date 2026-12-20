const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const Order = require("../models/Order");
const Product = require("../models/Product");
const User = require("../models/User");
const Coupon = require("../models/Coupon");
const Notification = require("../models/Notification");

function getProductNumericStock(product) {
    if (!product) return 0;
    if (typeof product.stock === "object" && product.stock !== null) {
        return Number(product.stock.quantity ?? product.stock.count ?? 0) || 0;
    }
    return Number(product.stock ?? 0) || 0;
}

function setProductNumericStock(product, nextStock) {
    const safeStock = Math.max(0, Math.floor(Number(nextStock) || 0));
    if (typeof product.stock === "object" && product.stock !== null) {
        product.stock = { ...product.stock, quantity: safeStock, count: safeStock };
        product.markModified("stock");
    } else {
        product.stock = safeStock;
    }
    product.inStock = safeStock > 0;
    return safeStock;
}

function escapeOrderRegex(str) {
    return String(str || "").replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
}
const WhatsAppDelivery = require("../models/WhatsAppDelivery");
const {
    sendWhatsAppMessage,
    sendWhatsAppDocument,
    getWhatsAppStatus,
    validatePhone,
    buildOrderConfirmationMessage,
    buildShipmentUpdateMessage,
    normalizeOrderStatus,
} = require("../services/whatsappService");
const {
    generateOrderInvoicePDF,
    INVOICES_DIR,
} = require("../services/invoiceService");

/* ================================================================
   HELPER: Attempt WhatsApp send with deduplication & retry safety
   ================================================================
   1. Check if an event with the same eventKey already exists.
   2. If it was already sent → return duplicate response.
   3. If it failed previously and retries remain → retry.
   4. If pending/processing → create or reuse the record.
   5. Attempt the send. Record sent/failed state.

   WhatsApp failures never throw to the caller — the order/status
   update is already saved. We only record the failure.
================================================================ */

async function attemptWhatsAppSend({
    eventKey,
    type,
    orderId,
    phone,
    customerName,
    messageText,
    documentPath,
    documentCaption,
    metadata,
}) {
    // ----------------------------------------------------------
    // 1. Validate phone
    // ----------------------------------------------------------
    const phoneResult = validatePhone(phone);
    if (!phoneResult.valid) {
        return {
            sent: false,
            duplicate: false,
            error: phoneResult.error,
            delivery: null,
        };
    }

    const normalizedPhone = phoneResult.normalized;

    // ----------------------------------------------------------
    // 2. Check for existing delivery record (idempotency)
    // ----------------------------------------------------------
    let delivery = await WhatsAppDelivery.findOne({ eventKey }).lean(false);

    if (delivery) {
        // Already sent successfully — do not resend
        if (delivery.status === "sent") {
            return {
                sent: true,
                duplicate: true,
                error: null,
                delivery: delivery.toObject ? delivery.toObject() : delivery,
            };
        }

        // Currently being processed by another request
        if (delivery.status === "processing") {
            return {
                sent: false,
                duplicate: true,
                error: "Message is currently being processed.",
                delivery: delivery.toObject ? delivery.toObject() : delivery,
            };
        }

        // Failed previously — check retry budget
        if (delivery.status === "failed") {
            if (delivery.attempts >= delivery.maxAttempts) {
                return {
                    sent: false,
                    duplicate: true,
                    error: `Max retry attempts (${delivery.maxAttempts}) reached. Last error: ${delivery.lastError}`,
                    delivery: delivery.toObject ? delivery.toObject() : delivery,
                };
            }
            // Allow retry — fall through to send
        }
    }

    // ----------------------------------------------------------
    // 3. Create or update delivery record → processing
    // ----------------------------------------------------------
    if (!delivery) {
        try {
            delivery = await WhatsAppDelivery.create({
                eventKey,
                type,
                orderId,
                phone: normalizedPhone,
                customerName,
                messageText,
                status: "processing",
                attempts: 0,
                metadata: metadata || {},
            });
        } catch (err) {
            // Duplicate key race condition — another request created it first
            if (err?.code === 11000) {
                delivery = await WhatsAppDelivery.findOne({ eventKey });
                if (delivery?.status === "sent") {
                    return {
                        sent: true,
                        duplicate: true,
                        error: null,
                        delivery: delivery.toObject ? delivery.toObject() : delivery,
                    };
                }
            } else {
                console.error("WhatsApp delivery record creation failed:", err.message);
                return { sent: false, duplicate: false, error: err.message, delivery: null };
            }
        }
    }

    // Mark as processing
    delivery.status = "processing";
    delivery.attempts = (delivery.attempts || 0) + 1;
    delivery.lastAttemptAt = new Date();
    await delivery.save();

    // ----------------------------------------------------------
    // 4. Check WhatsApp readiness
    // ----------------------------------------------------------
    const waStatus = getWhatsAppStatus();
    if (!waStatus.ready) {
        delivery.status = "failed";
        delivery.lastError = "WhatsApp is not connected.";
        await delivery.save();
        return {
            sent: false,
            duplicate: false,
            error: "WhatsApp is not connected.",
            delivery: delivery.toObject(),
        };
    }

    // ----------------------------------------------------------
    // 5. Send message
    // ----------------------------------------------------------
    try {
        await sendWhatsAppMessage(normalizedPhone, messageText);

        let documentSent = false;
        let docErrorMsg = "";
        if (documentPath && fs.existsSync(documentPath)) {
            try {
                await sendWhatsAppDocument(
                    normalizedPhone,
                    documentPath,
                    documentCaption || `ShopKart Tax Invoice - Order #${orderId}`,
                    `ShopKart_Invoice_${orderId}.pdf`
                );
                documentSent = true;
                console.log(`[WhatsApp] Invoice document sent for order ${orderId} to ${normalizedPhone}`);
            } catch (docErr) {
                docErrorMsg = String(docErr?.message || "Document send failed");
                console.error(`[WhatsApp] Failed to attach document for order ${orderId}:`, docErrorMsg);
            }
        }

        delivery.hasDocument = documentSent;
        if (documentSent && documentPath) {
            delivery.documentPath = documentPath;
        }
        delivery.status = "sent";
        delivery.sentAt = new Date();
        delivery.lastError = docErrorMsg;
        await delivery.save();

        console.log(`[WhatsApp] ${type} sent for order ${orderId} to ${normalizedPhone}`);

        return {
            sent: true,
            duplicate: false,
            error: null,
            hasDocument: documentSent,
            delivery: delivery.toObject(),
        };
    } catch (err) {
        delivery.status = "failed";
        delivery.lastError = String(err?.message || "Unknown send error");
        await delivery.save();

        console.error(`[WhatsApp] ${type} failed for order ${orderId}:`, err.message);

        return {
            sent: false,
            duplicate: false,
            error: err.message,
            delivery: delivery.toObject(),
        };
    }
}

/* ================================================================
   POST /api/orders/confirm-whatsapp
   ================================================================
   Called by the frontend immediately after saving an order to
   localStorage.  Receives the full order object in the body.

   The order transaction is already complete — WhatsApp failures
   do NOT affect the order.
================================================================ */

exports.sendOrderConfirmation = async (req, res) => {
    try {
        const order = req.body?.order;
        if (!order) {
            return res.status(400).json({
                success: false,
                message: "order object is required in the request body.",
            });
        }

        const orderId = String(order?.orderId || order?.id || order?._id || "").trim();
        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "Order ID is missing.",
            });
        }

        const customer = order?.customer || order?.user || {};
        const phone = customer?.phone || order?.customerPhone || "";
        const customerName = customer?.name || order?.customerName || "Customer";

        if (!phone) {
            return res.status(400).json({
                success: false,
                message: "Customer phone number is missing from the order.",
            });
        }

        const eventKey = `order-confirmation:${orderId}`;
        const messageText = buildOrderConfirmationMessage(order);

        // Generate PDF Tax Invoice
        let invoicePath = null;
        try {
            invoicePath = await generateOrderInvoicePDF(order);
        } catch (invoiceErr) {
            console.error("Invoice PDF generation failed:", invoiceErr.message);
        }

        const result = await attemptWhatsAppSend({
            eventKey,
            type: "order-confirmation",
            orderId,
            phone,
            customerName,
            messageText,
            documentPath: invoicePath,
            documentCaption: `ShopKart Tax Invoice - ${orderId}.pdf`,
            metadata: {
                orderStatus: order?.orderStatus || order?.status || "Order Placed",
                totalAmount: order?.totalAmount || 0,
                invoiceGenerated: Boolean(invoicePath),
            },
        });

        const invoiceSent = Boolean(result.hasDocument || result.delivery?.hasDocument);

        return res.status(200).json({
            success: true,
            whatsappSent: result.sent,
            duplicate: result.duplicate,
            whatsappError: result.error || null,
            invoiceSent,
            invoiceNote: invoiceSent
                ? "PDF invoice was generated and delivered successfully via WhatsApp."
                : (invoicePath
                    ? "Invoice generated but WhatsApp document delivery was skipped or failed."
                    : "Invoice generation could not be completed."),
            invoiceUrl: `/api/orders/${orderId}/invoice`,
            delivery: result.delivery,
        });
    } catch (error) {
        console.error("Order confirmation WhatsApp error:", error.message);
        return res.status(200).json({
            success: true,
            whatsappSent: false,
            whatsappError: error.message,
            message: "Order is saved. WhatsApp notification could not be sent.",
        });
    }
};

/* ================================================================
   POST /api/orders/shipment-update-whatsapp
   ================================================================
   Called by the admin frontend when a status change is made.
   Receives the updated order object + the new status.
================================================================ */

exports.sendShipmentUpdate = async (req, res) => {
    try {
        const order = req.body?.order;
        const newStatus = req.body?.newStatus;

        if (!order || !newStatus) {
            return res.status(400).json({
                success: false,
                message: "order object and newStatus are required.",
            });
        }

        const orderId = String(order?.orderId || order?.id || order?._id || "").trim();
        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "Order ID is missing.",
            });
        }

        const customer = order?.customer || order?.user || {};
        const phone = customer?.phone || order?.customerPhone || "";
        const customerName = customer?.name || order?.customerName || "Customer";

        if (!phone) {
            return res.status(400).json({
                success: false,
                message: "Customer phone number is missing from the order.",
            });
        }

        // Normalize the status for deduplication
        const normalizedStatus = normalizeOrderStatus(newStatus);

        // Dedup key includes the normalized status to allow one message per status per order
        const eventKey = `shipment-status:${orderId}:${normalizedStatus.toLowerCase().replace(/\s+/g, "-")}`;
        const messageText = buildShipmentUpdateMessage(order, normalizedStatus);

        const result = await attemptWhatsAppSend({
            eventKey,
            type: "shipment-status",
            orderId,
            phone,
            customerName,
            messageText,
            metadata: {
                previousStatus: order?.previousStatus || "",
                newStatus: normalizedStatus,
                trackingId: order?.trackingId || "",
            },
        });

        // Create in-app customer notification for shipment update
        try {
            let targetUserId = order.customer?.id || order.customer?._id || order.customer?.userId || order.userId;
            if (!targetUserId) {
                const customerEmail = (order.customer?.email || order.customerEmail || "").toLowerCase().trim();
                if (customerEmail) {
                    const userDoc = await User.findOne({ email: customerEmail });
                    if (userDoc) targetUserId = userDoc._id;
                }
            }

            if (targetUserId) {
                const notifEventKey = `notif:shipment-status:${orderId}:${normalizedStatus.toLowerCase().replace(/\s+/g, "_")}`;
                try {
                    const shipNotif = await Notification.create({
                        recipientId: targetUserId.toString(),
                        userId: targetUserId,
                        recipientRole: "user",
                        type: "shipment-status",
                        title: `Order Status: ${normalizedStatus}`,
                        message: `Your order #${orderId} status has been updated to "${normalizedStatus}".`,
                        orderId: orderId,
                        eventKey: notifEventKey,
                        read: false,
                        isRead: false,
                    });
                    emitNotificationCreated(shipNotif);
                } catch (dupErr) {
                    if (dupErr?.code !== 11000) throw dupErr;
                }
            }
        } catch (notifErr) {
            console.error("Shipment notification creation error:", notifErr.message);
        }

        return res.status(200).json({
            success: true,
            whatsappSent: result.sent,
            duplicate: result.duplicate,
            whatsappError: result.error || null,
            delivery: result.delivery,
        });
    } catch (error) {
        console.error("Shipment update WhatsApp error:", error.message);
        return res.status(200).json({
            success: true,
            whatsappSent: false,
            whatsappError: error.message,
            message: "Status is updated. WhatsApp notification could not be sent.",
        });
    }
};

/* ================================================================
   GET /api/orders/whatsapp-deliveries/:orderId
   ================================================================
   Returns all WhatsApp delivery records for a given order.
   Useful for admin debugging.
================================================================ */

exports.getOrderDeliveries = async (req, res) => {
    try {
        const orderId = String(req.params.orderId || "").trim();
        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "orderId is required.",
            });
        }

        const deliveries = await WhatsAppDelivery.find({ orderId })
            .sort({ createdAt: -1 })
            .limit(50)
            .lean();

        return res.json({
            success: true,
            count: deliveries.length,
            deliveries,
        });
    } catch (error) {
        console.error("WhatsApp delivery lookup error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to load WhatsApp delivery records.",
        });
    }
};

/* ================================================================
   POST /api/orders/retry-whatsapp/:deliveryId
   ================================================================
   Retry a failed WhatsApp delivery.
================================================================ */

exports.retryWhatsAppDelivery = async (req, res) => {
    try {
        const deliveryId = String(req.params.deliveryId || "").trim();
        if (!deliveryId) {
            return res.status(400).json({
                success: false,
                message: "deliveryId is required.",
            });
        }

        if (!mongoose.Types.ObjectId.isValid(deliveryId) || !/^[0-9a-fA-F]{24}$/.test(deliveryId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid deliveryId format.",
            });
        }

        const delivery = await WhatsAppDelivery.findById(deliveryId);
        if (!delivery) {
            return res.status(404).json({
                success: false,
                message: "Delivery record not found.",
            });
        }

        if (delivery.status === "sent") {
            return res.json({
                success: true,
                whatsappSent: true,
                duplicate: true,
                message: "Message was already sent successfully.",
                delivery: delivery.toObject(),
            });
        }

        if (delivery.attempts >= delivery.maxAttempts) {
            // Reset retry counter to allow one more attempt via explicit admin action
            delivery.maxAttempts = delivery.attempts + 1;
            await delivery.save();
        }

        let retryDocumentPath = delivery.documentPath || "";
        let retryDocumentCaption = "";
        if (delivery.type === "order-confirmation" && delivery.orderId && (!retryDocumentPath || !fs.existsSync(retryDocumentPath))) {
            try {
                const orderDoc = await Order.findOne({ orderId: delivery.orderId }).lean();
                if (orderDoc) {
                    const invoiceRes = await generateOrderInvoice(orderDoc);
                    retryDocumentPath = invoiceRes?.filePath || "";
                    retryDocumentCaption = `ShopKart Tax Invoice - Order #${delivery.orderId}`;
                }
            } catch (invErr) {
                console.warn("Retry invoice regeneration warning:", invErr.message);
            }
        }

        const result = await attemptWhatsAppSend({
            eventKey: delivery.eventKey,
            type: delivery.type,
            orderId: delivery.orderId,
            phone: delivery.phone,
            customerName: delivery.customerName,
            messageText: delivery.messageText,
            documentPath: retryDocumentPath || undefined,
            documentCaption: retryDocumentCaption || undefined,
            metadata: delivery.metadata,
        });

        return res.json({
            success: true,
            whatsappSent: result.sent,
            duplicate: result.duplicate,
            whatsappError: result.error || null,
            delivery: result.delivery,
        });
    } catch (error) {
        console.error("WhatsApp retry error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to retry WhatsApp delivery.",
        });
    }
};

/* ================================================================
   GET /api/orders/:orderId/invoice
   ================================================================
   Streams the generated PDF invoice for viewing or downloading.
================================================================ */

exports.downloadInvoice = async (req, res) => {
    try {
        const orderId = String(req.params.orderId || "").trim();
        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "orderId is required.",
            });
        }

        const isMongoId = mongoose.isValidObjectId(orderId);
        const orderDoc = await Order.findOne({
            $or: [
                { orderId },
                ...(isMongoId ? [{ _id: orderId }] : [])
            ]
        }).lean();
        const delivery = !orderDoc ? await WhatsAppDelivery.findOne({ orderId, type: "order-confirmation" }).lean() : null;

        if (!orderDoc && !delivery) {
            return res.status(404).json({
                success: false,
                message: "Invoice not found for this order.",
            });
        }

        // Validate access permissions:
        // Admin can download any invoice.
        // Customer can download only their own invoice.
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to access invoices.",
            });
        }

        if (req.user.role !== "admin") {
            const reqUserId = String(req.user.id || req.user._id || req.user.userId || "");
            const reqEmail = String(req.user.email || "").toLowerCase().trim();
            const reqPhone = String(req.user.phone || req.user.mobileNumber || "").replace(/\D/g, "");

            const orderUserId = String(
                orderDoc?.userId ||
                orderDoc?.user ||
                orderDoc?.customer?.id ||
                orderDoc?.customer?._id ||
                orderDoc?.customer?.userId ||
                delivery?.userId ||
                delivery?.metadata?.userId ||
                ""
            );
            const orderEmail = String(
                orderDoc?.customerEmail ||
                orderDoc?.customer?.email ||
                delivery?.metadata?.customerEmail ||
                ""
            ).toLowerCase().trim();
            const orderPhone = String(
                orderDoc?.customerPhone ||
                orderDoc?.customer?.phone ||
                orderDoc?.shippingAddress?.mobileNumber ||
                orderDoc?.shippingAddress?.phone ||
                delivery?.phone ||
                ""
            ).replace(/\D/g, "");

            const matchesUserId = orderUserId && reqUserId && orderUserId === reqUserId;
            const matchesEmail = orderEmail && reqEmail && orderEmail === reqEmail;
            const matchesPhone = orderPhone && reqPhone && (
                orderPhone === reqPhone ||
                (orderPhone.length >= 10 && reqPhone.length >= 10 && orderPhone.slice(-10) === reqPhone.slice(-10))
            );

            const isOwner = matchesUserId || matchesEmail || matchesPhone;
            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. You do not have permission to view this invoice.",
                });
            }
        }

        // Check if PDF file exists on disk and is still fresh compared to order updates
        const effectiveOrderId = orderDoc?.orderId || orderId;
        const primaryPath = path.join(INVOICES_DIR, `ShopKart_Invoice_${effectiveOrderId}.pdf`);
        const fallbackPath = path.join(INVOICES_DIR, `Invoice_${effectiveOrderId}.pdf`);
        let invoicePath = (fs.existsSync(primaryPath) && fs.statSync(primaryPath).size > 500)
            ? primaryPath
            : ((fs.existsSync(fallbackPath) && fs.statSync(fallbackPath).size > 500) ? fallbackPath : null);

        if (invoicePath && orderDoc?.updatedAt) {
            try {
                const pdfMtime = fs.statSync(invoicePath).mtimeMs;
                const orderUpdatedMs = new Date(orderDoc.updatedAt).getTime();
                if (Number.isFinite(orderUpdatedMs) && orderUpdatedMs > pdfMtime) {
                    invoicePath = null;
                }
            } catch {}
        }

        // If not found on disk or stale, generate it dynamically from orderDoc or delivery
        if (!invoicePath) {
            if (orderDoc) {
                const customerObj = orderDoc.customer || {};
                const shippingObj = orderDoc.shippingAddress || {};
                const reconstructed = {
                    orderId: effectiveOrderId,
                    customer: {
                        name: customerObj.name || orderDoc.customerName || shippingObj.fullName || "Customer",
                        phone: customerObj.phone || orderDoc.customerPhone || shippingObj.mobileNumber || shippingObj.phone || "",
                        email: customerObj.email || orderDoc.customerEmail || "",
                        address: customerObj.address || orderDoc.address || [shippingObj.houseNumber, shippingObj.street].filter(Boolean).join(", ") || "",
                        city: customerObj.city || orderDoc.city || shippingObj.city || "",
                        state: customerObj.state || orderDoc.state || shippingObj.state || "",
                        pincode: customerObj.pincode || orderDoc.pincode || shippingObj.pincode || "",
                    },
                    shippingAddress: shippingObj,
                    products: orderDoc.products || orderDoc.items || [],
                    subtotalAmount: orderDoc.subtotalAmount ?? orderDoc.subtotal ?? orderDoc.totalAmount ?? 0,
                    deliveryCost: orderDoc.deliveryCost ?? orderDoc.deliveryFee ?? 0,
                    rewardCoinsUsed: orderDoc.rewardCoinsUsed ?? 0,
                    discount: orderDoc.discount ?? orderDoc.couponDiscount ?? 0,
                    totalAmount: orderDoc.totalAmount ?? orderDoc.grandTotal ?? orderDoc.total ?? 0,
                    orderStatus: orderDoc.orderStatus || "Order Placed",
                    paymentMethod: orderDoc.paymentMethod || "Online / UPI",
                    paymentStatus: orderDoc.paymentStatus || "Completed",
                    trackingId: orderDoc.trackingId || orderDoc.trackingNumber || "",
                    createdAt: orderDoc.createdAt || new Date(),
                };
                invoicePath = await generateOrderInvoicePDF(reconstructed);
            } else if (delivery) {
                const reconstructed = {
                    orderId: effectiveOrderId,
                    customer: {
                        name: delivery.customerName || "Customer",
                        phone: delivery.phone || "",
                        email: delivery.metadata?.customerEmail || "",
                    },
                    totalAmount: delivery.metadata?.totalAmount || 0,
                    orderStatus: delivery.metadata?.orderStatus || "Order Placed",
                    createdAt: delivery.createdAt || new Date(),
                };
                invoicePath = await generateOrderInvoicePDF(reconstructed);
            }
        }

        if (invoicePath && fs.existsSync(invoicePath)) {
            const stat = fs.statSync(invoicePath);
            const safeFilename = `ShopKart_Invoice_${effectiveOrderId}.pdf`;
            res.setHeader("Content-Type", "application/pdf");
            res.setHeader("Content-Length", stat.size);
            res.setHeader("Accept-Ranges", "bytes");
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
            res.setHeader("Content-Disposition", `inline; filename="${safeFilename}"`);

            const fileStream = fs.createReadStream(invoicePath);
            fileStream.on("error", (streamErr) => {
                console.error("Invoice streaming error:", streamErr);
                if (!res.headersSent) {
                    res.status(500).json({ success: false, message: "Error reading invoice file." });
                }
            });
            return fileStream.pipe(res);
        }

        return res.status(404).json({
            success: false,
            message: "Invoice not found for this order.",
        });
    } catch (error) {
        console.error("Download invoice error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to retrieve invoice.",
        });
    }
};

const Payment = require("../models/Payment");
const { emitOrderEvent, emitNotificationCreated } = require("../services/supportSocketService");

/* ================================================================
   INTERNAL HELPERS: Quote calculation & Verified Order persistence
================================================================ */
async function computeVerifiedOrderQuote(orderData = {}) {
    let orderId = String(orderData?.orderId || "").trim();
    if (!orderId) {
        orderId = `SK${Date.now().toString().slice(-6)}`;
    }

    const rawProducts = Array.isArray(orderData.products)
        ? orderData.products
        : (Array.isArray(orderData.items) ? orderData.items : []);

    if (rawProducts.length === 0) {
        return { ok: false, status: 400, message: "Your order must contain at least one product." };
    }

    const checkoutMode = String(orderData.checkoutMode || "").toLowerCase() === "buy_now" ? "buy_now" : "cart";

    if (checkoutMode === "buy_now" && rawProducts.length !== 1) {
        return { ok: false, status: 400, message: "Direct Buy Now orders must contain exactly one product item." };
    }

    let calculatedSubtotal = 0;
    const verifiedProducts = [];
    const productTotalsMap = new Map();
    const variantTotalsMap = new Map();

    for (const item of rawProducts) {
        const pId = item.id || item.productId || item._id;
        const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
        if (!pId) {
            return { ok: false, status: 400, message: "Each order item must include a valid product identifier." };
        }

        const isMongoId = typeof pId === "string" && /^[0-9a-fA-F]{24}$/.test(pId);
        const dbProduct = await Product.findOne({
            $or: [
                ...(isMongoId ? [{ _id: pId }] : []),
                { productId: pId },
                { sku: pId },
            ],
        });

        let itemName = item.name || item.productName || "Product";
        let itemImage = item.image || item.imageUrl || "";

        if (!dbProduct) {
            return { ok: false, status: 400, message: `Product "${itemName}" is no longer available in the catalog.` };
        }

        itemName = dbProduct.name || dbProduct.productName || itemName;
        itemImage = itemImage || dbProduct.image || (Array.isArray(dbProduct.images) ? dbProduct.images[0] : "");

        const prodKey = String(dbProduct._id);
        const combinedProdQty = (productTotalsMap.get(prodKey) || 0) + qty;
        productTotalsMap.set(prodKey, combinedProdQty);

        const availableStock = getProductNumericStock(dbProduct);
        if (dbProduct.inStock === false || availableStock <= 0 || availableStock < combinedProdQty) {
            return {
                ok: false,
                status: 400,
                message: `Product "${itemName}" is out of stock or requested quantity (${combinedProdQty}) exceeds available stock (${availableStock}).`,
            };
        }

        let itemPrice = Number(item.price) || 0;
        let matchedVar = null;
        const baseDbPrice = Number(dbProduct.discountPrice) > 0
            ? Number(dbProduct.discountPrice)
            : (Number(dbProduct.price) > 0 ? Number(dbProduct.price) : itemPrice);

        if (Array.isArray(dbProduct.variants) && dbProduct.variants.length > 0) {
            const variantId = item.variantId;
            const color = item.selectedColor || item.color;
            const storage = item.selectedStorage || item.storage;
            matchedVar = dbProduct.variants.find((v) =>
                (variantId && (v.variantId === variantId || v.sku === variantId)) ||
                ((!color || String(v.color).toLowerCase() === String(color).toLowerCase()) &&
                 (!storage || String(v.storage).toLowerCase() === String(storage).toLowerCase()))
            );
            if (matchedVar) {
                const varKey = `${prodKey}:${String(matchedVar.variantId || matchedVar.sku || `${matchedVar.color || ""}_${matchedVar.storage || ""}`)}`;
                const combinedVarQty = (variantTotalsMap.get(varKey) || 0) + qty;
                variantTotalsMap.set(varKey, combinedVarQty);

                const varStock = Number(matchedVar.stock ?? 0);
                if (matchedVar.inStock === false || varStock < combinedVarQty) {
                    return {
                        ok: false,
                        status: 400,
                        message: `Selected variant for "${itemName}" is out of stock or requested quantity (${combinedVarQty}) exceeds available stock (${varStock}).`,
                    };
                }
                const varPrice = Number(matchedVar.price);
                itemPrice = varPrice > 0 ? varPrice : baseDbPrice;
            } else {
                itemPrice = baseDbPrice;
            }
        } else {
            itemPrice = baseDbPrice;
        }

        calculatedSubtotal += itemPrice * qty;
        verifiedProducts.push({
            ...item,
            id: item.id || item.productId || String(dbProduct._id),
            productId: item.productId || dbProduct.productId || String(dbProduct._id),
            name: itemName,
            productName: itemName,
            price: itemPrice,
            quantity: qty,
            image: itemImage,
            imageUrl: itemImage,
        });
    }

    if (verifiedProducts.length === 0) {
        return { ok: false, status: 400, message: "Your order must contain at least one valid product." };
    }

    let normalizedDeliveryOption = "standard";
    if (typeof orderData.deliveryOption === "string") {
        normalizedDeliveryOption = orderData.deliveryOption;
    } else if (orderData.deliveryOption && typeof orderData.deliveryOption === "object") {
        normalizedDeliveryOption = orderData.deliveryOption.method || orderData.deliveryOption.title || "standard";
    }

    const delOptLower = String(normalizedDeliveryOption || "").toLowerCase();
    const minExpectedDeliveryCost = delOptLower.includes("same day")
        ? 149
        : delOptLower.includes("express")
            ? 99
            : 0;
    const hasExplicitDeliveryCost = orderData.deliveryCost !== undefined && orderData.deliveryCost !== null && orderData.deliveryCost !== "";
    const parsedDeliveryCost = hasExplicitDeliveryCost && Number.isFinite(Number(orderData.deliveryCost))
        ? Math.max(0, Number(orderData.deliveryCost))
        : minExpectedDeliveryCost;
    const deliveryCost = Math.max(minExpectedDeliveryCost, parsedDeliveryCost);

    const rewardCoinsUsed = Math.min(calculatedSubtotal, Math.max(0, Number(orderData.rewardCoinsUsed) || 0));

    let discount = Math.min(calculatedSubtotal, Math.max(0, Number(orderData.discount || orderData.couponDiscount) || 0));
    const rawCouponRef = orderData.couponCode || (typeof orderData.appliedCoupon === "string" ? orderData.appliedCoupon : orderData.appliedCoupon?.code) || "";
    const appliedCouponCode = String(rawCouponRef).trim().toUpperCase();
    let appliedCouponId = null;

    if (appliedCouponCode) {
        const couponDoc = await Coupon.findOne({ code: appliedCouponCode });
        if (!couponDoc) {
            return { ok: false, status: 400, message: `Invalid coupon code '${appliedCouponCode}'.` };
        }
        const isAct = (couponDoc.status ? couponDoc.status === "Active" : true) && couponDoc.isActive !== false && couponDoc.active !== false;
        const minOrd = Number(couponDoc.minimumOrder ?? couponDoc.minPurchaseAmount ?? 0) || 0;
        const limit = Number(couponDoc.usageLimit || 0);
        const used = Number(couponDoc.usedCount || 0);
        const now = new Date();
        if (!isAct || (couponDoc.endDate && new Date(couponDoc.endDate) < now) || (limit > 0 && used >= limit) || calculatedSubtotal < minOrd) {
            return { ok: false, status: 400, message: `Coupon '${appliedCouponCode}' is not eligible for this order.` };
        }
        const discType = String(couponDoc.discountType || "percentage").toLowerCase();
        const discVal = Number(couponDoc.discountValue ?? couponDoc.value ?? 0) || 0;
        const maxDisc = Number(couponDoc.maximumDiscount ?? couponDoc.maxDiscount ?? 0) || 0;
        if (discType.includes("flat") || discType.includes("fixed")) {
            discount = Math.min(discVal, calculatedSubtotal);
        } else {
            discount = Math.round((calculatedSubtotal * discVal) / 100);
            if (maxDisc > 0 && discount > maxDisc) discount = maxDisc;
        }
        appliedCouponId = couponDoc._id;
    }

    const verifiedTotal = Math.max(0, calculatedSubtotal + deliveryCost - rewardCoinsUsed - discount);

    return {
        ok: true,
        orderId,
        checkoutMode,
        verifiedProducts,
        calculatedSubtotal,
        normalizedDeliveryOption,
        deliveryCost,
        rewardCoinsUsed,
        appliedCouponCode,
        appliedCouponId,
        discount,
        verifiedTotal,
    };
}

async function persistVerifiedOrder({ reqUser, orderData = {}, verifiedPayment = null }) {
    const resolvedUserId = String(reqUser.id || reqUser._id);
    const customer = orderData.customer || {};
    const customerName = customer.name || orderData.customerName || reqUser.name || "Customer";
    const customerEmail = ((reqUser.role !== "admin" && reqUser.email)
        ? reqUser.email
        : (customer.email || orderData.customerEmail || reqUser.email || "")).toLowerCase().trim();
    const customerPhone = customer.phone || orderData.customerPhone || reqUser.phone || reqUser.mobileNumber || "";

    const requestedOrderId = String(orderData?.orderId || verifiedPayment?.orderId || "").trim() || `SK${Date.now().toString().slice(-6)}`;

    // Prevent duplicate order creation for same orderId
    const existingOrderRecord = await Order.findOne({ orderId: requestedOrderId });
    if (existingOrderRecord) {
        const ownerId = String(existingOrderRecord.userId || existingOrderRecord.customer?.id || "");
        const ownerEmail = String(existingOrderRecord.customerEmail || existingOrderRecord.customer?.email || "").toLowerCase().trim();
        const isSameOwner = (ownerId && ownerId === resolvedUserId) || (ownerEmail && customerEmail && ownerEmail === customerEmail);
        if (!isSameOwner && reqUser.role !== "admin") {
            return { ok: false, status: 409, message: "Order ID already exists for another account." };
        }
        return {
            ok: true,
            status: 200,
            order: existingOrderRecord,
            duplicateOrderIgnored: true,
            message: "Order already persisted in database.",
        };
    }

    const quote = await computeVerifiedOrderQuote({ ...orderData, orderId: requestedOrderId });
    if (!quote.ok) {
        return quote;
    }

    const orderId = quote.orderId;
    const rawMethod = String(verifiedPayment?.method || orderData.paymentMethod || "cod").trim().toLowerCase();
    const isOnlineMethod = rawMethod.includes("upi") || rawMethod.includes("card") || rawMethod.includes("online");
    const rawPayStatus = String(verifiedPayment ? verifiedPayment.status : (orderData.paymentStatus || "Pending")).trim();

    if (rawPayStatus.toLowerCase() === "failed" || rawPayStatus.toLowerCase() === "cancelled") {
        return { ok: false, status: 400, message: "Cannot place an order with a failed or cancelled payment status." };
    }

    let linkedPayment = verifiedPayment;
    if (isOnlineMethod && !linkedPayment) {
        const candidatePaymentId = String(orderData.paymentId || "").trim();
        if (candidatePaymentId) {
            linkedPayment = await Payment.findOne({ paymentId: candidatePaymentId, orderId, status: "Paid" }).lean();
            if (linkedPayment && String(linkedPayment.userId) !== resolvedUserId && reqUser.role !== "admin") {
                return { ok: false, status: 403, message: "Payment record does not belong to your account." };
            }
        }
        if ((rawPayStatus === "Paid" || rawPayStatus === "Completed") && (!linkedPayment || linkedPayment.status !== "Paid")) {
            return {
                ok: false,
                status: 402,
                message: "Online payment must be verified through the payment gateway before marking order Paid.",
            };
        }
    }

    const normalizedPaymentStatus = linkedPayment?.status === "Paid"
        ? "Paid"
        : (rawPayStatus === "Completed" ? "Paid" : (["Pending", "Paid", "Refunded"].includes(rawPayStatus) ? rawPayStatus : "Pending"));

    const invoiceNumber = orderData.invoiceNumber || `INV-${orderId}`;
    const savedOrder = await Order.create({
        orderId,
        checkoutMode: quote.checkoutMode,
        userId: resolvedUserId,
        customerName,
        customerEmail,
        customerPhone,
        invoiceNumber,
        deliveryOption: quote.normalizedDeliveryOption,
        expectedDeliveryDate: orderData.expectedDeliveryDate || "",
        subtotalAmount: quote.calculatedSubtotal,
        deliveryCost: quote.deliveryCost,
        rewardCoinsUsed: quote.rewardCoinsUsed,
        rewardCoinsEarned: Math.max(0, Number(orderData.rewardCoinsEarned) || 0),
        couponCode: quote.appliedCouponCode || undefined,
        discount: quote.discount,
        totalAmount: quote.verifiedTotal,
        paymentMethod: String(verifiedPayment?.method || orderData.paymentMethod || "cod"),
        paymentStatus: normalizedPaymentStatus,
        paymentId: linkedPayment?.paymentId || orderData.paymentId || "",
        orderStatus: "Order Placed",
        transactionId: linkedPayment?.transactionId || (orderData.transactionId ? String(orderData.transactionId) : ""),
        shippingAddress: orderData.shippingAddress || undefined,
        trackingId: orderData.trackingId || `TRK${Date.now().toString().slice(-8)}`,
        trackingHistory: Array.isArray(orderData.trackingHistory) && orderData.trackingHistory.length > 0
            ? orderData.trackingHistory
            : [{ status: "Order Placed", location: "ShopKart Fulfilment Center", date: new Date(), completed: true }],
        products: quote.verifiedProducts,
        customer: {
            name: customerName,
            email: customerEmail,
            phone: customerPhone,
            address: customer.address || orderData.shippingAddress?.street || orderData.shippingAddress?.houseNumber || "",
            city: customer.city || orderData.shippingAddress?.city || "",
            state: customer.state || orderData.shippingAddress?.state || "",
            district: customer.district || orderData.shippingAddress?.area || "",
            pincode: customer.pincode || orderData.shippingAddress?.pincode || "",
            id: resolvedUserId,
            userId: resolvedUserId,
        },
    });

    if (quote.appliedCouponId) {
        await Coupon.updateOne({ _id: quote.appliedCouponId }, { $inc: { usedCount: 1 } });
    }

    // Safe Inventory decrement in MongoDB for purchased products and variants
    for (const item of quote.verifiedProducts) {
        const pId = item.id || item.productId || item._id;
        const qty = Math.max(1, Number(item.quantity) || 1);
        if (!pId) continue;

        try {
            const isMongoId = typeof pId === "string" && /^[0-9a-fA-F]{24}$/.test(pId);
            const product = await Product.findOne({
                $or: [
                    ...(isMongoId ? [{ _id: pId }] : []),
                    { productId: pId },
                    { sku: pId },
                ],
            });

            if (product) {
                const prevStock = getProductNumericStock(product);
                const nextStock = setProductNumericStock(product, prevStock - qty);

                if (Array.isArray(product.variants) && product.variants.length > 0) {
                    const variantId = item.variantId;
                    const color = item.selectedColor || item.color;
                    const storage = item.selectedStorage || item.storage;

                    let matched = null;
                    if (variantId) {
                        matched = product.variants.find((v) => v.variantId === variantId || v.sku === variantId);
                    }
                    if (!matched && (color || storage)) {
                        matched = product.variants.find((v) => {
                            const cMatch = !color || !v.color || String(v.color).toLowerCase() === String(color).toLowerCase();
                            const sMatch = !storage || !v.storage || String(v.storage).toLowerCase() === String(storage).toLowerCase();
                            return cMatch && sMatch;
                        });
                    }

                    if (matched) {
                        matched.stock = Math.max(0, (Number(matched.stock) || 0) - qty);
                        matched.inStock = matched.stock > 0;
                        product.markModified("variants");
                    }
                }

                await product.save();

                if (prevStock > 0 && nextStock === 0) {
                    try {
                        const { notifyWishlistCustomersOnProductUpdate } = require("../services/productNotificationService");
                        await notifyWishlistCustomersOnProductUpdate({
                            previousProduct: { ...product.toObject(), stock: prevStock },
                            updatedProduct: product.toObject(),
                        });
                    } catch (nErr) {
                        console.warn("Notice: Wishlist out-of-stock notification error on order:", nErr.message);
                    }
                }
            }
        } catch (stockErr) {
            console.error(`Inventory decrement error for product ${pId}:`, stockErr.message);
        }
    }

    // Create in-app notifications for customer and admin with idempotent eventKeys + Socket.IO push
    try {
        let targetUserId = resolvedUserId || savedOrder.customer?.id || savedOrder.customer?._id || savedOrder.customer?.userId || savedOrder.userId;
        if (!targetUserId && customerEmail) {
            const userDoc = await User.findOne({ email: customerEmail }).select("_id").lean();
            if (userDoc) targetUserId = userDoc._id;
        }

        if (targetUserId) {
            const userOrderNotif = await Notification.create({
                recipientId: targetUserId.toString(),
                userId: targetUserId,
                recipientRole: "user",
                type: "Order Confirmed",
                title: "Order Placed! 🛍️",
                message: `Your order #${orderId} of ₹${Number(savedOrder.totalAmount || 0).toLocaleString("en-IN")} has been successfully placed.`,
                orderId: orderId,
                eventKey: `order_placed_user_${orderId}`,
                read: false,
                isRead: false,
                metadata: { orderId, totalAmount: savedOrder.totalAmount },
            }).catch((e) => { if (e?.code !== 11000) throw e; return null; });
            if (userOrderNotif) emitNotificationCreated(userOrderNotif);

            if (normalizedPaymentStatus === "Paid" && linkedPayment?.transactionId) {
                const userPayNotif = await Notification.create({
                    recipientId: targetUserId.toString(),
                    userId: targetUserId,
                    recipientRole: "user",
                    type: "payment",
                    title: "Payment Successful 💳",
                    message: `Payment of ₹${Number(savedOrder.totalAmount || 0).toLocaleString("en-IN")} via ${String(savedOrder.paymentMethod).toUpperCase()} (${linkedPayment.transactionId}) confirmed for Order #${orderId}.`,
                    orderId,
                    eventKey: `payment_paid_user_${orderId}`,
                    read: false,
                    isRead: false,
                    metadata: { orderId, paymentId: linkedPayment.paymentId, transactionId: linkedPayment.transactionId },
                }).catch((e) => { if (e?.code !== 11000) throw e; return null; });
                if (userPayNotif) emitNotificationCreated(userPayNotif);
            }
        }

        const adminOrderNotif = await Notification.create({
            recipientId: "admin",
            recipientRole: "admin",
            type: "New Order",
            title: "New Order Received! 🛒",
            message: `Order #${orderId} of ₹${Number(savedOrder.totalAmount || 0).toLocaleString("en-IN")} placed by ${customerName}.`,
            orderId: orderId,
            eventKey: `order_placed_admin_${orderId}`,
            read: false,
            isRead: false,
            metadata: { orderId, customerName, customerEmail, totalAmount: savedOrder.totalAmount },
        }).catch((e) => { if (e?.code !== 11000) throw e; return null; });
        if (adminOrderNotif) emitNotificationCreated(adminOrderNotif);

        if (normalizedPaymentStatus === "Paid" && linkedPayment?.transactionId) {
            const adminPayNotif = await Notification.create({
                recipientId: "admin",
                recipientRole: "admin",
                type: "payment",
                title: "Online Payment Received 💳",
                message: `₹${Number(savedOrder.totalAmount || 0).toLocaleString("en-IN")} received via ${String(savedOrder.paymentMethod).toUpperCase()} for Order #${orderId} (Ref: ${linkedPayment.transactionId}).`,
                orderId,
                eventKey: `payment_paid_admin_${orderId}`,
                read: false,
                isRead: false,
                metadata: { orderId, paymentId: linkedPayment.paymentId, transactionId: linkedPayment.transactionId, customerName, customerEmail },
            }).catch((e) => { if (e?.code !== 11000) throw e; return null; });
            if (adminPayNotif) emitNotificationCreated(adminPayNotif);
        }
    } catch (notifErr) {
        console.error("Order notification creation error in createOrder:", notifErr.message);
    }

    // WhatsApp order confirmation with actual PDF invoice document attached
    if (customerPhone) {
        try {
            let invoicePath = null;
            try {
                invoicePath = await generateOrderInvoicePDF(savedOrder);
            } catch (pdfErr) {
                console.error("PDF invoice generation failed in createOrder:", pdfErr.message);
            }

            const eventKey = `order-confirmation:${orderId}`;
            attemptWhatsAppSend({
                eventKey,
                type: "order-confirmation",
                orderId,
                phone: customerPhone,
                customerName,
                messageText: buildOrderConfirmationMessage(savedOrder),
                documentPath: invoicePath,
                documentCaption: `ShopKart Tax Invoice - Order #${orderId}`,
                metadata: {
                    totalAmount: savedOrder.totalAmount,
                    orderStatus: savedOrder.orderStatus,
                    invoiceGenerated: Boolean(invoicePath),
                },
            }).catch((err) => {
                console.error("Order confirmation WhatsApp error:", err.message);
            });
        } catch (waErr) {
            console.error("WhatsApp fire-and-forget error:", waErr.message);
        }
    }

    emitOrderEvent("orders:created", savedOrder);

    return {
        ok: true,
        status: 201,
        message: "Order placed and saved successfully in database.",
        order: savedOrder,
    };
}

exports.computeVerifiedOrderQuote = computeVerifiedOrderQuote;
exports.persistVerifiedOrder = persistVerifiedOrder;

/* ================================================================
   POST /api/orders
   Create and persist order in MongoDB (strictly authenticated)
================================================================ */
exports.createOrder = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id)) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to place an order. Please log in.",
            });
        }

        const orderData = req.body.order || req.body;
        const result = await persistVerifiedOrder({ reqUser: req.user, orderData });
        if (!result.ok) {
            return res.status(result.status || 400).json({
                success: false,
                message: result.message,
            });
        }

        return res.status(result.status || 201).json({
            success: true,
            message: result.message,
            order: result.order,
            ...(result.duplicateOrderIgnored ? { duplicateOrderIgnored: true } : {}),
        });
    } catch (error) {
        console.error("Create order error:", error.message);
        return res.status(500).json({
            success: false,
            message: error.message || "Unable to save order in database.",
        });
    }
};

/* ================================================================
   GET /api/orders
   Retrieve orders with customer isolation and admin filter support
================================================================ */
exports.getOrders = async (req, res) => {
    try {
        const query = {};

        // Customer isolation: Non-admin users see strictly their own orders
        if (!req.user || req.user.role !== "admin") {
            const userId = String(req.user?.id || req.user?._id || "").trim();
            const email = String(req.user?.email || "").toLowerCase().trim();
            const isMongoId = mongoose.Types.ObjectId.isValid(userId) && /^[0-9a-fA-F]{24}$/.test(userId);
            const emailRegex = email ? new RegExp(`^${escapeOrderRegex(email)}$`, "i") : null;

            const userFilter = [
                ...(userId ? [
                    { userId },
                    { "customer.id": userId },
                    { "customer.userId": userId },
                    ...(isMongoId ? [{ userId: new mongoose.Types.ObjectId(userId) }] : []),
                ] : []),
                ...(emailRegex ? [
                    { customerEmail: emailRegex },
                    { "customer.email": emailRegex },
                    { email: emailRegex },
                ] : []),
            ];

            if (userFilter.length > 0) {
                query.$or = userFilter;
            } else {
                return res.json({ success: true, count: 0, orders: [] });
            }
        }

        if (req.query.status && req.query.status !== "All") {
            query.orderStatus = normalizeOrderStatus(req.query.status);
        }

        if (req.query.search) {
            const regex = new RegExp(escapeOrderRegex(String(req.query.search).trim()), "i");
            const searchOr = [
                { orderId: regex },
                { "customer.name": regex },
                { "customer.email": regex },
                { customerName: regex },
                { trackingId: regex },
            ];
            if (query.$or) {
                query.$and = [{ $or: query.$or }, { $or: searchOr }];
                delete query.$or;
            } else {
                query.$or = searchOr;
            }
        }

        const orders = await Order.find(query).sort({ createdAt: -1 }).lean();

        return res.json({
            success: true,
            count: orders.length,
            orders,
        });
    } catch (error) {
        console.error("Get orders error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to retrieve orders from database.",
        });
    }
};

/* ================================================================
   GET /api/orders/:orderId
   Retrieve a single order by orderId or _id with ownership verification
================================================================ */
exports.getOrderById = async (req, res) => {
    try {
        const orderIdParam = String(req.params.orderId || "").trim();
        if (!orderIdParam) {
            return res.status(400).json({
                success: false,
                message: "Order ID is required.",
            });
        }

        const isMongoId = mongoose.Types.ObjectId.isValid(orderIdParam) && /^[0-9a-fA-F]{24}$/.test(orderIdParam);
        const escapeRegex = (s) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
        const caseInsensitiveRegex = new RegExp(`^${escapeRegex(orderIdParam)}$`, "i");

        const order = await Order.findOne({
            $or: [
                { orderId: orderIdParam },
                { orderId: caseInsensitiveRegex },
                { trackingId: orderIdParam },
                { trackingId: caseInsensitiveRegex },
                { id: orderIdParam },
                ...(isMongoId ? [{ _id: new mongoose.Types.ObjectId(orderIdParam) }, { _id: orderIdParam }] : []),
            ],
        }).lean();

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found in database.",
            });
        }

        // Ownership verification for customers
        if (req.user && req.user.role !== "admin") {
            const reqUserId = String(req.user.id || req.user._id || "");
            const reqEmail = String(req.user.email || "").toLowerCase().trim();
            const reqPhone = String(req.user.phone || req.user.mobileNumber || "").replace(/\D/g, "");

            const orderUserId = String(
                order.userId ||
                order.customer?.id ||
                order.customer?._id ||
                order.customer?.userId ||
                ""
            );
            const orderEmail = String(
                order.customerEmail ||
                order.customer?.email ||
                order.email ||
                ""
            ).toLowerCase().trim();
            const orderPhone = String(
                order.customerPhone ||
                order.customer?.phone ||
                order.phone ||
                ""
            ).replace(/\D/g, "");

            const matchesUserId = orderUserId && reqUserId && orderUserId === reqUserId;
            const matchesEmail = orderEmail && reqEmail && orderEmail === reqEmail;
            const matchesPhone = orderPhone && reqPhone && orderPhone.slice(-10) === reqPhone.slice(-10);

            const isOwner = matchesUserId || matchesEmail || (!orderEmail && !orderUserId && matchesPhone);
            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. You do not have permission to view this order.",
                });
            }
        }

        return res.json({
            success: true,
            order,
        });
    } catch (error) {
        console.error("Get order by ID error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to fetch order.",
        });
    }
};

/* ================================================================
   PUT /api/orders/:orderId
   Update order status, tracking, and trigger WhatsApp
================================================================ */
exports.updateOrder = async (req, res) => {
    try {
        const orderIdParam = String(req.params.orderId || "").trim();
        const updates = req.body || {};

        const isMongoId = mongoose.Types.ObjectId.isValid(orderIdParam) && /^[0-9a-fA-F]{24}$/.test(orderIdParam);
        const escapeRegex = (s) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
        const caseInsensitiveRegex = new RegExp(`^${escapeRegex(orderIdParam)}$`, "i");

        const existingOrder = await Order.findOne({
            $or: [
                { orderId: orderIdParam },
                { orderId: caseInsensitiveRegex },
                { trackingId: orderIdParam },
                { trackingId: caseInsensitiveRegex },
                ...(isMongoId ? [{ _id: new mongoose.Types.ObjectId(orderIdParam) }, { _id: orderIdParam }] : []),
            ],
        });
        if (!existingOrder) {
            return res.status(404).json({
                success: false,
                message: "Order not found in database.",
            });
        }

        const previousStatus = existingOrder.orderStatus;
        const newStatus = updates.orderStatus
            ? normalizeOrderStatus(updates.orderStatus)
            : previousStatus;

        // If explicit trackingHistory supplied, sync it; otherwise append milestone on status change
        if (Array.isArray(updates.trackingHistory)) {
            existingOrder.trackingHistory = updates.trackingHistory;
            if (updates.orderStatus) {
                existingOrder.orderStatus = newStatus;
            }
        } else if (updates.orderStatus && newStatus !== previousStatus) {
            existingOrder.orderStatus = newStatus;
            existingOrder.trackingHistory = existingOrder.trackingHistory || [];
            existingOrder.trackingHistory.push({
                status: newStatus,
                location: updates.trackingLocation || existingOrder.trackingLocation || "In Transit",
                date: new Date(),
                completed: true,
            });
        }

        if (updates.trackingLocation) {
            existingOrder.trackingLocation = updates.trackingLocation;
        }

        if (updates.trackingId) {
            existingOrder.trackingId = updates.trackingId;
        }

        if (updates.paymentStatus) {
            existingOrder.paymentStatus = updates.paymentStatus;
        }

        if (!existingOrder.customer) {
            existingOrder.customer = {
                name: existingOrder.customerName || existingOrder.shippingAddress?.fullName || "Customer",
                email: existingOrder.customerEmail || "",
                phone: existingOrder.customerPhone || existingOrder.shippingAddress?.mobileNumber || "",
                address: existingOrder.shippingAddress?.street || existingOrder.shippingAddress?.houseNumber || "",
                city: existingOrder.shippingAddress?.city || "",
                state: existingOrder.shippingAddress?.state || "",
                district: existingOrder.shippingAddress?.area || "",
                pincode: existingOrder.shippingAddress?.pincode || "",
            };
        }

        if (Array.isArray(existingOrder.products)) {
            existingOrder.products.forEach((p) => {
                if (!p.name && p.productName) {
                    p.name = p.productName;
                }
            });
        }

        const saved = await existingOrder.save();
        const resolvedOrderId = saved.orderId || orderIdParam;

        // If status changed, create deduplicated in-app notification + WhatsApp shipment update
        if (newStatus !== previousStatus) {
            try {
                let targetUserId = saved.customer?.id || saved.customer?._id || saved.customer?.userId || saved.userId;
                if (!targetUserId) {
                    const customerEmail = (saved.customer?.email || saved.customerEmail || "").toLowerCase().trim();
                    if (customerEmail) {
                        const userDoc = await User.findOne({ email: customerEmail }).select("_id").lean();
                        if (userDoc) targetUserId = userDoc._id;
                    }
                }
                if (targetUserId) {
                    const notifEventKey = `notif:shipment-status:${resolvedOrderId}:${newStatus.toLowerCase().replace(/\s+/g, "_")}`;
                    const updNotif = await Notification.create({
                        recipientId: targetUserId.toString(),
                        userId: targetUserId,
                        recipientRole: "user",
                        type: "shipment-status",
                        title: `Order Status: ${newStatus}`,
                        message: `Your order #${resolvedOrderId} status has been updated to "${newStatus}".`,
                        orderId: resolvedOrderId,
                        eventKey: notifEventKey,
                        read: false,
                        isRead: false,
                    }).catch((err) => {
                        if (err?.code !== 11000) {
                            console.error("Update order notification creation error:", err.message);
                        }
                        return null;
                    });
                    if (updNotif) emitNotificationCreated(updNotif);
                }
            } catch (notifErr) {
                console.error("Update order notification lookup error:", notifErr.message);
            }
        }

        if (newStatus !== previousStatus && saved.customer?.phone) {
            const eventKey = `shipment-status:${resolvedOrderId}:${newStatus.toLowerCase().replace(/\s+/g, "_")}`;
            attemptWhatsAppSend({
                eventKey,
                type: "shipment-status",
                orderId: resolvedOrderId,
                phone: saved.customer.phone,
                customerName: saved.customer.name,
                messageText: buildShipmentUpdateMessage(saved, newStatus),
                metadata: {
                    newStatus,
                    previousStatus,
                    trackingId: saved.trackingId,
                    currentLocation: saved.trackingLocation,
                },
            }).catch((err) => {
                console.error("WhatsApp status update notification failed:", err.message);
            });
        }

        try {
            const { emitOrderEvent } = require("../services/supportSocketService");
            emitOrderEvent("orders:updated", saved);
        } catch {
            // socket optional
        }

        return res.json({
            success: true,
            message: "Order updated successfully in database.",
            order: saved,
        });
    } catch (error) {
        console.error("Update order error:", error.message);
        return res.status(500).json({
            success: false,
            message: error.message || "Unable to update order in database.",
        });
    }
};

/* ================================================================
   POST /api/orders/:orderId/cancel
   Customer Order Cancellation (Ownership & Eligibility verified)
   ================================================================ */
exports.cancelOrder = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id && !req.user.email)) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to cancel an order.",
            });
        }

        const orderIdParam = String(req.params.orderId || "").trim();
        const { reason, comment } = req.body || {};

        const isMongoId = mongoose.Types.ObjectId.isValid(orderIdParam) && /^[0-9a-fA-F]{24}$/.test(orderIdParam);
        const escapeRegex = (s) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
        const caseInsensitiveRegex = new RegExp(`^${escapeRegex(orderIdParam)}$`, "i");

        const order = await Order.findOne({
            $or: [
                { orderId: orderIdParam },
                { orderId: caseInsensitiveRegex },
                ...(isMongoId ? [{ _id: new mongoose.Types.ObjectId(orderIdParam) }, { _id: orderIdParam }] : []),
            ],
        });

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found in database.",
            });
        }

        // Ownership verification (unless admin)
        if (req.user.role !== "admin") {
            const reqUserId = String(req.user.id || req.user._id || "");
            const reqEmail = String(req.user.email || "").toLowerCase().trim();
            const reqPhone = String(req.user.phone || req.user.mobileNumber || "").replace(/\D/g, "");

            const orderUserId = String(order.userId || order.customer?.id || order.customer?._id || order.customer?.userId || "");
            const orderEmail = String(order.customerEmail || order.customer?.email || order.email || "").toLowerCase().trim();
            const orderPhone = String(order.customerPhone || order.customer?.phone || order.phone || "").replace(/\D/g, "");

            const isOwner = (orderUserId && reqUserId && orderUserId === reqUserId) ||
                            (orderEmail && reqEmail && orderEmail === reqEmail) ||
                            (orderPhone && reqPhone && orderPhone.slice(-10) === reqPhone.slice(-10));

            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. You can only cancel your own orders.",
                });
            }
        }

        // Check if already cancelled
        if (order.orderStatus === "Cancelled") {
            return res.status(400).json({
                success: false,
                message: "This order is already cancelled.",
            });
        }

        // Check if order state permits cancellation
        const nonCancellable = ["Shipped", "Out for Delivery", "Delivered"];
        if (nonCancellable.includes(order.orderStatus)) {
            return res.status(400).json({
                success: false,
                message: `Order cannot be cancelled because it has already been ${order.orderStatus.toLowerCase()}.`,
            });
        }

        // Order cancellation permitted
        order.orderStatus = "Cancelled";
        order.cancellationStatus = "Cancelled";
        order.cancellationDate = new Date();
        order.cancellationReason = reason || "Cancelled by customer";
        order.cancellationComment = (comment || "").trim();

        // If prepaid, mark for refund
        if (order.paymentStatus === "Paid") {
            order.paymentStatus = "Refunded";
        }

        // Record tracking history event
        order.trackingHistory = order.trackingHistory || [];
        order.trackingHistory.push({
            status: "Cancelled",
            location: "Customer Cancellation",
            date: new Date(),
            completed: true,
        });

        // Restock inventory in MongoDB
        if (Array.isArray(order.products)) {
            for (const item of order.products) {
                const pId = item.id || item.productId || item._id;
                const qty = Math.max(1, Number(item.quantity) || 1);
                if (!pId) continue;

                try {
                    const isProductMongoId = typeof pId === "string" && /^[0-9a-fA-F]{24}$/.test(pId);
                    const product = await Product.findOne({
                        $or: [
                            ...(isProductMongoId ? [{ _id: pId }] : []),
                            { productId: pId },
                            { sku: pId },
                        ],
                    });
                    if (product) {
                        const prevStock = getProductNumericStock(product);
                        const nextStock = setProductNumericStock(product, prevStock + qty);

                        if (Array.isArray(product.variants) && product.variants.length > 0) {
                            const variantId = item.variantId;
                            const color = item.selectedColor || item.color;
                            const storage = item.selectedStorage || item.storage;
                            let matchedVar = null;
                            if (variantId) {
                                matchedVar = product.variants.find((v) => v.variantId === variantId || v.sku === variantId);
                            }
                            if (!matchedVar && (color || storage)) {
                                matchedVar = product.variants.find((v) => {
                                    const cMatch = !color || !v.color || String(v.color).toLowerCase() === String(color).toLowerCase();
                                    const sMatch = !storage || !v.storage || String(v.storage).toLowerCase() === String(storage).toLowerCase();
                                    return cMatch && sMatch;
                                });
                            }
                            if (matchedVar) {
                                matchedVar.stock = (Number(matchedVar.stock) || 0) + qty;
                                matchedVar.inStock = matchedVar.stock > 0;
                                product.markModified("variants");
                            }
                        }

                        await product.save();

                        // Notify wishlisted customers if cancellation restocked an out-of-stock product
                        if (prevStock <= 0 && nextStock > 0) {
                            try {
                                const { notifyWishlistCustomersOnProductUpdate } = require("../services/productNotificationService");
                                await notifyWishlistCustomersOnProductUpdate({
                                    previousProduct: { ...product.toObject(), stock: prevStock },
                                    updatedProduct: product.toObject(),
                                });
                            } catch (nErr) {
                                console.warn("Notice: Wishlist restock notification error on cancellation:", nErr.message);
                            }
                        }
                    }
                } catch (stockErr) {
                    console.error("Restock error upon cancellation:", stockErr.message);
                }
            }
        }

        // Create in-app notification
        try {
            const targetUserId = req.user.id || req.user._id || order.userId;
            if (targetUserId) {
                const cancelNotif = await Notification.create({
                    recipientId: targetUserId.toString(),
                    userId: targetUserId,
                    recipientRole: "user",
                    type: "Order Cancelled",
                    title: "Order Cancelled",
                    message: `Your order #${order.orderId} has been successfully cancelled.`,
                    orderId: order.orderId,
                    eventKey: `order_cancelled_${order.orderId}`,
                    read: false,
                    isRead: false,
                }).catch((e) => { if (e?.code !== 11000) throw e; return null; });
                if (cancelNotif) emitNotificationCreated(cancelNotif);
            }
        } catch (notifErr) {
            console.error("Notification creation error upon cancellation:", notifErr.message);
        }

        const saved = await order.save();

        return res.status(200).json({
            success: true,
            message: "Order cancelled successfully.",
            order: saved,
        });
    } catch (error) {
        console.error("Cancel order error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Server error while cancelling order.",
        });
    }
};

/* ================================================================
   POST /api/orders/:orderId/return
   Customer Return / Replacement Request
   ================================================================ */
exports.requestReturn = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id && !req.user.email)) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to request a return.",
            });
        }

        const orderIdParam = String(req.params.orderId || "").trim();
        const { type, reason, description, mobile, pickupAddress } = req.body || {};

        if (!reason || !pickupAddress) {
            return res.status(400).json({
                success: false,
                message: "Reason and pickup address are required.",
            });
        }

        const isMongoId = mongoose.Types.ObjectId.isValid(orderIdParam) && /^[0-9a-fA-F]{24}$/.test(orderIdParam);
        const escapeRegex = (s) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
        const caseInsensitiveRegex = new RegExp(`^${escapeRegex(orderIdParam)}$`, "i");

        const order = await Order.findOne({
            $or: [
                { orderId: orderIdParam },
                { orderId: caseInsensitiveRegex },
                ...(isMongoId ? [{ _id: new mongoose.Types.ObjectId(orderIdParam) }, { _id: orderIdParam }] : []),
            ],
        });

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found in database.",
            });
        }

        // Enforce order ownership for non-admin customers
        if (req.user.role !== "admin") {
            const reqUserId = String(req.user.id || req.user._id || "").trim();
            const reqEmail = String(req.user.email || "").toLowerCase().trim();
            const orderUserId = String(order.userId || order.customer?.id || order.customer?._id || order.customer?.userId || "").trim();
            const orderEmail = String(order.customerEmail || order.customer?.email || "").toLowerCase().trim();
            const isOwner =
                (orderUserId && reqUserId && orderUserId === reqUserId) ||
                (orderEmail && reqEmail && orderEmail === reqEmail);
            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. You can only request returns for your own orders.",
                });
            }
        }

        // Must be Delivered to request return
        if (order.orderStatus !== "Delivered") {
            return res.status(400).json({
                success: false,
                message: "Returns or replacements can only be requested for delivered orders.",
            });
        }

        const requestId = `${type === "Replacement" ? "REP" : "RET"}-${Date.now().toString().slice(-6)}`;
        if (type === "Replacement") {
            order.replacementRequestId = requestId;
            order.replacementStatus = "Request Submitted";
            order.replacementReason = reason;
            order.replacementDescription = description || "";
            order.replacementMobile = mobile ? String(mobile).trim() : "";
            order.replacementPickupAddress = String(pickupAddress).trim();
        } else {
            order.returnRequestId = requestId;
            order.returnStatus = "Request Submitted";
            order.returnReason = reason;
            order.returnDescription = description || "";
            order.returnMobile = mobile ? String(mobile).trim() : "";
            order.returnPickupAddress = String(pickupAddress).trim();
        }

        const saved = await order.save();

        return res.status(200).json({
            success: true,
            message: `${type || "Return"} request submitted successfully.`,
            requestId,
            order: saved,
        });
    } catch (error) {
        console.error("Return request error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Server error submitting return request.",
        });
    }
};

