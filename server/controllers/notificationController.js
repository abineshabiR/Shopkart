const mongoose = require("mongoose");
const ProductNotification = require("../models/ProductNotification");
const Notification = require("../models/Notification");
const { emitNotificationCreated, emitNotificationRead } = require("../services/supportSocketService");

function getLimit(value, fallback = 50, maximum = 200) {
    const parsed = Number(value ?? fallback);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.min(Math.max(Math.floor(parsed), 1), maximum);
}

/* ============================================================
   PRODUCT CHANGE EVENTS (shared event stream)
============================================================ */
exports.getProductNotifications = async (req, res) => {
    try {
        const query = {};
        const limit = getLimit(req.query.limit, 100, 200);

        if (req.query.productId) {
            query.productId = String(req.query.productId);
        }

        if (req.query.since) {
            const sinceDate = new Date(req.query.since);
            if (Number.isNaN(sinceDate.getTime())) {
                return res.status(400).json({
                    success: false,
                    message: "since must be a valid date",
                });
            }
            query.createdAt = { $gt: sinceDate };
        }

        const notifications = await ProductNotification.find(query)
            .sort({ createdAt: -1 })
            .limit(limit)
            .lean();

        return res.json({
            success: true,
            count: notifications.length,
            notifications,
        });
    } catch (error) {
        console.error("Unable to load product notifications:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load product notifications",
        });
    }
};

exports.getLatestProductNotification = async (req, res) => {
    try {
        const notification = await ProductNotification.findOne()
            .sort({ createdAt: -1 })
            .lean();

        return res.json({ success: true, notification: notification || null });
    } catch (error) {
        console.error("Unable to load latest product notification:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load latest product notification",
        });
    }
};

function buildRecipientQuery(user) {
    if (!user) {
        return { _id: null };
    }

    if (user.role === "admin") {
        return {
            $or: [
                { recipientRole: "admin" },
                { recipientId: "admin" },
            ],
        };
    }

    const userIdStr = String(user.id || user._id || "").trim();
    const conditions = [
        { recipientId: userIdStr, recipientRole: { $ne: "admin" } },
        { userId: userIdStr, recipientRole: { $ne: "admin" } },
    ];
    if (mongoose.isValidObjectId(userIdStr)) {
        conditions.push({
            userId: new mongoose.Types.ObjectId(userIdStr),
            recipientRole: { $ne: "admin" },
        });
    }
    return { $or: conditions };
}

/* ============================================================
   CUSTOMER / ADMIN NOTIFICATION INBOX (RECIPIENT-ISOLATED)
============================================================ */
exports.getNotifications = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }

        const recipientQuery = buildRecipientQuery(req.user);
        const query = { ...recipientQuery };
        if (req.query.unreadOnly === "true") {
            query.$and = [{ $or: [{ read: false }, { isRead: false }] }];
        }

        const notifications = await Notification.find(query)
            .sort({ createdAt: -1 })
            .limit(getLimit(req.query.limit, 50, 200))
            .lean();

        return res.json({
            success: true,
            count: notifications.length,
            notifications,
        });
    } catch (error) {
        console.error("Unable to load notifications:", error);
        return res.status(500).json({ success: false, message: "Unable to load notifications" });
    }
};

exports.getUnreadCount = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }

        const recipientQuery = buildRecipientQuery(req.user);
        const count = await Notification.countDocuments({
            $and: [
                recipientQuery,
                { $or: [{ read: false }, { isRead: false }] },
            ],
        });
        return res.json({ success: true, count, unreadCount: count });
    } catch (error) {
        console.error("Unable to count unread notifications:", error);
        return res.status(500).json({ success: false, message: "Unable to count unread notifications" });
    }
};

exports.createNotification = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }

        let targetRecipientId = String(req.user.id || req.user._id);
        let targetRole = "user";

        if (req.user.role === "admin") {
            if (req.body.recipientId) {
                targetRecipientId = String(req.body.recipientId).trim();
            } else if (req.body.recipientRole === "admin") {
                targetRecipientId = "admin";
            }
            if (["user", "admin", "system"].includes(req.body.recipientRole)) {
                targetRole = req.body.recipientRole;
            }
        }

        const title = String(req.body.title ?? "").trim();
        const message = String(req.body.message ?? "").trim();
        if (!title || !message) {
            return res.status(400).json({
                success: false,
                message: "title and message are required",
            });
        }

        const type = String(req.body.type || "general").trim().slice(0, 60);
        const eventKey = req.body.eventKey ? String(req.body.eventKey).trim() : undefined;

        if (eventKey) {
            const existing = await Notification.findOne({ eventKey }).lean();
            if (existing) {
                return res.status(200).json({ success: true, duplicate: true, notification: existing });
            }
        }

        const notification = await Notification.create({
            recipientId: targetRecipientId,
            userId: mongoose.isValidObjectId(targetRecipientId)
                ? new mongoose.Types.ObjectId(targetRecipientId)
                : targetRecipientId,
            recipientRole: targetRole,
            type,
            title,
            message,
            productId: req.body.productId ? String(req.body.productId) : "",
            productName: req.body.productName ? String(req.body.productName) : "",
            productImage: req.body.productImage ? String(req.body.productImage) : "",
            oldPrice: req.body.oldPrice == null ? null : Number(req.body.oldPrice),
            newPrice: req.body.newPrice == null ? null : Number(req.body.newPrice),
            oldStock: req.body.oldStock == null ? null : Number(req.body.oldStock),
            newStock: req.body.newStock == null ? null : Number(req.body.newStock),
            orderId: req.body.orderId ? String(req.body.orderId) : "",
            eventKey,
            read: false,
            isRead: false,
            metadata: req.body.metadata && typeof req.body.metadata === "object" ? req.body.metadata : {},
        });

        emitNotificationCreated(notification);

        return res.status(201).json({ success: true, notification });
    } catch (error) {
        if (error?.code === 11000 && req.body.eventKey) {
            const existing = await Notification.findOne({ eventKey: String(req.body.eventKey) }).lean();
            return res.status(200).json({ success: true, duplicate: true, notification: existing });
        }
        if (error instanceof mongoose.Error.ValidationError) {
            return res.status(400).json({ success: false, message: "Invalid notification data" });
        }
        console.error("Unable to create notification:", error);
        return res.status(500).json({ success: false, message: "Unable to create notification" });
    }
};

exports.markNotificationRead = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }

        const notifId = req.params.notificationId || req.params.id;
        if (!mongoose.isValidObjectId(notifId)) {
            return res.status(400).json({ success: false, message: "Invalid notification ID" });
        }

        const recipientQuery = buildRecipientQuery(req.user);
        const notification = await Notification.findOneAndUpdate(
            {
                _id: notifId,
                $and: [recipientQuery],
            },
            { $set: { read: true, isRead: true } },
            { returnDocument: "after" }
        ).lean();

        if (!notification) {
            return res.status(404).json({ success: false, message: "Notification not found" });
        }
        emitNotificationRead({
            recipientId: req.user.role === "admin" ? "admin" : String(req.user.id || req.user._id || ""),
            recipientRole: req.user.role === "admin" ? "admin" : "user",
            notificationId: notifId,
        });
        return res.json({ success: true, notification });
    } catch (error) {
        console.error("Unable to mark notification as read:", error);
        return res.status(500).json({ success: false, message: "Unable to mark notification as read" });
    }
};

exports.markAllNotificationsRead = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }

        const recipientQuery = buildRecipientQuery(req.user);
        const result = await Notification.updateMany(
            {
                $and: [
                    recipientQuery,
                    { $or: [{ read: false }, { isRead: false }] },
                ],
            },
            { $set: { read: true, isRead: true } }
        );
        emitNotificationRead({
            recipientId: req.user.role === "admin" ? "admin" : String(req.user.id || req.user._id || ""),
            recipientRole: req.user.role === "admin" ? "admin" : "user",
            all: true,
        });
        return res.json({ success: true, modifiedCount: result.modifiedCount ?? result.nModified ?? 0 });
    } catch (error) {
        console.error("Unable to mark all notifications as read:", error);
        return res.status(500).json({ success: false, message: "Unable to mark all notifications as read" });
    }
};

exports.clearNotifications = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }

        const recipientQuery = buildRecipientQuery(req.user);
        const result = await Notification.deleteMany(recipientQuery);
        emitNotificationRead({
            recipientId: req.user.role === "admin" ? "admin" : String(req.user.id || req.user._id || ""),
            recipientRole: req.user.role === "admin" ? "admin" : "user",
            cleared: true,
        });
        return res.json({ success: true, deletedCount: result.deletedCount ?? 0 });
    } catch (error) {
        console.error("Unable to clear notifications:", error);
        return res.status(500).json({ success: false, message: "Unable to clear notifications" });
    }
};
