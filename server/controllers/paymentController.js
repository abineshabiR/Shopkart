const crypto = require("crypto");
const Payment = require("../models/Payment");
const Order = require("../models/Order");
const Notification = require("../models/Notification");
const { computeVerifiedOrderQuote, persistVerifiedOrder } = require("./orderController");
const { emitNotificationCreated, emitOrderEvent } = require("../services/supportSocketService");

function getPaymentSecret() {
    return (
        process.env.PAYMENT_WEBHOOK_SECRET ||
        process.env.RAZORPAY_KEY_SECRET ||
        process.env.STRIPE_SECRET_KEY ||
        process.env.JWT_SECRET ||
        "shopkart_secret_key"
    );
}

function getGatewayConfigSummary() {
    const razorpayConfigured = Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
    const stripeConfigured = Boolean(process.env.STRIPE_SECRET_KEY);
    const realGatewayConfigured = razorpayConfigured || stripeConfigured;
    return {
        gatewayMode: realGatewayConfigured ? (razorpayConfigured ? "razorpay" : "stripe") : "sandbox",
        realGatewayConfigured,
        supportedMethods: ["upi", "card", "cod"],
        currency: "INR",
        limitationNotice: realGatewayConfigured
            ? ""
            : "External live payment gateway keys (Razorpay/Stripe) are not configured in backend .env; transactions execute via ShopKart Backend-Verified Sandbox Gateway (test mode, no real money deducted).",
    };
}

function computeGatewaySignature({ gatewayOrderId, paymentId, amount, currency = "INR" }) {
    const payload = `${gatewayOrderId}|${paymentId}|${Number(amount).toFixed(2)}|${String(currency).toUpperCase()}`;
    return crypto.createHmac("sha256", getPaymentSecret()).update(payload).digest("hex");
}

function safeTimingEqual(hexA, hexB) {
    if (!hexA || !hexB || typeof hexA !== "string" || typeof hexB !== "string") return false;
    const bufA = Buffer.from(hexA, "utf8");
    const bufB = Buffer.from(hexB, "utf8");
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function maskUpiId(rawUpi) {
    const clean = String(rawUpi || "").trim();
    const parts = clean.split("@");
    if (parts.length !== 2) return "";
    const handle = parts[0];
    const maskedHandle = handle.length <= 2 ? `${handle[0] || "*"}*` : `${handle.slice(0, 2)}***${handle.slice(-1)}`;
    return `${maskedHandle}@${parts[1]}`;
}

function stripSensitiveCardFields(obj) {
    if (!obj || typeof obj !== "object") return {};
    const copy = { ...obj };
    delete copy.cardNumber;
    delete copy.cardCvv;
    delete copy.cvv;
    delete copy.cvc;
    delete copy.pin;
    return copy;
}

/* ================================================================
   GET /api/payments/config
   Public/Authenticated safe gateway capabilities
================================================================ */
exports.getPaymentConfig = async (req, res) => {
    return res.json({
        success: true,
        ...getGatewayConfigSummary(),
    });
};

/* ================================================================
   POST /api/payments/initiate
   Create a backend-verified payment session before gateway step
================================================================ */
exports.initiatePayment = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id)) {
            return res.status(401).json({ success: false, message: "Authentication is required to initiate payment." });
        }

        // Security: reject raw PAN / CVV if a client attempts to transmit unmasked card secrets
        if (req.body.cardNumber || req.body.cvv || req.body.cardCvv || req.body.cvc) {
            return res.status(400).json({
                success: false,
                message: "Full card numbers and CVV must never be transmitted to or stored by the server.",
            });
        }

        const method = String(req.body.method || "").trim().toLowerCase();
        if (!["upi", "card"].includes(method)) {
            return res.status(400).json({
                success: false,
                message: "Online payment method must be 'upi' or 'card'.",
            });
        }

        const upiMode = method === "upi" ? String(req.body.upiMode || "id").trim().toLowerCase() : "";
        const rawUpiId = method === "upi" && upiMode === "id" ? String(req.body.upiId || "").trim() : "";
        if (method === "upi" && upiMode === "id" && !/^[\w.-]+@[\w.-]{2,}$/.test(rawUpiId)) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid UPI ID (e.g. name@okhdfcbank).",
            });
        }

        const cardBrand = method === "card" ? String(req.body.cardBrand || "Card").trim().slice(0, 32) : "";
        const cardLast4 = method === "card" ? String(req.body.cardLast4 || "").replace(/\D/g, "").slice(-4) : "";
        if (method === "card" && !/^\d{4}$/.test(cardLast4)) {
            return res.status(400).json({
                success: false,
                message: "Please provide valid masked card digits (last 4 digits) to initiate card payment.",
            });
        }

        const resolvedUserId = String(req.user.id || req.user._id);
        const orderData = stripSensitiveCardFields(req.body.orderData || req.body.checkoutData || {});
        const orderId = String(orderData.orderId || req.body.orderId || `SK${Date.now().toString().slice(-10)}`).trim();
        orderData.orderId = orderId;

        const idempotencyKey = req.body.idempotencyKey
            ? String(req.body.idempotencyKey).trim()
            : undefined;

        // Prevent duplicate payment if already Paid for this orderId or idempotencyKey
        const existingPaid = await Payment.findOne({
            $or: [
                { orderId, status: "Paid" },
                ...(idempotencyKey ? [{ idempotencyKey, status: "Paid" }] : []),
            ],
        }).lean();

        if (existingPaid) {
            if (String(existingPaid.userId) !== resolvedUserId && req.user.role !== "admin") {
                return res.status(409).json({ success: false, message: "Order reference already completed for another account." });
            }
            const existingOrder = await Order.findOne({ orderId: existingPaid.orderId }).lean();
            return res.status(200).json({
                success: true,
                alreadyPaid: true,
                payment: {
                    paymentId: existingPaid.paymentId,
                    gatewayOrderId: existingPaid.gatewayOrderId,
                    transactionId: existingPaid.transactionId,
                    status: existingPaid.status,
                    amount: existingPaid.amount,
                    currency: existingPaid.currency,
                    method: existingPaid.method,
                },
                order: existingOrder || null,
                message: "Payment already verified for this order.",
            });
        }

        // Compute authoritative INR amount & verify stock from MongoDB
        const quote = await computeVerifiedOrderQuote({ ...orderData, orderId });
        if (!quote.ok) {
            return res.status(quote.status || 400).json({ success: false, message: quote.message });
        }

        const amount = quote.verifiedTotal;
        const currency = "INR";

        if (amount <= 0) {
            return res.status(400).json({
                success: false,
                message: "Payable amount must be greater than ₹0 for online payment.",
            });
        }

        // Reuse active unverified session if same idempotencyKey exists
        if (idempotencyKey) {
            const existingSession = await Payment.findOne({
                idempotencyKey,
                userId: resolvedUserId,
                status: { $in: ["Created", "Pending"] },
            });
            if (existingSession) {
                return res.status(200).json({
                    success: true,
                    reused: true,
                    payment: {
                        paymentId: existingSession.paymentId,
                        gatewayOrderId: existingSession.gatewayOrderId,
                        amount: existingSession.amount,
                        currency: existingSession.currency,
                        method: existingSession.method,
                        upiMode: existingSession.upiMode,
                        upiUri: existingSession.upiUri,
                        maskedUpiId: existingSession.maskedUpiId,
                        cardBrand: existingSession.cardBrand,
                        cardLast4: existingSession.cardLast4,
                        status: existingSession.status,
                        gatewayMode: existingSession.gatewayMode,
                        signature: existingSession.gatewaySignature,
                        expiresAt: existingSession.expiresAt,
                        orderId: existingSession.orderId,
                    },
                    ...getGatewayConfigSummary(),
                });
            }
        }

        const paymentId = `PAY_${Date.now().toString(36).toUpperCase()}_${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
        const gatewayOrderId = `GW_SK_${Date.now().toString().slice(-8)}_${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        const gatewaySignature = computeGatewaySignature({ gatewayOrderId, paymentId, amount, currency });
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

        const upiUri = method === "upi"
            ? `upi://pay?pa=shopkart.merchant@okicici&pn=ShopKart&tr=${encodeURIComponent(paymentId)}&tn=${encodeURIComponent(`Order ${orderId}`)}&am=${amount.toFixed(2)}&cu=INR`
            : "";

        const customer = orderData.customer || {};
        const customerName = String(customer.name || req.user.name || "Customer").trim();
        const customerEmail = String((req.user.role !== "admin" && req.user.email) ? req.user.email : (customer.email || req.user.email || "")).toLowerCase().trim();
        const customerPhone = String(customer.phone || req.user.phone || req.user.mobileNumber || "").trim();

        const configSummary = getGatewayConfigSummary();

        const paymentDoc = await Payment.create({
            paymentId,
            gatewayOrderId,
            idempotencyKey,
            orderId,
            userId: resolvedUserId,
            customerName,
            customerEmail,
            customerPhone,
            amount,
            currency,
            method,
            upiMode: method === "upi" ? (upiMode === "qr" ? "qr" : "id") : "",
            maskedUpiId: rawUpiId ? maskUpiId(rawUpiId) : "",
            upiUri,
            cardBrand,
            cardLast4,
            status: "Created",
            gatewayMode: configSummary.gatewayMode,
            gatewaySignature,
            expiresAt,
            checkoutSnapshot: {
                ...stripSensitiveCardFields(orderData),
                orderId,
                products: quote.verifiedProducts,
                subtotalAmount: quote.calculatedSubtotal,
                deliveryOption: quote.normalizedDeliveryOption,
                deliveryCost: quote.deliveryCost,
                rewardCoinsUsed: quote.rewardCoinsUsed,
                couponCode: quote.appliedCouponCode,
                discount: quote.discount,
                totalAmount: amount,
            },
            metadata: {
                sandboxUpiRawTrigger: rawUpiId && /(fail|decline|pending)/i.test(rawUpiId) ? rawUpiId.split("@")[0].toLowerCase() : "",
            },
        });

        return res.status(201).json({
            success: true,
            message: "Payment session initialized securely.",
            payment: {
                paymentId: paymentDoc.paymentId,
                gatewayOrderId: paymentDoc.gatewayOrderId,
                orderId: paymentDoc.orderId,
                amount: paymentDoc.amount,
                currency: paymentDoc.currency,
                method: paymentDoc.method,
                upiMode: paymentDoc.upiMode,
                upiUri: paymentDoc.upiUri,
                maskedUpiId: paymentDoc.maskedUpiId,
                cardBrand: paymentDoc.cardBrand,
                cardLast4: paymentDoc.cardLast4,
                status: paymentDoc.status,
                gatewayMode: paymentDoc.gatewayMode,
                signature: paymentDoc.gatewaySignature,
                expiresAt: paymentDoc.expiresAt,
            },
            ...configSummary,
        });
    } catch (error) {
        console.error("Initiate payment error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to initialize payment gateway session. Please retry.",
        });
    }
};

/* ================================================================
   POST /api/payments/verify
   Verify payment signature & status on backend; create Order only if Paid
================================================================ */
exports.verifyPayment = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id)) {
            return res.status(401).json({ success: false, message: "Authentication is required to verify payment." });
        }

        // Security: reject raw PAN / CVV if sent
        if (req.body.cardNumber || req.body.cvv || req.body.cardCvv || req.body.cvc) {
            return res.status(400).json({
                success: false,
                message: "Sensitive card details cannot be submitted to payment verification.",
            });
        }

        const resolvedUserId = String(req.user.id || req.user._id);
        const paymentId = String(req.body.paymentId || "").trim();
        const gatewayOrderId = String(req.body.gatewayOrderId || "").trim();

        if (!paymentId) {
            return res.status(400).json({ success: false, message: "paymentId is required for verification." });
        }

        const payment = await Payment.findOne({
            paymentId,
            ...(gatewayOrderId ? { gatewayOrderId } : {}),
        });

        if (!payment) {
            return res.status(404).json({ success: false, message: "Payment session not found." });
        }

        if (String(payment.userId) !== resolvedUserId && req.user.role !== "admin") {
            return res.status(403).json({ success: false, message: "Access denied for this payment session." });
        }

        // Prevent duplicate payment processing
        if (payment.status === "Paid") {
            const existingOrder = await Order.findOne({ orderId: payment.orderId }).lean();
            return res.status(200).json({
                success: true,
                alreadyVerified: true,
                status: "Paid",
                message: "Payment already verified and confirmed.",
                payment,
                order: existingOrder || null,
            });
        }

        let requestedOutcome = String(req.body.outcome || "success").trim().toLowerCase();
        // Enforce deterministic sandbox triggers on VPA/test inputs if user tests fail@upi / pending@upi
        const trigger = String(payment.metadata?.sandboxUpiRawTrigger || "").toLowerCase();
        if (requestedOutcome === "success") {
            if (trigger.includes("fail") || trigger.includes("decline")) {
                requestedOutcome = "failed";
            } else if (trigger.includes("pending")) {
                requestedOutcome = "pending";
            }
        }

        // Handle Cancelled Payment
        if (requestedOutcome === "cancelled" || requestedOutcome === "cancel") {
            payment.status = "Cancelled";
            payment.cancellationReason = String(req.body.reason || "Cancelled by customer during authorization.");
            await payment.save();
            return res.status(200).json({
                success: false,
                status: "Cancelled",
                retryable: true,
                paymentId: payment.paymentId,
                orderId: payment.orderId,
                message: "Payment cancelled. No amount was charged.",
                payment,
            });
        }

        // Handle Pending Payment
        if (requestedOutcome === "pending") {
            payment.status = "Pending";
            if (!payment.transactionId) {
                payment.transactionId = `TXN_PND_${Date.now().toString().slice(-8)}_${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
            }
            await payment.save();
            return res.status(202).json({
                success: false,
                status: "Pending",
                retryable: true,
                paymentId: payment.paymentId,
                transactionId: payment.transactionId,
                orderId: payment.orderId,
                message: "Payment pending: Awaiting confirmation from your bank or UPI app.",
                payment,
            });
        }

        // Handle Failed Payment
        if (requestedOutcome === "failed" || requestedOutcome === "failure") {
            payment.status = "Failed";
            payment.failureReason = String(req.body.reason || "Transaction declined by issuing bank / gateway.");
            if (!payment.transactionId) {
                payment.transactionId = `TXN_FAIL_${Date.now().toString().slice(-8)}`;
            }
            await payment.save();

            // Notify customer of failed attempt
            try {
                const failNotif = await Notification.create({
                    recipientId: resolvedUserId,
                    userId: resolvedUserId,
                    recipientRole: "user",
                    type: "payment",
                    title: "Payment Failed ⚠️",
                    message: `Payment of ₹${Number(payment.amount).toLocaleString("en-IN")} via ${payment.method.toUpperCase()} failed for ref #${payment.orderId}. You can retry safely.`,
                    orderId: payment.orderId,
                    eventKey: `payment_failed_${payment.paymentId}`,
                    read: false,
                    isRead: false,
                    metadata: { paymentId: payment.paymentId, orderId: payment.orderId, status: "Failed" },
                }).catch((e) => { if (e?.code !== 11000) throw e; return null; });
                if (failNotif) emitNotificationCreated(failNotif);
            } catch {
                // notification non-blocking
            }

            return res.status(402).json({
                success: false,
                status: "Failed",
                retryable: true,
                paymentId: payment.paymentId,
                transactionId: payment.transactionId,
                orderId: payment.orderId,
                message: payment.failureReason,
                payment,
            });
        }

        // Check QR expiry before accepting success
        if (payment.upiMode === "qr" && payment.expiresAt && new Date(payment.expiresAt) < new Date()) {
            payment.status = "Failed";
            payment.failureReason = "UPI QR session expired. Please generate a fresh QR code.";
            await payment.save();
            return res.status(400).json({
                success: false,
                status: "Failed",
                retryable: true,
                paymentId: payment.paymentId,
                message: payment.failureReason,
            });
        }

        // Verify Gateway Signature on Backend
        const suppliedSig = String(req.body.signature || "").trim();
        const expectedSig = computeGatewaySignature({
            gatewayOrderId: payment.gatewayOrderId,
            paymentId: payment.paymentId,
            amount: payment.amount,
            currency: payment.currency,
        });

        if (!safeTimingEqual(suppliedSig, expectedSig)) {
            payment.status = "Failed";
            payment.failureReason = "Transaction verification failed: invalid gateway signature.";
            await payment.save();
            return res.status(400).json({
                success: false,
                status: "Failed",
                retryable: true,
                paymentId: payment.paymentId,
                message: payment.failureReason,
            });
        }

        // Verified Paid: record transactionId and persist Order on backend
        const transactionId = `TXN_SK_${Date.now().toString().slice(-8)}_${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
        payment.status = "Paid";
        payment.transactionId = transactionId;
        payment.verifiedAt = new Date();
        await payment.save();

        const orderPayload = {
            ...(payment.checkoutSnapshot || {}),
            ...(stripSensitiveCardFields(req.body.orderData || {})),
            orderId: payment.orderId,
            paymentId: payment.paymentId,
            transactionId,
            paymentMethod: payment.method,
            paymentStatus: "Paid",
        };

        const orderResult = await persistVerifiedOrder({
            reqUser: req.user,
            orderData: orderPayload,
            verifiedPayment: payment,
        });

        if (!orderResult.ok) {
            // Roll back Paid status if stock/order creation failed so user is not shown fake confirmed order
            payment.status = "Failed";
            payment.failureReason = `Order creation failed after authorization: ${orderResult.message}`;
            await payment.save();
            return res.status(orderResult.status || 400).json({
                success: false,
                status: "Failed",
                retryable: false,
                paymentId: payment.paymentId,
                message: orderResult.message,
            });
        }

        return res.status(200).json({
            success: true,
            status: "Paid",
            message: "Payment successful and verified!",
            payment,
            order: orderResult.order,
        });
    } catch (error) {
        console.error("Verify payment error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Transaction verification failed due to a server error. Please retry.",
        });
    }
};

/* ================================================================
   POST /api/payments/webhook
   HMAC-SHA256 authenticated gateway callback/webhook handler
================================================================ */
exports.handlePaymentWebhook = async (req, res) => {
    try {
        const signatureHeader = String(req.headers["x-shopkart-signature"] || "").trim();
        const rawPayload = JSON.stringify(req.body || {});
        const expectedHmac = crypto.createHmac("sha256", getPaymentSecret()).update(rawPayload).digest("hex");

        if (!safeTimingEqual(signatureHeader, expectedHmac)) {
            return res.status(401).json({ success: false, message: "Invalid webhook signature." });
        }

        const { paymentId, status, transactionId, failureReason } = req.body || {};
        if (!paymentId) {
            return res.status(400).json({ success: false, message: "paymentId is required in webhook payload." });
        }

        const payment = await Payment.findOne({ paymentId: String(paymentId).trim() });
        if (!payment) {
            return res.status(404).json({ success: false, message: "Payment record not found." });
        }

        const allowed = ["Pending", "Paid", "Failed", "Cancelled", "Refunded"];
        if (status && allowed.includes(status)) {
            payment.status = status;
            if (transactionId && !payment.transactionId) payment.transactionId = String(transactionId);
            if (failureReason) payment.failureReason = String(failureReason);
            if (status === "Paid" && !payment.verifiedAt) payment.verifiedAt = new Date();
            await payment.save();

            if (payment.orderId && ["Paid", "Failed", "Refunded", "Pending"].includes(status)) {
                const updatedOrder = await Order.findOneAndUpdate(
                    { orderId: payment.orderId },
                    { $set: { paymentStatus: status, transactionId: payment.transactionId || "" } },
                    { returnDocument: "after" }
                ).lean();
                if (updatedOrder) emitOrderEvent("orders:updated", updatedOrder);
            }
        }

        return res.json({ success: true, paymentId: payment.paymentId, status: payment.status });
    } catch (error) {
        console.error("Payment webhook error:", error.message);
        return res.status(500).json({ success: false, message: "Webhook processing failed." });
    }
};

/* ================================================================
   GET /api/payments/:paymentId/status
   Retrieve status of a single payment transaction (owner/admin only)
================================================================ */
exports.getPaymentStatus = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required." });
        }
        const payment = await Payment.findOne({ paymentId: String(req.params.paymentId || "").trim() }).lean();
        if (!payment) {
            return res.status(404).json({ success: false, message: "Payment not found." });
        }
        const reqUserId = String(req.user.id || req.user._id || "");
        if (req.user.role !== "admin" && String(payment.userId) !== reqUserId) {
            return res.status(403).json({ success: false, message: "Access denied for this payment record." });
        }
        return res.json({
            success: true,
            payment: {
                paymentId: payment.paymentId,
                gatewayOrderId: payment.gatewayOrderId,
                transactionId: payment.transactionId,
                orderId: payment.orderId,
                amount: payment.amount,
                currency: payment.currency,
                method: payment.method,
                upiMode: payment.upiMode,
                maskedUpiId: payment.maskedUpiId,
                cardBrand: payment.cardBrand,
                cardLast4: payment.cardLast4,
                status: payment.status,
                gatewayMode: payment.gatewayMode,
                failureReason: payment.failureReason,
                cancellationReason: payment.cancellationReason,
                verifiedAt: payment.verifiedAt,
                createdAt: payment.createdAt,
            },
        });
    } catch (error) {
        console.error("Get payment status error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to fetch payment status." });
    }
};

/* ================================================================
   GET /api/payments
   Admin payment ledger (combines Payment records + legacy orders)
================================================================ */
exports.getPaymentsLedger = async (req, res) => {
    try {
        const payments = await Payment.find({})
            .select("-gatewaySignature -checkoutSnapshot")
            .sort({ createdAt: -1 })
            .lean();

        const orders = await Order.find({})
            .select("orderId customerName customerEmail customer totalAmount paymentMethod paymentStatus transactionId paymentId createdAt paidAt")
            .sort({ createdAt: -1 })
            .lean();

        const coveredOrderIds = new Set(
            payments.filter((p) => p.status === "Paid" && p.orderId).map((p) => p.orderId)
        );

        const combined = [
            ...payments.map((p) => ({
                ...p,
                source: "payment",
            })),
            ...orders
                .filter((o) => !coveredOrderIds.has(o.orderId))
                .map((o) => ({
                    _id: o._id,
                    paymentId: o.paymentId || `ORD-${o.orderId}`,
                    orderId: o.orderId,
                    transactionId: o.transactionId || "",
                    customerName: o.customerName || o.customer?.name || "Customer",
                    customerEmail: o.customerEmail || o.customer?.email || "",
                    amount: Number(o.totalAmount || 0),
                    currency: "INR",
                    method: String(o.paymentMethod || "cod").toLowerCase(),
                    status: o.paymentStatus || (String(o.paymentMethod || "").toLowerCase() === "cod" ? "Pending" : "Paid"),
                    gatewayMode: "historical",
                    createdAt: o.paidAt || o.createdAt,
                    source: "order",
                })),
        ].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

        return res.json({
            success: true,
            count: combined.length,
            payments: combined,
        });
    } catch (error) {
        console.error("Get payments ledger error:", error.message);
        return res.status(500).json({ success: false, message: "Unable to load payment records." });
    }
};
