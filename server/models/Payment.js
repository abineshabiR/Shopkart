const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
    {
        paymentId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            index: true,
        },
        gatewayOrderId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            index: true,
        },
        transactionId: {
            type: String,
            default: undefined,
            sparse: true,
            unique: true,
            trim: true,
        },
        idempotencyKey: {
            type: String,
            default: undefined,
            sparse: true,
            unique: true,
            trim: true,
        },
        orderId: {
            type: String,
            required: true,
            trim: true,
            index: true,
        },
        userId: {
            type: mongoose.Schema.Types.Mixed,
            required: true,
            index: true,
        },
        customerName: {
            type: String,
            default: "",
            trim: true,
        },
        customerEmail: {
            type: String,
            lowercase: true,
            trim: true,
            default: "",
        },
        customerPhone: {
            type: String,
            default: "",
            trim: true,
        },
        amount: {
            type: Number,
            required: true,
            min: 0,
        },
        currency: {
            type: String,
            default: "INR",
            uppercase: true,
            trim: true,
        },
        method: {
            type: String,
            enum: ["upi", "card", "cod"],
            required: true,
            index: true,
        },
        upiMode: {
            type: String,
            enum: ["id", "qr", ""],
            default: "",
        },
        maskedUpiId: {
            type: String,
            default: "",
        },
        upiUri: {
            type: String,
            default: "",
        },
        cardBrand: {
            type: String,
            default: "",
        },
        cardLast4: {
            type: String,
            default: "",
            maxlength: 4,
        },
        status: {
            type: String,
            enum: ["Created", "Pending", "Paid", "Failed", "Cancelled", "Refunded"],
            default: "Created",
            index: true,
        },
        gatewayMode: {
            type: String,
            default: "sandbox",
        },
        gatewaySignature: {
            type: String,
            default: "",
        },
        failureReason: {
            type: String,
            default: "",
        },
        cancellationReason: {
            type: String,
            default: "",
        },
        verifiedAt: {
            type: Date,
            default: null,
        },
        expiresAt: {
            type: Date,
            default: null,
        },
        checkoutSnapshot: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
    },
    {
        timestamps: true,
    }
);

paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ orderId: 1, status: 1 });

const Payment = mongoose.model("Payment", paymentSchema);
module.exports = Payment;
