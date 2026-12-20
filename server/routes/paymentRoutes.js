const express = require("express");
const {
    getPaymentConfig,
    initiatePayment,
    verifyPayment,
    handlePaymentWebhook,
    getPaymentStatus,
    getPaymentsLedger,
} = require("../controllers/paymentController");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

// Gateway configuration & capability check (no secret exposure)
router.get("/config", verifyToken, getPaymentConfig);

// Gateway webhook callback (HMAC-SHA256 verified inside controller)
router.post("/webhook", handlePaymentWebhook);

// Admin payment ledger (all Payment records + historical orders)
router.get("/", verifyToken, requireAdmin, getPaymentsLedger);

// Customer online payment initiation & backend verification
router.post("/initiate", verifyToken, initiatePayment);
router.post("/verify", verifyToken, verifyPayment);
router.get("/:paymentId/status", verifyToken, getPaymentStatus);

module.exports = router;
