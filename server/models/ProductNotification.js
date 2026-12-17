const mongoose = require("mongoose");

const productNotificationSchema = new mongoose.Schema(
    {
        eventKey: {
            type: String,
            required: true,
            unique: true,
            index: true,
        },

        type: {
            type: String,
            required: true,
            enum: [
                "price",
                "stock",
            ],
            index: true,
        },

        title: {
            type: String,
            required: true,
        },

        message: {
            type: String,
            required: true,
        },

        productId: {
            type: String,
            required: true,
            index: true,
        },

        productName: {
            type: String,
            default: "Product",
        },

        productImage: {
            type: String,
            default: "",
        },

        productCategory: {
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

        eventVersion: {
            type: String,
            default: "",
        },

        createdAt: {
            type: Date,
            default: Date.now,
            index: true,
        },
    },
    {
        timestamps: true,
        strict: false,
    }
);

productNotificationSchema.index({
    productId: 1,
    createdAt: -1,
});

productNotificationSchema.index({
    type: 1,
    createdAt: -1,
});

module.exports = mongoose.model(
    "ProductNotification",
    productNotificationSchema
);