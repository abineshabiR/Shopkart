const Order = require("../models/Order");

/**
 * Safely look up an order belonging to the requesting customer (or any order for admin).
 */
async function findAuthorizedOrder(orderId, user) {
    if (!orderId || !user) return null;

    const cleanOrderId = String(orderId).trim();
    if (!cleanOrderId) return null;

    const orderDoc = await Order.findOne({ orderId: cleanOrderId })
        .select(
            "orderId userId customerEmail customer orderStatus trackingLocation trackingId expectedDeliveryDate paymentMethod paymentStatus totalAmount returnStatus cancellationStatus createdAt"
        )
        .maxTimeMS(2000)
        .lean();

    if (!orderDoc) return null;
    if (user.role === "admin") return orderDoc;

    const reqUserId = String(user.id || user._id || "").trim();
    const reqEmail = String(user.email || "").toLowerCase().trim();
    const orderUserId = String(orderDoc.userId || orderDoc.customer?.id || orderDoc.customer?.userId || "").trim();
    const orderEmail = String(orderDoc.customerEmail || orderDoc.customer?.email || "").toLowerCase().trim();

    const isOwner =
        (orderUserId && reqUserId && orderUserId === reqUserId) ||
        (orderEmail && reqEmail && orderEmail === reqEmail);

    return isOwner ? orderDoc : null;
}

/**
 * Generate an intelligent, context-aware ShopKart AI Assistant response.
 */
async function generateShopKartAiReply({ messageText, orderId = "", user = null }) {
    const raw = String(messageText || "").trim();
    const text = raw.toLowerCase();

    // Extract Order ID from text if not explicitly selected (e.g., SK123456)
    let resolvedOrderId = String(orderId || "").trim();
    if (!resolvedOrderId) {
        const match = raw.match(/\b(SK[-A-Z0-9]{4,})\b/i);
        if (match) {
            resolvedOrderId = match[1].toUpperCase();
        }
    }

    let order = null;
    if (resolvedOrderId && user) {
        try {
            order = await findAuthorizedOrder(resolvedOrderId, user);
        } catch {
            order = null;
        }
    }

    // 1. Human / Admin escalation
    if (
        /\b(admin|human|agent|person|representative|executive|customer service|support executive|support agent|real person|manager)\b/.test(
            text
        )
    ) {
        return {
            message:
                "I can certainly connect you with a live ShopKart Admin. Click 'Connect to Admin' below, and a support executive will join this chat.",
            connectAdmin: true,
        };
    }

    // 2. Order Tracking / Status
    if (text.includes("where") || text.includes("track") || text.includes("status") || text.includes("location")) {
        if (order) {
            const status = order.orderStatus || order.status || "Processing";
            const location = order.trackingLocation || "Regional Hub Center";
            const trackingRef = order.trackingId ? ` (Tracking ID: ${order.trackingId})` : "";
            return {
                message: `Order #${order.orderId} is currently ${status}${trackingRef}. Latest checkpoint: ${location}. You can view the live milestone timeline on your Order Tracking page.`,
                connectAdmin: false,
            };
        }
        return {
            message:
                "To track your specific order status, please select your Order ID in the chat selector above (or include your Order ID like SK...), or open Account -> Orders.",
            connectAdmin: false,
        };
    }

    // 3. Delivery Date / ETA
    if (text.includes("when") || text.includes("deliver") || text.includes("arrive") || text.includes("time") || text.includes("eta")) {
        if (order) {
            const est = order.expectedDeliveryDate || "within 2-4 business days";
            const status = order.orderStatus || "Processing";
            return {
                message: `Order #${order.orderId} (status: ${status}) has an expected delivery of ${est}. Our courier partner will deliver to your saved shipping address.`,
                connectAdmin: false,
            };
        }
        return {
            message:
                "Standard deliveries typically take 2-4 business days. Express deliveries arrive within 24-48 hours.",
            connectAdmin: false,
        };
    }

    // 4. Cancellation
    if (text.includes("cancel")) {
        if (order) {
            const status = String(order.orderStatus || "").toLowerCase();
            const canCancel = ["order placed", "placed", "confirmed", "processing", "packed"].includes(status);
            return {
                message: canCancel
                    ? `Order #${order.orderId} is currently "${order.orderStatus}" and is eligible for cancellation. Open the Order Tracking page and click "Cancel Order" under Quick Actions.`
                    : `Order #${order.orderId} is currently "${order.orderStatus}" and has already moved past cancellation. You can refuse delivery at the doorstep or initiate a return after delivery.`,
                connectAdmin: false,
            };
        }
        return {
            message:
                "Orders can be cancelled before they are shipped. Open your order under Account -> Orders to check live cancellation eligibility.",
            connectAdmin: false,
        };
    }

    // 5. Return & Replacement
    if (text.includes("return") || text.includes("replace") || text.includes("replacement") || text.includes("exchange") || text.includes("defect")) {
        if (order?.returnStatus) {
            return {
                message: `Return status for Order #${order.orderId}: ${order.returnStatus}. Need more help? Click 'Connect to Admin' anytime.`,
                connectAdmin: false,
            };
        }
        return {
            message:
                "ShopKart offers a 7-day hassle-free return and replacement policy for eligible items. Open your delivered order in Account -> Orders to submit a return or replacement request.",
            connectAdmin: false,
        };
    }

    // 6. Refund
    if (text.includes("refund")) {
        if (order && order.paymentStatus === "Refunded") {
            return {
                message: `Good news! Order #${order.orderId} has already been marked as Refunded. Funds typically reflect in 3-5 business days depending on your bank.`,
                connectAdmin: false,
            };
        }
        return {
            message:
                "Refunds are credited to your original payment source (UPI/Card/Net Banking) within 3-5 business days after pickup and quality verification.",
            connectAdmin: false,
        };
    }

    // 7. Payment / COD / UPI
    if (text.includes("pay") || text.includes("payment") || text.includes("cod") || text.includes("upi") || text.includes("card")) {
        if (order) {
            return {
                message: `Order #${order.orderId} payment method: ${order.paymentMethod || "Online"} (Status: ${order.paymentStatus || "Pending"}, Total: ₹${Number(order.totalAmount || 0).toLocaleString("en-IN")}).`,
                connectAdmin: false,
            };
        }
        return {
            message:
                "ShopKart accepts UPI (GPay, PhonePe, Paytm), Credit/Debit Cards, and Cash on Delivery (COD).",
            connectAdmin: false,
        };
    }

    // 8. Invoice / Bill
    if (text.includes("invoice") || text.includes("bill") || text.includes("receipt") || text.includes("gst")) {
        return {
            message:
                "You can download your official GST tax invoice in PDF format anytime from your Order Details / Tracking page via 'Download Tax Invoice'.",
            connectAdmin: false,
        };
    }

    // 9. Greeting
    if (/^(hi|hello|hey|greetings|good morning|good afternoon|good evening)\b/i.test(text)) {
        return {
            message:
                "Hello! Welcome to ShopKart Customer Support. I can help you with live order tracking, delivery dates, cancellations, returns, refunds, and invoices — or connect you with a live Admin.",
            connectAdmin: false,
        };
    }

    // 10. Helpful fallback + offer Admin connection
    return {
        message:
            "Thank you for reaching out to ShopKart Support! I can assist with order tracking, cancellations, returns, refunds, payments, and invoices. Would you like me to connect you with a live Admin for personalized assistance?",
        connectAdmin: true,
    };
}

module.exports = {
    generateShopKartAiReply,
    findAuthorizedOrder,
};
