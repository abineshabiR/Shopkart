const express = require("express");
const {
    createOrder,
    getOrders,
    getOrderById,
    updateOrder,
    cancelOrder,
    requestReturn,
    sendOrderConfirmation,
    sendShipmentUpdate,
    getOrderDeliveries,
    retryWhatsAppDelivery,
    downloadInvoice,
} = require("../controllers/orderController");

const { verifyToken, requireAdmin, optionalToken } = require("../middleware/authMiddleware");

const router = express.Router();

/*
 * GET /api/orders
 * Retrieve orders (admin retrieves all, customers retrieve only their own).
 */
router.get("/", verifyToken, getOrders);

/*
 * POST /api/orders
 * Create and persist a new order in MongoDB (strictly authenticated).
 */
router.post("/", verifyToken, createOrder);

/*
 * WhatsApp Order & Delivery Management Routes (registered before /:orderId wildcard)
 */
router.post("/confirm-whatsapp", verifyToken, sendOrderConfirmation);
router.post("/shipment-update-whatsapp", verifyToken, requireAdmin, sendShipmentUpdate);
router.get("/whatsapp-deliveries/:orderId", verifyToken, requireAdmin, getOrderDeliveries);
router.post("/retry-whatsapp/:deliveryId", verifyToken, requireAdmin, retryWhatsAppDelivery);

/*
 * GET /api/orders/:orderId/invoice
 * Download or view the PDF tax invoice for an order.
 */
router.get("/:orderId/invoice", optionalToken, downloadInvoice);

/*
 * GET /api/orders/:orderId
 * Retrieve a single order by orderId or _id with ownership verification.
 */
router.get("/:orderId", verifyToken, getOrderById);

/*
 * POST /api/orders/:orderId/cancel
 * Customer order cancellation (verified token, ownership check, inventory restocked)
 */
router.post("/:orderId/cancel", verifyToken, cancelOrder);

/*
 * POST /api/orders/:orderId/return
 * Customer return / replacement request (ownership checked in controller)
 */
router.post("/:orderId/return", verifyToken, requestReturn);

/*
 * PUT /api/orders/:orderId
 * Update order status or shipment details in MongoDB (admin only).
 */
router.put("/:orderId", verifyToken, requireAdmin, updateOrder);

module.exports = router;
