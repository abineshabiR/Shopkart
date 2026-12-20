const mongoose = require("mongoose");

const supportMessageSchema = new mongoose.Schema(
    {
        id: {
            type: String,
            default: () => `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        },
        sender: {
            type: String,
            enum: ["customer", "admin", "support", "system", "ai"],
            required: true,
            default: "customer",
        },
        senderId: {
            type: String,
            default: "",
        },
        senderName: {
            type: String,
            default: "",
        },
        senderRole: {
            type: String,
            enum: ["customer", "admin", "system"],
            default: "customer",
        },
        message: {
            type: String,
            required: true,
            trim: true,
            maxlength: 3000,
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
        readByCustomer: {
            type: Boolean,
            default: true,
        },
        readByAdmin: {
            type: Boolean,
            default: false,
        },
    },
    { _id: false, strict: false }
);

const supportTicketSchema = new mongoose.Schema(
    {
        ticketId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        userId: {
            type: mongoose.Schema.Types.Mixed,
            index: true,
        },
        customerName: {
            type: String,
            required: true,
            trim: true,
        },
        customerEmail: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            index: true,
        },
        customerPhone: {
            type: String,
            default: "",
            trim: true,
        },
        subject: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200,
        },
        category: {
            type: String,
            enum: [
                "General Inquiry",
                "Order & Delivery",
                "Return & Refund",
                "Payment & Invoice",
                "Product Defect",
                "Other",
            ],
            default: "General Inquiry",
        },
        description: {
            type: String,
            required: true,
            trim: true,
            maxlength: 4000,
        },
        orderId: {
            type: String,
            default: "",
            trim: true,
            index: true,
        },
        status: {
            type: String,
            enum: ["Open", "In Progress", "Waiting for Admin", "Resolved", "Closed"],
            default: "Open",
            index: true,
        },
        priority: {
            type: String,
            enum: ["Low", "Medium", "High", "Urgent"],
            default: "Medium",
        },
        chatKey: {
            type: String,
            required: true,
            index: true,
        },
        messages: [supportMessageSchema],
        lastMessage: {
            type: String,
            default: "",
        },
        lastMessageAt: {
            type: Date,
            default: Date.now,
        },
        unreadCountCustomer: {
            type: Number,
            default: 0,
        },
        unreadCountAdmin: {
            type: Number,
            default: 1,
        },
        messageCount: {
            type: Number,
            default: 0,
        },
    },
    {
        timestamps: true,
        strict: false,
    }
);

// Compound indexes for fast customer/admin queue and sorting queries
supportTicketSchema.index({ userId: 1, lastMessageAt: -1 });
supportTicketSchema.index({ customerEmail: 1, lastMessageAt: -1 });
supportTicketSchema.index({ status: 1, lastMessageAt: -1 });
supportTicketSchema.index({ lastMessageAt: -1, updatedAt: -1 });
supportTicketSchema.index({ unreadCountAdmin: 1, lastMessageAt: -1 });

const SupportTicket = mongoose.model("SupportTicket", supportTicketSchema);
module.exports = SupportTicket;
