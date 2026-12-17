const express = require("express");
const controller = require("../controllers/notificationController");
const { verifyToken } = require("../middleware/authMiddleware");

const router = express.Router();

// Shared product change events used by wishlist price/stock tracking.
router.get("/product-events", controller.getProductNotifications);
router.get("/product-events/latest", controller.getLatestProductNotification);

// Customer/admin notification inbox APIs.
// All inbox endpoints require authenticated user via verifyToken.
router.get("/", verifyToken, controller.getNotifications);
router.get("/unread-count", verifyToken, controller.getUnreadCount);
router.post("/", verifyToken, controller.createNotification);
router.patch("/read-all", verifyToken, controller.markAllNotificationsRead);
router.delete("/clear", verifyToken, controller.clearNotifications);
router.patch("/:notificationId/read", verifyToken, controller.markNotificationRead);

module.exports = router;
