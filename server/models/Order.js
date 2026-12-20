const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema(
    {
        productId: {
            type: mongoose.Schema.Types.Mixed,
        },
        id: {
            type: String,
        },
        name: {
            type: String,
            required: false,
            default: "",
        },
        productName: {
            type: String,
            default: "",
        },
        price: {
            type: Number,
            required: false,
            default: 0,
        },
        quantity: {
            type: Number,
            required: false,
            default: 1,
        },
        image: {
            type: String,
            default: "",
        },
        imageUrl: {
            type: String,
            default: "",
        },
        images: [String],
        selectedSize: String,
        selectedColor: String,
    },
    { _id: false, strict: false }
);

const trackingHistorySchema = new mongoose.Schema(
    {
        status: {
            type: String,
            required: true,
        },
        location: {
            type: String,
            default: "",
        },
        date: {
            type: Date,
            default: Date.now,
        },
        completed: {
            type: Boolean,
            default: false,
        },
    },
    { _id: false, strict: false }
);

const orderSchema = new mongoose.Schema(
    {
        orderId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        customer: {
            name: { type: String, default: "" },
            email: { type: String, lowercase: true, trim: true, default: "" },
            phone: { type: String, default: "" },
            address: { type: String, default: "" },
            city: { type: String, default: "" },
            state: { type: String, default: "" },
            district: { type: String, default: "" },
            pincode: { type: String, default: "" },
        },
        customerName: String,
        customerEmail: String,
        customerPhone: String,
        checkoutMode: {
            type: String,
            enum: ["cart", "buy_now"],
            default: "cart",
        },
        products: [orderItemSchema],
        deliveryOption: {
            type: String,
            default: "standard",
        },
        deliveryCost: {
            type: Number,
            default: 0,
        },
        expectedDeliveryDate: {
            type: String,
            default: "",
        },
        subtotalAmount: {
            type: Number,
            default: 0,
        },
        rewardCoinsUsed: {
            type: Number,
            default: 0,
        },
        rewardCoinsEarned: {
            type: Number,
            default: 0,
        },
        totalAmount: {
            type: Number,
            required: true,
            default: 0,
        },
        paymentMethod: {
            type: String,
            default: "cod",
        },
        paymentStatus: {
            type: String,
            enum: ["Pending", "Paid", "Failed", "Refunded"],
            default: "Pending",
        },
        paymentId: {
            type: String,
            default: "",
            index: true,
        },
        transactionId: {
            type: String,
            default: "",
        },
        orderStatus: {
            type: String,
            enum: [
                "Order Placed",
                "Processing",
                "Packed",
                "Shipped",
                "Out for Delivery",
                "Delivered",
                "Cancelled",
            ],
            default: "Order Placed",
        },
        trackingId: {
            type: String,
            default: "",
        },
        trackingLocation: {
            type: String,
            default: "Bangalore, Karnataka",
        },
        replacementUntil: Date,
        trackingHistory: [trackingHistorySchema],
        cancellationStatus: {
            type: String,
            default: "",
        },
        cancellationReason: {
            type: String,
            default: "",
        },
        cancellationComment: {
            type: String,
            default: "",
        },
        cancellationDate: Date,
        returnRequestId: {
            type: String,
            default: "",
        },
        returnStatus: {
            type: String,
            default: "",
        },
        returnReason: {
            type: String,
            default: "",
        },
        returnDescription: {
            type: String,
            default: "",
        },
        replacementRequestId: {
            type: String,
            default: "",
        },
        replacementStatus: {
            type: String,
            default: "",
        },
        replacementReason: {
            type: String,
            default: "",
        },
        replacementDescription: {
            type: String,
            default: "",
        },
    },
    {
        timestamps: true,
        strict: false,
    }
);

const Order = mongoose.model("Order", orderSchema);
module.exports = Order;
