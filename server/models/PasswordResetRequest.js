const mongoose = require("mongoose");

const passwordResetRequestSchema = new mongoose.Schema(
    {
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true
        },

        status: {
            type: String,
            enum: [
                "pending",
                "approved",
                "rejected",
                "completed"
            ],
            default: "pending"
        },

        requestedAt: {
            type: Date,
            default: Date.now
        },

        approvedAt: {
            type: Date
        }
    },
    {
        timestamps: true
    }
);

const PasswordResetRequest =
    mongoose.model(
        "PasswordResetRequest",
        passwordResetRequestSchema
    );

module.exports = PasswordResetRequest;