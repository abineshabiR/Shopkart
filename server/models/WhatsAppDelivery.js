const mongoose = require("mongoose");

/**
 * WhatsApp Delivery Tracking
 *
 * Provides persistent, idempotent tracking for every WhatsApp message sent
 * by ShopKart.  The unique `eventKey` prevents duplicate messages caused by
 * repeated requests, page refreshes, admin double-clicks, or network retries.
 *
 * Delivery states:
 *   pending    – queued for delivery (row created but message not yet sent)
 *   processing – send attempt in progress
 *   sent       – message delivered to WhatsApp successfully
 *   failed     – send attempt failed; retries may be scheduled
 */
const whatsAppDeliverySchema = new mongoose.Schema(
    {
        /* --------------------------------------------------------
           Idempotency key – unique per logical event.
           Examples:
             order-confirmation:SK1234567890
             shipment-status:SK1234567890:shipped
        -------------------------------------------------------- */
        eventKey: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },

        /* The type of WhatsApp notification */
        type: {
            type: String,
            required: true,
            enum: ["order-confirmation", "shipment-status", "wishlist-price", "wishlist-stock"],
            index: true,
        },

        /* Reference to the order this message belongs to (if applicable) */
        orderId: {
            type: String,
            required: false,
            default: "",
            index: true,
        },

        /* Reference to the product this message belongs to (for wishlist notifications) */
        productId: {
            type: String,
            default: "",
            index: true,
        },

        /* Reference to specific product variant (if applicable) */
        variantId: {
            type: String,
            default: "",
        },

        /* Recipient phone number (normalized, digits only) */
        phone: {
            type: String,
            required: true,
        },

        /* Customer name – for display / debugging only */
        customerName: {
            type: String,
            default: "",
        },

        /* The text message that was (or will be) sent */
        messageText: {
            type: String,
            default: "",
        },

        /* Whether a document (invoice PDF) was attached */
        hasDocument: {
            type: Boolean,
            default: false,
        },

        /* Path to the attached document file, if any */
        documentPath: {
            type: String,
            default: "",
        },

        /* Delivery state machine */
        status: {
            type: String,
            enum: ["pending", "processing", "sent", "failed"],
            default: "pending",
            index: true,
        },

        /* Number of send attempts so far */
        attempts: {
            type: Number,
            default: 0,
        },

        /* Maximum allowed attempts (prevents infinite retry loops) */
        maxAttempts: {
            type: Number,
            default: 3,
        },

        /* Human-readable error from the most recent failure */
        lastError: {
            type: String,
            default: "",
        },

        /* Timestamp of the most recent send attempt */
        lastAttemptAt: {
            type: Date,
            default: null,
        },

        /* Timestamp of successful delivery */
        sentAt: {
            type: Date,
            default: null,
        },

        /* Extra context – order status at time of event, etc. */
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
    },
    {
        timestamps: true,
        minimize: false,
    }
);

whatsAppDeliverySchema.index({ orderId: 1, type: 1 });
whatsAppDeliverySchema.index({ productId: 1, type: 1 });
whatsAppDeliverySchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model("WhatsAppDelivery", whatsAppDeliverySchema);
