const express = require("express");
const {
    createTicket,
    getTickets,
    getTicketById,
    addTicketMessage,
    updateTicketStatus,
    markTicketRead,
    markChatReadByKey,
    getOrCreateChat,
    addChatMessageByKey,
    generateAiAssistantReply,
} = require("../controllers/supportController");
const { verifyToken, optionalToken } = require("../middleware/authMiddleware");

const router = express.Router();

/*
 * Ticket Management
 */
router.post("/tickets", verifyToken, createTicket);
router.get("/tickets", verifyToken, getTickets);
router.get("/tickets/:ticketId", verifyToken, getTicketById);
router.post("/tickets/:ticketId/messages", verifyToken, addTicketMessage);
router.patch("/tickets/:ticketId/status", verifyToken, updateTicketStatus);
router.patch("/tickets/:ticketId/read", verifyToken, markTicketRead);

/*
 * Chat Key Unified Endpoints (Real-time Socket.IO + REST persistence)
 */
router.get("/chat/:chatKey", optionalToken, getOrCreateChat);
router.post("/chat/:chatKey/messages", optionalToken, addChatMessageByKey);
router.post("/chat/:chatKey/ai", optionalToken, generateAiAssistantReply);
router.patch("/chat/:chatKey/read", verifyToken, markChatReadByKey);

module.exports = router;
