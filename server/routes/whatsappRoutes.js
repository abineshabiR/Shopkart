const express = require("express");
const {
    getWhatsAppStatus,
    sendWhatsAppMessage,
    sendOtpWhatsApp,
} = require("../services/whatsappService");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

// WhatsApp session readiness flags (no credentials or phone numbers exposed)
router.get("/status", (req, res) => {
    res.json({ success: true, whatsapp: getWhatsAppStatus() });
});

// Admin-only direct WhatsApp message endpoint
router.post("/test-message", verifyToken, requireAdmin, async (req, res) => {
    try {
        const phoneNumber = String(req.body?.phoneNumber ?? "").trim();
        const message = String(req.body?.message ?? "ShopKart WhatsApp test message.").trim();
        if (!phoneNumber) {
            return res.status(400).json({ success: false, message: "phoneNumber is required, including country code." });
        }

        await sendWhatsAppMessage(phoneNumber, message);
        return res.json({ success: true, message: "WhatsApp message sent." });
    } catch (error) {
        return res.status(400).json({ success: false, message: error.message || "Unable to send WhatsApp message." });
    }
});

// Admin-only direct OTP delivery endpoint via WhatsApp
router.post("/send-otp", verifyToken, requireAdmin, async (req, res) => {
    try {
        const { phone, otp, purpose, name } = req.body || {};
        if (!phone || !otp) {
            return res.status(400).json({
                success: false,
                message: "phone and otp are required.",
            });
        }

        const result = await sendOtpWhatsApp({
            phone: String(phone).trim(),
            otp: String(otp).trim(),
            purpose: purpose || "verification",
            name: name || "",
        });

        if (result.sent) {
            return res.json({
                success: true,
                message: "OTP sent via WhatsApp successfully.",
                details: result,
            });
        } else {
            return res.status(400).json({
                success: false,
                message: result.error || "Unable to send WhatsApp OTP.",
                details: result,
            });
        }
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message || "Internal server error while sending WhatsApp OTP.",
        });
    }
});

module.exports = router;
