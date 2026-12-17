const mongoose = require("mongoose");

const couponSchema = new mongoose.Schema(
    {
        code: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true
        },
        description: {
            type: String,
            default: ""
        },
        discountType: {
            type: String,
            enum: ["percentage", "fixed"],
            default: "percentage"
        },
        discountValue: {
            type: Number,
            required: true,
            min: 0
        },
        minimumOrder: {
            type: Number,
            default: 0
        },
        maximumDiscount: {
            type: Number,
            default: 0
        },
        startDate: {
            type: Date,
            default: null
        },
        endDate: {
            type: Date,
            default: null
        },
        usageLimit: {
            type: Number,
            default: 0
        },
        usedCount: {
            type: Number,
            default: 0
        },
        applicableCategories: {
            type: [String],
            default: []
        },
        applicableProducts: {
            type: [String],
            default: []
        },
        status: {
            type: String,
            enum: ["Active", "Inactive", "Expired"],
            default: "Active"
        },
        active: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true,
        strict: false
    }
);

module.exports = mongoose.model("Coupon", couponSchema);
