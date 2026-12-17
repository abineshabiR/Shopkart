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

const { verifyToken, optionalToken } = require("../middleware/authMiddleware");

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
 * Customer return / replacement request
 */
router.post("/:orderId/return", verifyToken, requestReturn);

/*
 * PUT /api/orders/:orderId
 * Update order status or shipment details in MongoDB.
 */
router.put("/:orderId", updateOrder);

/*
 * POST /api/orders/confirm-whatsapp
 * Send order-confirmation WhatsApp message.
 * Called by the Checkout page after saving the order to localStorage.
 */
router.post("/confirm-whatsapp", sendOrderConfirmation);

/*
 * POST /api/orders/shipment-update-whatsapp
 * Send shipment-status update WhatsApp message.
 * Called by the Admin Orders page when status is changed.
 */
router.post("/shipment-update-whatsapp", sendShipmentUpdate);

/*
 * GET /api/orders/whatsapp-deliveries/:orderId
 * Retrieve all WhatsApp delivery records for a given order (admin/debug).
 */
router.get("/whatsapp-deliveries/:orderId", getOrderDeliveries);

/*
 * POST /api/orders/retry-whatsapp/:deliveryId
 * Retry a failed WhatsApp delivery (admin).
 */
router.post("/retry-whatsapp/:deliveryId", retryWhatsAppDelivery);

module.exports = router;
