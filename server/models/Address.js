const mongoose = require("mongoose");

const addressSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.Mixed,
            required: true,
            index: true,
        },
        fullName: {
            type: String,
            trim: true,
            default: "",
        },
        mobileNumber: {
            type: String,
            trim: true,
            default: "",
        },
        houseNumber: {
            type: String,
            trim: true,
            default: "",
        },
        street: {
            type: String,
            trim: true,
            default: "",
        },
        area: {
            type: String,
            trim: true,
            default: "",
        },
        landmark: {
            type: String,
            trim: true,
            default: "",
        },
        city: {
            type: String,
            trim: true,
            default: "",
        },
        district: {
            type: String,
            trim: true,
            default: "",
        },
        state: {
            type: String,
            trim: true,
            default: "",
        },
        pincode: {
            type: String,
            trim: true,
            default: "",
        },
        addressType: {
            type: String,
            enum: ["Home", "Work", "Other"],
            default: "Home",
        },
        isDefault: {
            type: Boolean,
            default: false,
        },
        isDefaultBilling: {
            type: Boolean,
            default: false,
        },
    },
    {
        timestamps: true,
        strict: false,
        collection: "addresses",
    }
);

const Address = mongoose.model("Address", addressSchema);
module.exports = Address;
