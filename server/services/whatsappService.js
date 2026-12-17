const { Client, LocalAuth, MessageMedia } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");

const client = new Client({
    authStrategy: new LocalAuth({ clientId: "shopkart" }),
    puppeteer: {
        headless: true,
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-accelerated-2d-canvas",
            "--disable-gpu",
            "--disable-features=IsolateOrigins,site-per-process",
            "--disable-site-isolation-trials",
        ],
    },
});

let isWhatsAppReady = false;
let initializationPromise = null;
let lastError = null;

client.on("qr", (qr) => {
    console.log("\n====================================");
    console.log(" SHOPKART WHATSAPP QR CODE");
    console.log(" Scan using WhatsApp > Linked Devices");
    console.log("====================================\n");
    qrcode.generate(qr, { small: true });
});

client.on("loading_screen", (percent, message) => {
    console.log(`WhatsApp loading: ${percent}% - ${message}`);
});

client.on("change_state", (state) => {
    console.log("WhatsApp state changed:", state);
});

client.on("authenticated", () => {
    console.log("WhatsApp authentication successful.");
});

client.on("ready", () => {
    isWhatsAppReady = true;
    lastError = null;
    console.log("ShopKart WhatsApp is connected and ready.");
});

client.on("auth_failure", (message) => {
    isWhatsAppReady = false;
    lastError = String(message || "WhatsApp authentication failed");
    console.error("WhatsApp authentication failed:", lastError);
});

client.on("disconnected", (reason) => {
    isWhatsAppReady = false;
    lastError = String(reason || "WhatsApp disconnected");
    console.warn("WhatsApp disconnected:", lastError);
});

async function startWhatsApp() {
    if (isWhatsAppReady) return;
    if (initializationPromise) return initializationPromise;

    initializationPromise = client.initialize()
        .catch((error) => {
            lastError = error.message;
            console.error("Unable to start WhatsApp:", error.message);
            throw error;
        })
        .finally(() => {
            // Allow a future retry if initialization failed.
            if (!isWhatsAppReady) initializationPromise = null;
        });

    return initializationPromise;
}

function normalizePhoneNumber(phoneNumber) {
    const indian = normalizeIndianPhone(phoneNumber);
    if (indian) return indian;

    const normalized = String(phoneNumber ?? "").replace(/\D/g, "");
    if (!/^\d{10,15}$/.test(normalized)) {
        throw new Error("Enter a valid phone number with country code, digits only.");
    }
    return normalized;
}

async function sendWhatsAppMessage(phoneNumber, message) {
    if (!isWhatsAppReady) {
        throw new Error("WhatsApp is not connected. Check the QR/session and /api/whatsapp/status.");
    }
    const normalizedNumber = normalizePhoneNumber(phoneNumber);
    const text = String(message ?? "").trim();
    if (!text) throw new Error("Message cannot be empty.");

    const chatId = `${normalizedNumber}@c.us`;
    return client.sendMessage(chatId, text);
}

async function sendWhatsAppDocument(phoneNumber, filePath, caption = "", customFilename = "") {
    if (!isWhatsAppReady) {
        throw new Error("WhatsApp is not connected. Check the QR/session and /api/whatsapp/status.");
    }
    const normalizedNumber = normalizePhoneNumber(phoneNumber);
    const media = MessageMedia.fromFilePath(filePath);
    if (customFilename) {
        media.filename = customFilename;
    }
    return client.sendMessage(`${normalizedNumber}@c.us`, media, {
        caption: String(caption ?? "").slice(0, 1000),
        sendMediaAsDocument: true,
    });
}

function getWhatsAppStatus() {
    return {
        ready: isWhatsAppReady,
        initializing: Boolean(initializationPromise) && !isWhatsAppReady,
        lastError,
    };
}

/* ================================================================
   PHONE NORMALIZATION FOR INDIAN NUMBERS
   ================================================================
   The ShopKart checkout collects 10-digit Indian phone numbers.
   This helper ensures the country code 91 is present exactly once.
================================================================ */

function normalizeIndianPhone(phone) {
    let digits = String(phone ?? "").replace(/\D/g, "");

    // Already has +91 or 91 prefix
    if (digits.length === 12 && digits.startsWith("91")) {
        return digits; // 91XXXXXXXXXX
    }

    // Raw 10-digit Indian mobile
    if (digits.length === 10) {
        return `91${digits}`;
    }

    // 0-prefixed landline style: 0XXXXXXXXXX
    if (digits.length === 11 && digits.startsWith("0")) {
        return `91${digits.slice(1)}`;
    }

    // Already looks like a full international number (>12 digits not starting with 91)
    if (digits.length >= 10 && digits.length <= 15) {
        return digits;
    }

    return null; // invalid
}

/* ================================================================
   VALIDATE PHONE (returns { valid, normalized, error })
================================================================ */

function validatePhone(phone) {
    const normalized = normalizeIndianPhone(phone);
    if (!normalized) {
        return { valid: false, normalized: null, error: "Invalid phone number." };
    }
    return { valid: true, normalized, error: null };
}

/* ================================================================
   ORDER CONFIRMATION MESSAGE
================================================================ */

function buildOrderConfirmationMessage(order) {
    const customer = order?.customer || order?.user || {};
    const customerName = customer?.name || order?.customerName || "Customer";
    const orderId = String(order?.orderId || order?.id || order?._id || "").trim();
    const totalAmount = Number(order?.totalAmount ?? order?.total ?? order?.grandTotal ?? order?.amount ?? 0);
    const orderStatus = order?.orderStatus || order?.status || "Order Placed";
    const expectedDelivery = order?.expectedDeliveryDate || order?.expectedDelivery || "To be updated";

    return (
        `Hello ${customerName}!\n\n` +
        `Thank you for shopping with ShopKart.\n\n` +
        `Your order has been confirmed.\n\n` +
        `Order ID: ${orderId}\n` +
        `Order Amount: ₹${totalAmount.toLocaleString("en-IN")}\n` +
        `Order Status: ${orderStatus}\n` +
        `Expected Delivery: ${expectedDelivery}\n\n` +
        `📄 Your official Tax Invoice is attached below as a PDF document.\n\n` +
        `Thank you for choosing ShopKart!`
    );
}

/* ================================================================
   SHIPMENT STATUS UPDATE MESSAGE
================================================================ */

function buildShipmentUpdateMessage(order, newStatus) {
    const customer = order?.customer || order?.user || {};
    const customerName = customer?.name || order?.customerName || "Customer";
    const orderId = String(order?.orderId || order?.id || order?._id || "").trim();
    const trackingId = order?.trackingId || order?.trackingNumber || "";
    const currentLocation =
        order?.currentLocation ||
        order?.trackingLocation ||
        order?.shipment?.currentLocation ||
        "";
    const expectedDelivery = order?.expectedDeliveryDate || order?.expectedDelivery || "To be updated";

    let msg =
        `Hello ${customerName}!\n\n` +
        `Your ShopKart order has been updated.\n\n` +
        `Order ID: ${orderId}\n`;

    if (trackingId) {
        msg += `Tracking ID: ${trackingId}\n`;
    }

    msg += `Current Status: ${newStatus}\n`;

    if (currentLocation) {
        msg += `Tracking Location: ${currentLocation}\n`;
    }

    msg += `Expected Delivery: ${expectedDelivery}\n\n`;
    msg += `Thank you for shopping with ShopKart!`;

    return msg;
}

/* ================================================================
   NORMALIZE STATUS (mirrors the frontend ORDER_STATUS logic)
================================================================ */

function normalizeOrderStatus(value) {
    const status = String(value || "").trim().toLowerCase();

    if (["pending", "created", "order placed", "orderplaced", "placed"].includes(status)) {
        return "Order Placed";
    }
    if (status === "processing") return "Processing";
    if (["packed"].includes(status)) return "Packed";
    if (["in transit", "in-transit", "shipped", "dispatched", "dispatch"].includes(status)) {
        return "Shipped";
    }
    if (["out for delivery", "out_for_delivery", "out-for-delivery"].includes(status)) {
        return "Out for Delivery";
    }
    if (["delivered", "complete", "completed"].includes(status)) return "Delivered";
    if (["cancelled", "canceled", "cancel"].includes(status)) return "Cancelled";

    return String(value || "Order Placed").trim();
}

/* ================================================================
   OTP VERIFICATION MESSAGE BUILDER
================================================================ */

function buildOtpMessage({ otp, purpose = "verification", name = "" }) {
    const greeting = name ? `Hello ${name}!` : "Hello!";
    let actionText = "verifying your ShopKart account";
    if (purpose === "register") {
        actionText = "completing your ShopKart account registration";
    } else if (purpose === "forgot-password") {
        actionText = "resetting your ShopKart account password";
    }

    return (
        `🔐 *ShopKart Verification Code*\n\n` +
        `${greeting}\n\n` +
        `Your One-Time Password (OTP) for ${actionText} is:\n\n` +
        `*${otp}*\n\n` +
        `⏱️ *Valid for 1 minute.*\n` +
        `⚠️ *Security Warning:* Please do not share this OTP with anyone, including ShopKart staff.\n\n` +
        `Thank you for choosing ShopKart! 🛒\n` +
        `_ShopKart Security Team_`
    );
}

/* ================================================================
   SEND OTP VIA WHATSAPP (Safe & Non-blocking)
================================================================ */

async function sendOtpWhatsApp({ phone, otp, purpose, name = "" }) {
    try {
        const phoneResult = validatePhone(phone);
        if (!phoneResult.valid) {
            console.warn(`[WhatsApp OTP] Phone validation failed for "${phone}": ${phoneResult.error}`);
            return {
                sent: false,
                normalizedPhone: null,
                error: phoneResult.error || "Invalid phone number.",
            };
        }

        const normalizedPhone = phoneResult.normalized;
        const status = getWhatsAppStatus();

        if (!status.ready) {
            console.warn(`[WhatsApp OTP] WhatsApp client is not connected. OTP could not be delivered to ${normalizedPhone}. Server status:`, status);
            return {
                sent: false,
                normalizedPhone,
                error: "WhatsApp service is not currently connected. Check QR scan in terminal.",
            };
        }

        const messageText = buildOtpMessage({ otp, purpose, name });
        console.log(`[WhatsApp OTP] Sending ${purpose} OTP to ${normalizedPhone}...`);
        await sendWhatsAppMessage(normalizedPhone, messageText);
        console.log(`[WhatsApp OTP] SUCCESS: OTP delivered to ${normalizedPhone}`);

        return {
            sent: true,
            normalizedPhone,
            error: null,
        };
    } catch (error) {
        console.error(`[WhatsApp OTP] Error sending OTP to ${phone}:`, error.message);
        return {
            sent: false,
            normalizedPhone: null,
            error: error.message || "Unable to send WhatsApp OTP.",
        };
    }
}

/* ================================================================
   WISHLIST NOTIFICATION MESSAGE BUILDERS
================================================================ */

function buildWishlistPriceMessage({ customerName = "Customer", productName, oldPrice, newPrice, isPriceDrop, variantTitle = "" }) {
    const displayName = variantTitle ? `${productName} (${variantTitle})` : productName;
    const formattedNewPrice = Number(newPrice || 0).toLocaleString("en-IN");
    const formattedOldPrice = Number(oldPrice || 0).toLocaleString("en-IN");

    if (isPriceDrop) {
        return `Price Drop Alert! ${displayName} is now ₹${formattedNewPrice}, down from ₹${formattedOldPrice}. Visit ShopKart to check it out.`;
    }

    return `Price Update: The price of ${displayName} has changed from ₹${formattedOldPrice} to ₹${formattedNewPrice}. Visit ShopKart for details.`;
}

function buildWishlistStockMessage({ customerName = "Customer", productName, becameOutOfStock, becameBackInStock, variantTitle = "" }) {
    const displayName = variantTitle ? `${productName} (${variantTitle})` : productName;

    if (becameOutOfStock) {
        return `ShopKart Stock Alert: ${displayName} from your wishlist is now out of stock.`;
    }

    if (becameBackInStock) {
        return `ShopKart Back in Stock Alert: Good news! ${displayName} from your wishlist is available again. Visit ShopKart to check it out.`;
    }

    return `ShopKart Stock Update: Inventory for ${displayName} in your wishlist has been updated.`;
}

/* ================================================================
   DISPATCH WISHLIST WHATSAPP ALERT (Safe, Idempotent, Non-blocking)
================================================================ */

async function dispatchWishlistWhatsAppAlert({
    eventKey,
    type,
    phone,
    customerName,
    messageText,
    productId,
    variantId,
    metadata,
}) {
    try {
        const WhatsAppDelivery = require("../models/WhatsAppDelivery");

        // 1. Validate phone number
        const phoneResult = validatePhone(phone);
        if (!phoneResult.valid) {
            console.warn(`[WhatsApp Wishlist] Invalid phone "${phone}" for customer "${customerName}": ${phoneResult.error}`);
            return {
                sent: false,
                duplicate: false,
                error: phoneResult.error || "Invalid phone number.",
                delivery: null,
            };
        }

        const normalizedPhone = phoneResult.normalized;

        // 2. Check for existing delivery record (idempotency)
        let delivery = await WhatsAppDelivery.findOne({ eventKey }).lean(false);
        if (delivery) {
            if (delivery.status === "sent") {
                return { sent: true, duplicate: true, error: null, delivery: delivery.toObject ? delivery.toObject() : delivery };
            }
            if (delivery.status === "processing") {
                return { sent: false, duplicate: true, error: "Message is currently being processed.", delivery: delivery.toObject ? delivery.toObject() : delivery };
            }
            if (delivery.status === "failed" && delivery.attempts >= delivery.maxAttempts) {
                return { sent: false, duplicate: true, error: `Max retry attempts reached.`, delivery: delivery.toObject ? delivery.toObject() : delivery };
            }
        }

        // 3. Create or update delivery record -> processing
        if (!delivery) {
            try {
                delivery = await WhatsAppDelivery.create({
                    eventKey,
                    type,
                    productId: String(productId || ""),
                    variantId: String(variantId || ""),
                    phone: normalizedPhone,
                    customerName: customerName || "",
                    messageText,
                    status: "processing",
                    attempts: 0,
                    metadata: metadata || {},
                });
            } catch (err) {
                if (err?.code === 11000) {
                    delivery = await WhatsAppDelivery.findOne({ eventKey });
                    if (delivery?.status === "sent") {
                        return { sent: true, duplicate: true, error: null, delivery: delivery.toObject ? delivery.toObject() : delivery };
                    }
                } else {
                    console.error("[WhatsApp Wishlist] Delivery record creation failed:", err.message);
                    return { sent: false, duplicate: false, error: err.message, delivery: null };
                }
            }
        }

        if (delivery) {
            delivery.status = "processing";
            delivery.attempts = (delivery.attempts || 0) + 1;
            delivery.lastAttemptAt = new Date();
            await delivery.save();
        }

        // 4. Check WhatsApp client readiness
        const waStatus = getWhatsAppStatus();
        if (!waStatus.ready) {
            if (delivery) {
                delivery.status = "failed";
                delivery.lastError = "WhatsApp service is not connected.";
                await delivery.save();
            }
            console.warn(`[WhatsApp Wishlist] WhatsApp client is not connected. Alert recorded as failed for ${normalizedPhone}.`);
            return {
                sent: false,
                duplicate: false,
                error: "WhatsApp service is not connected.",
                delivery: delivery && delivery.toObject ? delivery.toObject() : delivery,
            };
        }

        // 5. Send message
        await sendWhatsAppMessage(normalizedPhone, messageText);
        if (delivery) {
            delivery.status = "sent";
            delivery.sentAt = new Date();
            delivery.lastError = "";
            await delivery.save();
        }

        console.log(`[WhatsApp Wishlist] ${type} sent to ${normalizedPhone} for product ${productId}`);
        return {
            sent: true,
            duplicate: false,
            error: null,
            delivery: delivery && delivery.toObject ? delivery.toObject() : delivery,
        };
    } catch (err) {
        console.error(`[WhatsApp Wishlist] Error delivering ${type} to ${phone}:`, err.message);
        try {
            const WhatsAppDelivery = require("../models/WhatsAppDelivery");
            await WhatsAppDelivery.findOneAndUpdate(
                { eventKey },
                {
                    $set: {
                        status: "failed",
                        lastError: String(err?.message || "Unknown send error"),
                        lastAttemptAt: new Date(),
                    },
                    $inc: { attempts: 1 },
                }
            );
        } catch (_) {}
        return {
            sent: false,
            duplicate: false,
            error: err.message || "Failed to dispatch WhatsApp alert.",
            delivery: null,
        };
    }
}

async function stopWhatsApp() {
    try {
        if (client) {
            await client.destroy();
            console.log("WhatsApp client safely stopped.");
        }
    } catch (err) {
        console.warn("Notice: Error while closing WhatsApp client:", err.message);
    } finally {
        isWhatsAppReady = false;
        initializationPromise = null;
    }
}

module.exports = {
    startWhatsApp,
    stopWhatsApp,
    sendWhatsAppMessage,
    sendWhatsAppDocument,
    getWhatsAppStatus,
    normalizeIndianPhone,
    validatePhone,
    buildOrderConfirmationMessage,
    buildShipmentUpdateMessage,
    normalizeOrderStatus,
    buildOtpMessage,
    sendOtpWhatsApp,
    buildWishlistPriceMessage,
    buildWishlistStockMessage,
    dispatchWishlistWhatsAppAlert,
};


