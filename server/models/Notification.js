const mongoose = require("mongoose");

/**
 * Customer-facing notification inbox.
 *
 * ProductNotification stores shared product-change events. Notification stores
 * the individual notification delivered to a customer (or admin) so that
 * read/unread state is independent for each recipient.
 */
const notificationSchema = new mongoose.Schema(
    {
        recipientId: {
            type: String,
            required: false,
            trim: true,
            index: true,
        },
        userId: {
            type: mongoose.Schema.Types.Mixed,
            index: true,
        },
        recipientRole: {
            type: String,
            enum: ["user", "admin", "system"],
            default: "user",
            index: true,
        },
        type: {
            type: String,
            required: true,
            trim: true,
            default: "general",
            index: true,
        },
        title: {
            type: String,
            required: true,
            trim: true,
            maxlength: 160,
        },
        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 2000,
        },
        read: {
            type: Boolean,
            default: false,
            index: true,
        },
        isRead: {
            type: Boolean,
            default: false,
        },
        productId: {
            type: String,
            default: "",
            index: true,
        },
        productName: {
            type: String,
            default: "",
        },
        productImage: {
            type: String,
            default: "",
        },
        oldPrice: {
            type: Number,
            default: null,
        },
        newPrice: {
            type: Number,
            default: null,
        },
        oldStock: {
            type: Number,
            default: null,
        },
        newStock: {
            type: Number,
            default: null,
        },
        orderId: {
            type: String,
            default: "",
            index: true,
        },
        eventKey: {
            type: String,
            default: undefined,
            unique: true,
            sparse: true,
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
    },
    {
        timestamps: true,
        minimize: false,
        strict: false,
    }
);

notificationSchema.index({ recipientId: 1, createdAt: -1 });
notificationSchema.index({ recipientId: 1, read: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.model("Notification", notificationSchema);
