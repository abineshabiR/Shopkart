const express = require("express");
const {
    getWhatsAppStatus,
    sendWhatsAppMessage,
    sendOtpWhatsApp,
} = require("../services/whatsappService");

const router = express.Router();

// Development status endpoint. Do not expose this API publicly without authentication.
router.get("/status", (req, res) => {
    res.json({ success: true, whatsapp: getWhatsAppStatus() });
});

// Manual test endpoint for local development only. Restrict/remove before deployment.
router.post("/test-message", async (req, res) => {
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

// Direct OTP delivery endpoint via WhatsApp
router.post("/send-otp", async (req, res) => {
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
