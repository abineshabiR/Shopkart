const mongoose = require("mongoose");
const SupportTicket = require("../models/SupportTicket");
const Notification = require("../models/Notification");
const { generateShopKartAiReply } = require("../services/supportAiService");
const {
    emitSupportMessage,
    emitSupportTicketCreated,
    emitSupportTicketUpdated,
    emitSupportMessagesRead,
    emitNotificationCreated,
} = require("../services/supportSocketService");

// Per-conversation mutex to serialize concurrent writes on the same ticket/chatKey
const conversationLocks = new Map();
async function withChatLock(lockKey, task) {
    const key = String(lockKey || "default");
    const prev = conversationLocks.get(key) || Promise.resolve();
    let release;
    const next = new Promise((resolve) => {
        release = resolve;
    });
    const tail = prev.then(() => next, () => next);
    conversationLocks.set(key, tail);

    try {
        await prev;
        return await task();
    } finally {
        release();
        if (conversationLocks.get(key) === tail) {
            conversationLocks.delete(key);
        }
    }
}

/**
 * Helper: Generate unique human-readable Ticket ID (e.g. TICK-104829)
 */
function generateTicketId() {
    const timestamp = Date.now().toString().slice(-6);
    const rand = Math.floor(100 + Math.random() * 900);
    return `TICK-${timestamp}${rand.toString().slice(0, 2)}`;
}

function generateChatTicketId() {
    const timestamp = Date.now().toString().slice(-6);
    const rand = Math.floor(100 + Math.random() * 900);
    return `CHAT-${timestamp}${rand.toString().slice(0, 2)}`;
}

function escapeRegex(str) {
    return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Helper: Validate whether a string is a 24-character MongoDB ObjectId.
 */
function isValidObjectId(value) {
    return typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value) && mongoose.Types.ObjectId.isValid(value);
}

/**
 * Helper: Build a lightweight ticket summary without the full messages array
 * for fast queue listings and Socket.IO broadcasts.
 */
function toTicketSummary(ticketDoc) {
    if (!ticketDoc) return null;
    const obj = typeof ticketDoc.toObject === "function" ? ticketDoc.toObject() : { ...ticketDoc };
    const messageCount = typeof obj.messageCount === "number"
        ? obj.messageCount
        : Array.isArray(obj.messages)
            ? obj.messages.length
            : 0;
    delete obj.messages;
    return {
        ...obj,
        messageCount,
    };
}

/**
 * Helper: Find a SupportTicket by ticketId, MongoDB _id, or chatKey.
 */
async function findTicketByIdentifier(identifier) {
    const clean = String(identifier || "").trim();
    if (!clean) return null;

    const conditions = [{ ticketId: clean }, { chatKey: clean }];
    if (isValidObjectId(clean)) {
        conditions.push({ _id: new mongoose.Types.ObjectId(clean) });
    }
    return SupportTicket.findOne({ $or: conditions });
}

/**
 * Helper: Verify whether a non-admin caller owns a SupportTicket document.
 */
function isTicketOwner(ticket, user) {
    if (!ticket || !user) return false;
    const reqUserId = String(user.id || user._id || "").trim();
    const reqEmail = String(user.email || "").toLowerCase().trim();

    const ticketUserId = String(ticket.userId || "").trim();
    const ticketEmail = String(ticket.customerEmail || "").toLowerCase().trim();

    return Boolean(
        (ticketUserId && reqUserId && ticketUserId === reqUserId) ||
        (ticketEmail && reqEmail && ticketEmail === reqEmail)
    );
}

/**
 * Helper: Claim an unowned guest/stub conversation for an authenticated customer,
 * or verify existing ownership. Returns { allowed: boolean, claimed: boolean }.
 */
function checkOrClaimChatOwnership(record, user) {
    if (!record) return { allowed: true, claimed: false };
    if (user?.role === "admin") return { allowed: true, claimed: false };

    const ticketUserId = String(record.userId || "").trim();
    const ticketEmail = String(record.customerEmail || "").toLowerCase().trim();
    const isUnowned = !ticketUserId && (!ticketEmail || ticketEmail === "customer@shopkart.test");

    if (!user) {
        return { allowed: isUnowned, claimed: false };
    }

    if (isUnowned) {
        record.userId = user.id || user._id || null;
        if (user.email) record.customerEmail = String(user.email).toLowerCase().trim();
        if (user.name || user.fullName) record.customerName = user.name || user.fullName;
        return { allowed: true, claimed: true };
    }

    return { allowed: isTicketOwner(record, user), claimed: false };
}

/**
 * Helper: Sort and slice messages with optional ?since, ?before, and ?limit cursors.
 */
function paginateMessages(rawMessages = [], { since, before, limit } = {}) {
    const sorted = Array.isArray(rawMessages)
        ? [...rawMessages].sort(
              (a, b) =>
                  new Date(a.createdAt || a.timestamp || 0).getTime() -
                  new Date(b.createdAt || b.timestamp || 0).getTime()
          )
        : [];

    const totalMessages = sorted.length;

    if (since) {
        const sinceMs = new Date(since).getTime();
        if (!Number.isNaN(sinceMs)) {
            const incremental = sorted.filter(
                (m) => new Date(m.createdAt || m.timestamp || 0).getTime() > sinceMs
            );
            return {
                messages: incremental,
                hasMore: false,
                totalMessages,
            };
        }
    }

    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    let filtered = sorted;

    if (before) {
        const beforeMs = new Date(before).getTime();
        if (!Number.isNaN(beforeMs)) {
            filtered = sorted.filter(
                (m) => new Date(m.createdAt || m.timestamp || 0).getTime() < beforeMs
            );
        }
    }

    const startIdx = Math.max(0, filtered.length - safeLimit);
    return {
        messages: filtered.slice(startIdx),
        hasMore: startIdx > 0,
        totalMessages,
    };
}

/**
 * Helper: Derive customer/order metadata when initializing a chatKey thread.
 */
function parseChatKeyMeta(chatKey, user) {
    let orderId = "";
    if (chatKey.startsWith("shopkartCustomerChats_")) {
        const rem = chatKey.replace("shopkartCustomerChats_", "");
        if (!rem.startsWith("general")) {
            orderId = rem;
        }
    } else if (chatKey.startsWith("shopkartSupportChats_")) {
        const rem = chatKey.replace("shopkartSupportChats_", "");
        const sepIdx = rem.lastIndexOf("_");
        const candidateOrder = sepIdx >= 0 ? rem.slice(sepIdx + 1) : "";
        if (candidateOrder && candidateOrder !== "general") {
            orderId = candidateOrder;
        }
    }

    const customerName = user?.name || user?.fullName || "Customer";
    const customerEmail = user?.email ? String(user.email).toLowerCase().trim() : "customer@shopkart.test";
    const customerPhone = String(user?.phone || user?.mobileNumber || "").trim();

    return { orderId, customerName, customerEmail, customerPhone };
}

/**
 * Helper: Emit notification for new chat/ticket message safely without failing the chat request.
 */
async function createSupportNotification({ isAdmin, record, messageText, senderName, messageId }) {
    try {
        if (isAdmin) {
            if (!record.userId) return;
            const userNotif = await Notification.create({
                recipientId: String(record.userId),
                userId: record.userId,
                recipientRole: "user",
                type: "support",
                title: "Support Team Reply",
                message: `Admin: "${messageText.slice(0, 100)}${messageText.length > 100 ? "..." : ""}"`,
                orderId: record.orderId || "",
                eventKey: `support_msg_${messageId}`,
                read: false,
                isRead: false,
                metadata: {
                    chatKey: record.chatKey,
                    ticketId: record.ticketId,
                    customerName: senderName,
                    messageId,
                },
            });
            emitNotificationCreated(userNotif);
        } else {
            const adminNotif = await Notification.create({
                recipientId: "admin",
                recipientRole: "admin",
                type: "support",
                title: `Support Message: ${senderName}`,
                message: `"${messageText.slice(0, 100)}${messageText.length > 100 ? "..." : ""}"`,
                orderId: record.orderId || "",
                eventKey: `support_msg_${messageId}`,
                read: false,
                isRead: false,
                metadata: {
                    chatKey: record.chatKey,
                    ticketId: record.ticketId,
                    customerName: senderName,
                    customerEmail: record.customerEmail || "",
                    messageId,
                },
            });
            emitNotificationCreated(adminNotif);
        }
    } catch (notifErr) {
        if (notifErr?.code !== 11000) {
            console.error("Support notification error:", notifErr.message);
        }
    }
}

/* ================================================================
   POST /api/support/tickets
   Create a new support ticket (Authenticated Customer)
================================================================ */
exports.createTicket = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id && !req.user.email)) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to create a support ticket. Please log in.",
            });
        }

        const { subject, category, description, orderId, priority } = req.body || {};

        if (!subject || !subject.trim()) {
            return res.status(400).json({
                success: false,
                message: "Ticket subject is required.",
            });
        }

        if (!description || !description.trim()) {
            return res.status(400).json({
                success: false,
                message: "Ticket description is required.",
            });
        }

        const userId = req.user.id || req.user._id || "";
        const customerName = req.user.name || req.user.fullName || "Customer";
        const customerEmail = String(req.user.email || "").toLowerCase().trim();
        const customerPhone = String(req.user.phone || req.user.mobileNumber || "").trim();

        const ticketId = generateTicketId();
        const cleanOrderId = orderId ? String(orderId).trim() : "";
        const chatKey = `shopkartSupportChats_${ticketId}_${cleanOrderId || "general"}`;

        const now = new Date();
        const initialMessage = {
            id: `msg-${Date.now()}-init`,
            sender: "customer",
            senderId: String(userId),
            senderName: customerName,
            senderRole: "customer",
            message: description.trim(),
            createdAt: now,
            readByCustomer: true,
            readByAdmin: false,
        };

        const newTicket = new SupportTicket({
            ticketId,
            userId,
            customerName,
            customerEmail,
            customerPhone,
            subject: subject.trim(),
            category: category || "General Inquiry",
            description: description.trim(),
            orderId: cleanOrderId,
            status: "Waiting for Admin",
            priority: priority || "Medium",
            chatKey,
            messages: [initialMessage],
            messageCount: 1,
            lastMessage: description.trim(),
            lastMessageAt: now,
            unreadCountCustomer: 0,
            unreadCountAdmin: 1,
        });

        const savedTicket = await newTicket.save();
        const ticketSummary = toTicketSummary(savedTicket);

        // Emit notification to Admin inbox
        try {
            const ticketNotif = await Notification.create({
                recipientId: "admin",
                recipientRole: "admin",
                type: "support",
                title: `New Support Ticket #${ticketId}`,
                message: `${customerName}: "${subject.trim()}". Category: ${category || "General Inquiry"}.`,
                orderId: cleanOrderId,
                eventKey: `support_ticket_${ticketId}`,
                read: false,
                isRead: false,
                metadata: {
                    ticketId,
                    chatKey,
                    customerName,
                    customerEmail,
                    messageId: initialMessage.id,
                },
            });
            emitNotificationCreated(ticketNotif);
        } catch (notifErr) {
            if (notifErr?.code !== 11000) {
                console.error("Failed to emit admin support notification:", notifErr.message);
            }
        }

        emitSupportTicketCreated({ ticketSummary });

        return res.status(201).json({
            success: true,
            message: "Support ticket created successfully.",
            ticket: savedTicket,
        });
    } catch (error) {
        console.error("Create ticket error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Server error while creating support ticket.",
        });
    }
};

/* ================================================================
   GET /api/support/tickets
   Retrieve tickets (Customer sees own; Admin sees all)
   Optimized with field projection (-messages by default) and pagination.
================================================================ */
exports.getTickets = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to view support tickets.",
            });
        }

        const query = {};

        // Customer isolation: Non-admin users see strictly their own tickets
        if (req.user.role !== "admin") {
            const userId = String(req.user.id || req.user._id || "").trim();
            const email = String(req.user.email || "").toLowerCase().trim();

            const userFilter = [];
            if (userId) {
                userFilter.push({ userId });
                if (isValidObjectId(userId)) {
                    userFilter.push({ userId: new mongoose.Types.ObjectId(userId) });
                }
            }
            if (email) {
                userFilter.push({ customerEmail: email });
            }

            if (userFilter.length > 0) {
                query.$or = userFilter;
            } else {
                return res.json({ success: true, count: 0, total: 0, tickets: [] });
            }
        }

        // Status filter
        if (req.query.status && req.query.status !== "all" && req.query.status !== "All") {
            query.status = req.query.status;
        }

        // Search query
        if (req.query.search) {
            const regex = new RegExp(escapeRegex(String(req.query.search).trim()), "i");
            const searchOr = [
                { ticketId: regex },
                { subject: regex },
                { customerName: regex },
                { customerEmail: regex },
                { orderId: regex },
                { lastMessage: regex },
            ];
            if (query.$or) {
                query.$and = [{ $or: query.$or }, { $or: searchOr }];
                delete query.$or;
            } else {
                query.$or = searchOr;
            }
        }

        const includeMessages = String(req.query.includeMessages || "").toLowerCase() === "true";
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 100));
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const skip = (page - 1) * limit;

        const projection = includeMessages ? {} : { messages: 0 };

        const [tickets, total] = await Promise.all([
            SupportTicket.find(query, projection)
                .sort({ lastMessageAt: -1, updatedAt: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            SupportTicket.countDocuments(query),
        ]);

        return res.status(200).json({
            success: true,
            count: tickets.length,
            total,
            page,
            hasMore: skip + tickets.length < total,
            tickets,
        });
    } catch (error) {
        console.error("Get tickets error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Server error retrieving support tickets.",
        });
    }
};

/* ================================================================
   GET /api/support/tickets/:ticketId
   Retrieve a single ticket by ticketId with ownership check
================================================================ */
exports.getTicketById = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required.",
            });
        }

        const ticket = await findTicketByIdentifier(req.params.ticketId);
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: "Support ticket not found.",
            });
        }

        if (req.user.role !== "admin" && !isTicketOwner(ticket, req.user)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only view your own support tickets.",
            });
        }

        const paged = paginateMessages(ticket.messages, req.query);

        return res.status(200).json({
            success: true,
            ticket: {
                ...ticket.toObject(),
                messages: paged.messages,
                hasMore: paged.hasMore,
                totalMessages: paged.totalMessages,
            },
        });
    } catch (error) {
        console.error("Get ticket by ID error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Server error retrieving ticket details.",
        });
    }
};

/* ================================================================
   POST /api/support/tickets/:ticketId/messages
   Send message to a support ticket conversation
================================================================ */
exports.addTicketMessage = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to send a message.",
            });
        }

        const { message, id: clientMsgId } = req.body || {};
        if (!message || !message.trim()) {
            return res.status(400).json({
                success: false,
                message: "Message content cannot be empty.",
            });
        }

        const result = await withChatLock(`ticket:${req.params.ticketId}`, async () => {
            const ticket = await findTicketByIdentifier(req.params.ticketId);
            if (!ticket) {
                return { status: 404, body: { success: false, message: "Support ticket not found." } };
            }

            const isAdmin = req.user.role === "admin";
            if (!isAdmin && !isTicketOwner(ticket, req.user)) {
                return {
                    status: 403,
                    body: { success: false, message: "Access denied. You cannot reply to another customer's ticket." },
                };
            }

            const sender = isAdmin ? "support" : "customer";
            const senderRole = isAdmin ? "admin" : "customer";
            const reqUserId = String(req.user.id || req.user._id || "");
            const senderName = isAdmin
                ? (req.user.name || "ShopKart Support Executive")
                : (req.user.name || req.user.fullName || ticket.customerName || "Customer");

            const targetId = String(clientMsgId || "").trim() || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

            const existingDuplicate = (ticket.messages || []).find(
                (m) =>
                    (clientMsgId && m.id === clientMsgId) ||
                    (m.sender === sender &&
                        String(m.message || "").trim() === message.trim() &&
                        Math.abs(new Date(m.createdAt || 0).getTime() - Date.now()) < 8000)
            );
            if (existingDuplicate) {
                return {
                    status: 200,
                    body: {
                        success: true,
                        message: "Message already recorded.",
                        chatMessage: existingDuplicate,
                        ticket: toTicketSummary(ticket),
                        duplicateIgnored: true,
                    },
                };
            }

            const now = new Date();
            const newMsg = {
                id: targetId,
                sender,
                senderId: reqUserId,
                senderName,
                senderRole,
                message: message.trim(),
                createdAt: now,
                readByCustomer: !isAdmin,
                readByAdmin: isAdmin,
            };

            ticket.messages.push(newMsg);
            ticket.messageCount = ticket.messages.length;
            ticket.lastMessage = message.trim();
            ticket.lastMessageAt = now;

            if (isAdmin) {
                ticket.unreadCountCustomer = (ticket.unreadCountCustomer || 0) + 1;
                if (ticket.status === "Open" || ticket.status === "Waiting for Admin") {
                    ticket.status = "In Progress";
                }
            } else {
                ticket.unreadCountAdmin = (ticket.unreadCountAdmin || 0) + 1;
                ticket.status = "Waiting for Admin";
            }

            const saved = await ticket.save();
            const ticketSummary = toTicketSummary(saved);

            await createSupportNotification({
                isAdmin,
                record: saved,
                messageText: message.trim(),
                senderName,
                messageId: newMsg.id,
            });

            emitSupportMessage({
                chatKey: saved.chatKey,
                ticketId: saved.ticketId,
                userId: saved.userId,
                chatMessage: newMsg,
                ticketSummary,
            });

            return {
                status: 200,
                body: {
                    success: true,
                    message: "Message sent successfully.",
                    chatMessage: newMsg,
                    ticket: saved,
                },
            };
        });

        return res.status(result.status).json(result.body);
    } catch (error) {
        console.error("Add ticket message error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Server error sending message.",
        });
    }
};

/* ================================================================
   PATCH /api/support/tickets/:ticketId/status
   Update ticket status (Admin or Customer closing own ticket)
================================================================ */
exports.updateTicketStatus = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required.",
            });
        }

        const { status } = req.body || {};
        const validStatuses = ["Open", "In Progress", "Waiting for Admin", "Resolved", "Closed"];
        if (!status || !validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status. Must be one of: ${validStatuses.join(", ")}`,
            });
        }

        const ticket = await findTicketByIdentifier(req.params.ticketId);
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: "Support ticket not found.",
            });
        }

        const isAdmin = req.user.role === "admin";
        if (!isAdmin) {
            if (status !== "Closed" && status !== "Resolved") {
                return res.status(403).json({
                    success: false,
                    message: "Customers may only close or resolve their own tickets.",
                });
            }

            if (!isTicketOwner(ticket, req.user)) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied.",
                });
            }
        }

        ticket.status = status;
        const saved = await ticket.save();
        const ticketSummary = toTicketSummary(saved);

        emitSupportTicketUpdated({
            chatKey: saved.chatKey,
            ticketSummary,
        });

        return res.status(200).json({
            success: true,
            message: `Ticket status updated to ${status}.`,
            ticket: ticketSummary,
        });
    } catch (error) {
        console.error("Update status error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Server error updating ticket status.",
        });
    }
};

/* ================================================================
   PATCH /api/support/tickets/:ticketId/read
   Mark messages read by caller (supports ticketId, _id, or chatKey)
================================================================ */
exports.markTicketRead = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required." });
        }

        const ticket = await findTicketByIdentifier(req.params.ticketId);
        if (!ticket) {
            return res.status(404).json({ success: false, message: "Support ticket not found." });
        }

        const isAdmin = req.user.role === "admin";
        if (!isAdmin && !isTicketOwner(ticket, req.user)) {
            return res.status(403).json({ success: false, message: "Access denied." });
        }

        if (isAdmin) {
            ticket.unreadCountAdmin = 0;
            ticket.messages.forEach((m) => {
                m.readByAdmin = true;
            });
        } else {
            ticket.unreadCountCustomer = 0;
            ticket.messages.forEach((m) => {
                m.readByCustomer = true;
            });
        }

        await ticket.save();

        emitSupportMessagesRead({
            chatKey: ticket.chatKey,
            ticketId: ticket.ticketId,
            userId: ticket.userId,
            readerRole: isAdmin ? "admin" : "customer",
            unreadCountAdmin: ticket.unreadCountAdmin,
            unreadCountCustomer: ticket.unreadCountCustomer,
        });

        return res.status(200).json({
            success: true,
            message: "Messages marked as read.",
            unreadCountAdmin: ticket.unreadCountAdmin,
            unreadCountCustomer: ticket.unreadCountCustomer,
        });
    } catch (error) {
        console.error("Mark read error:", error.message);
        return res.status(500).json({ success: false, message: "Server error marking read." });
    }
};

/* ================================================================
   PATCH /api/support/chat/:chatKey/read
   Mark messages read by chatKey
================================================================ */
exports.markChatReadByKey = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required." });
        }

        const chatKey = String(req.params.chatKey || "").trim();
        const ticket = await SupportTicket.findOne({ chatKey });
        if (!ticket) {
            return res.status(200).json({ success: true, message: "No conversation to mark read." });
        }

        const isAdmin = req.user.role === "admin";
        if (!isAdmin && !isTicketOwner(ticket, req.user)) {
            return res.status(403).json({ success: false, message: "Access denied." });
        }

        if (isAdmin) {
            ticket.unreadCountAdmin = 0;
            ticket.messages.forEach((m) => {
                m.readByAdmin = true;
            });
        } else {
            ticket.unreadCountCustomer = 0;
            ticket.messages.forEach((m) => {
                m.readByCustomer = true;
            });
        }

        await ticket.save();

        emitSupportMessagesRead({
            chatKey: ticket.chatKey,
            ticketId: ticket.ticketId,
            userId: ticket.userId,
            readerRole: isAdmin ? "admin" : "customer",
            unreadCountAdmin: ticket.unreadCountAdmin,
            unreadCountCustomer: ticket.unreadCountCustomer,
        });

        return res.status(200).json({
            success: true,
            unreadCountAdmin: ticket.unreadCountAdmin,
            unreadCountCustomer: ticket.unreadCountCustomer,
        });
    } catch (error) {
        console.error("Mark chatKey read error:", error.message);
        return res.status(500).json({ success: false, message: "Server error marking read." });
    }
};

/* ================================================================
   GET /api/support/chat/:chatKey
   Get or initialize conversation by chatKey with authorization & pagination
   Supports ?limit=50, ?before=<ISO>, ?since=<ISO>
================================================================ */
exports.getOrCreateChat = async (req, res) => {
    try {
        const chatKey = String(req.params.chatKey || "").trim();
        if (!chatKey) {
            return res.status(400).json({ success: false, message: "chatKey is required." });
        }

        let record = await SupportTicket.findOne({ chatKey });

        if (record) {
            const { allowed, claimed } = checkOrClaimChatOwnership(record, req.user);
            if (!allowed) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. You can only view your own conversations.",
                });
            }
            if (claimed) {
                await record.save();
            }
        } else {
            // Do not create ghost empty CHAT-... documents when Admin inspects a non-existent key
            if (req.user?.role === "admin") {
                return res.status(200).json({
                    success: true,
                    chatKey,
                    ticketId: "",
                    status: "Open",
                    messages: [],
                    hasMore: false,
                    totalMessages: 0,
                    ticket: null,
                });
            }

            // Require auth when accessing ticket or authenticated customer chat threads
            if (!req.user && chatKey !== "shopkartCustomerChats_general_guest") {
                return res.status(401).json({
                    success: false,
                    message: "Authentication is required to access this support thread.",
                });
            }

            const { orderId, customerName, customerEmail, customerPhone } = parseChatKeyMeta(chatKey, req.user);
            const ticketId = generateChatTicketId();

            record = new SupportTicket({
                ticketId,
                userId: req.user?.id || req.user?._id || null,
                customerName,
                customerEmail,
                customerPhone,
                subject: orderId ? `Live Chat for Order #${orderId}` : "Customer Live Support Chat",
                category: orderId ? "Order & Delivery" : "General Inquiry",
                description: "Live customer service conversation thread.",
                orderId,
                status: "Open",
                chatKey,
                messages: [],
                messageCount: 0,
                unreadCountCustomer: 0,
                unreadCountAdmin: 0,
            });

            await record.save();
        }

        const paged = paginateMessages(record.messages, req.query);

        return res.status(200).json({
            success: true,
            chatKey,
            ticketId: record.ticketId,
            status: record.status,
            messages: paged.messages,
            hasMore: paged.hasMore,
            totalMessages: paged.totalMessages,
            unreadCountCustomer: record.unreadCountCustomer || 0,
            unreadCountAdmin: record.unreadCountAdmin || 0,
            ticket: toTicketSummary(record),
        });
    } catch (error) {
        console.error("Get or create chat error:", error.message);
        return res.status(500).json({ success: false, message: "Server error retrieving chat." });
    }
};

/* ================================================================
   POST /api/support/chat/:chatKey/messages
   Post message by chatKey (Persisted to MongoDB with strict role & duplicate checks)
================================================================ */
exports.addChatMessageByKey = async (req, res) => {
    try {
        const chatKey = String(req.params.chatKey || "").trim();
        const {
            message,
            senderName: clientSenderName,
            sender: clientSender,
            id: clientMsgId,
            connectAdmin,
        } = req.body || {};

        if (!chatKey) {
            return res.status(400).json({ success: false, message: "chatKey is required." });
        }

        if (!message || !message.trim()) {
            return res.status(400).json({ success: false, message: "Message content cannot be empty." });
        }

        const requestedSender = String(clientSender || "customer").toLowerCase().trim();
        const isClaimingAdmin = requestedSender === "support" || requestedSender === "admin";
        const isAdmin = Boolean(req.user && req.user.role === "admin");

        // Strictly prevent admin-impersonation OR accidental misattribution when admin token is missing/expired
        if (isClaimingAdmin && !isAdmin) {
            return res.status(403).json({
                success: false,
                message: "Admin authentication is required to send support executive replies. Please sign in to the Admin Portal again.",
            });
        }

        // Prevent unauthenticated writes to authenticated customer or ticket threads
        if (!req.user && chatKey !== "shopkartCustomerChats_general_guest") {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to send messages in this conversation.",
            });
        }

        const result = await withChatLock(`chat:${chatKey}`, async () => {
            let record = await SupportTicket.findOne({ chatKey });
            const wasNewRecord = !record;

            const sender = isAdmin
                ? (requestedSender === "system" ? "system" : "support")
                : requestedSender === "ai" || requestedSender === "system"
                    ? requestedSender
                    : "customer";
            const senderRole = sender === "ai" || sender === "system"
                ? "system"
                : isAdmin
                    ? "admin"
                    : "customer";
            const senderName = sender === "ai"
                ? "ShopKart Assistant"
                : sender === "system"
                    ? "ShopKart System"
                    : isAdmin
                        ? (req.user.name || "ShopKart Support Executive")
                        : (req.user?.name || req.user?.fullName || clientSenderName || "Customer");

            if (record) {
                const { allowed } = checkOrClaimChatOwnership(record, req.user);
                if (!allowed) {
                    return {
                        status: 403,
                        body: {
                            success: false,
                            message: "Access denied. You cannot send messages to another user's conversation.",
                        },
                    };
                }
            }

            const targetId = String(clientMsgId || "").trim() || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

            // Idempotent duplicate check (same client ID or identical message within 8s)
            if (record && Array.isArray(record.messages)) {
                const existingDuplicate = record.messages.find(
                    (m) =>
                        (clientMsgId && m.id === clientMsgId) ||
                        (m.sender === sender &&
                            String(m.message || "").trim() === message.trim() &&
                            Math.abs(new Date(m.createdAt || 0).getTime() - Date.now()) < 8000)
                );

                if (existingDuplicate) {
                    return {
                        status: 200,
                        body: {
                            success: true,
                            chatMessage: existingDuplicate,
                            ticket: toTicketSummary(record),
                            duplicateIgnored: true,
                        },
                    };
                }
            }

            const now = new Date();
            const newMsg = {
                id: targetId,
                sender,
                senderId: String(req.user?.id || req.user?._id || ""),
                senderName,
                senderRole,
                message: message.trim(),
                createdAt: now,
                readByCustomer: !isAdmin,
                readByAdmin: isAdmin || sender === "ai" || sender === "system",
                ...(connectAdmin ? { connectAdmin: true } : {}),
            };

            const isCustomerTurn = sender === "customer";
            const isAdminReply = isAdmin && sender === "support";
            const isEscalationTurn = isCustomerTurn || (sender === "system" && Boolean(connectAdmin) && !isAdmin);

            if (!record) {
                const meta = parseChatKeyMeta(chatKey, req.user);
                const ticketId = generateChatTicketId();
                record = new SupportTicket({
                    ticketId,
                    userId: isAdmin ? null : (req.user?.id || req.user?._id || null),
                    customerName: isAdmin ? (meta.customerName || "Customer") : (meta.customerName || senderName),
                    customerEmail: meta.customerEmail,
                    customerPhone: meta.customerPhone,
                    subject: meta.orderId ? `Order #${meta.orderId} Chat` : "Customer Live Chat",
                    category: meta.orderId ? "Order & Delivery" : "General Inquiry",
                    description: message.trim(),
                    orderId: meta.orderId,
                    status: isAdminReply ? "In Progress" : isEscalationTurn ? "Waiting for Admin" : "Open",
                    chatKey,
                    messages: [newMsg],
                    messageCount: 1,
                    lastMessage: message.trim(),
                    lastMessageAt: now,
                    unreadCountCustomer: isAdminReply ? 1 : 0,
                    unreadCountAdmin: isEscalationTurn ? 1 : 0,
                });
            } else {
                record.messages.push(newMsg);
                record.messageCount = record.messages.length;
                record.lastMessage = message.trim();
                record.lastMessageAt = now;

                if (isAdminReply) {
                    record.unreadCountCustomer = (record.unreadCountCustomer || 0) + 1;
                    if (record.status === "Open" || record.status === "Waiting for Admin") {
                        record.status = "In Progress";
                    }
                } else if (isEscalationTurn) {
                    record.unreadCountAdmin = (record.unreadCountAdmin || 0) + 1;
                    record.status = "Waiting for Admin";
                }
            }

            await record.save();
            const ticketSummary = toTicketSummary(record);

            if (isAdminReply || isEscalationTurn) {
                await createSupportNotification({
                    isAdmin: isAdminReply,
                    record,
                    messageText: message.trim(),
                    senderName,
                    messageId: targetId,
                });
            }

            if (wasNewRecord) {
                emitSupportTicketCreated({ ticketSummary });
            }
            emitSupportMessage({
                chatKey,
                ticketId: record.ticketId,
                userId: record.userId,
                chatMessage: newMsg,
                ticketSummary,
            });

            return {
                status: 200,
                body: {
                    success: true,
                    chatMessage: newMsg,
                    ticket: ticketSummary,
                },
            };
        });

        return res.status(result.status).json(result.body);
    } catch (error) {
        console.error("Add chat message by key error:", error.message);
        return res.status(500).json({ success: false, message: "Server error saving chat message." });
    }
};

/* ================================================================
   POST /api/support/chat/:chatKey/ai
   Generate and persist a ShopKart AI Assistant reply with MongoDB order context
================================================================ */
exports.generateAiAssistantReply = async (req, res) => {
    try {
        const chatKey = String(req.params.chatKey || "").trim();
        const { message, orderId = "", requestMsgId = "" } = req.body || {};

        if (!chatKey || !message || !String(message).trim()) {
            return res.status(400).json({
                success: false,
                message: "chatKey and message are required for AI assistance.",
            });
        }

        if (!req.user && chatKey !== "shopkartCustomerChats_general_guest") {
            return res.status(401).json({
                success: false,
                message: "Authentication is required.",
            });
        }

        const result = await withChatLock(`chat:${chatKey}`, async () => {
            let record = await SupportTicket.findOne({ chatKey });
            if (record) {
                const { allowed } = checkOrClaimChatOwnership(record, req.user);
                if (!allowed) {
                    return {
                        status: 403,
                        body: { success: false, message: "Access denied." },
                    };
                }
            }

            // Prevent duplicate AI replies for the same customer message ID
            const deterministicAiId = requestMsgId
                ? `ai-for-${String(requestMsgId).trim()}`
                : `ai-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

            if (record && Array.isArray(record.messages)) {
                const existingAi = record.messages.find((m) => m.id === deterministicAiId);
                if (existingAi) {
                    return {
                        status: 200,
                        body: {
                            success: true,
                            chatMessage: existingAi,
                            connectAdmin: Boolean(existingAi.connectAdmin),
                            ticket: toTicketSummary(record),
                            duplicateIgnored: true,
                        },
                    };
                }
            }

            const aiResult = await generateShopKartAiReply({
                messageText: message,
                orderId: orderId || record?.orderId || "",
                user: req.user,
            });

            const now = new Date();
            const aiMsg = {
                id: deterministicAiId,
                sender: "ai",
                senderId: "shopkart-ai",
                senderName: "ShopKart Assistant",
                senderRole: "system",
                message: aiResult.message,
                createdAt: now,
                readByCustomer: true,
                readByAdmin: true,
                ...(aiResult.connectAdmin ? { connectAdmin: true } : {}),
            };

            if (!record) {
                const meta = parseChatKeyMeta(chatKey, req.user);
                const ticketId = generateChatTicketId();
                record = new SupportTicket({
                    ticketId,
                    userId: req.user?.id || req.user?._id || null,
                    customerName: meta.customerName,
                    customerEmail: meta.customerEmail,
                    customerPhone: meta.customerPhone,
                    subject: meta.orderId ? `Order #${meta.orderId} Chat` : "Customer Live Chat",
                    category: meta.orderId ? "Order & Delivery" : "General Inquiry",
                    description: String(message).trim(),
                    orderId: meta.orderId || orderId,
                    status: "Open",
                    chatKey,
                    messages: [aiMsg],
                    messageCount: 1,
                    lastMessage: aiMsg.message,
                    lastMessageAt: now,
                    unreadCountCustomer: 0,
                    unreadCountAdmin: 0,
                });
            } else {
                record.messages.push(aiMsg);
                record.messageCount = record.messages.length;
                record.lastMessage = aiMsg.message;
                record.lastMessageAt = now;
            }

            await record.save();
            const ticketSummary = toTicketSummary(record);

            emitSupportMessage({
                chatKey,
                ticketId: record.ticketId,
                userId: record.userId,
                chatMessage: aiMsg,
                ticketSummary,
            });

            return {
                status: 200,
                body: {
                    success: true,
                    chatMessage: aiMsg,
                    connectAdmin: Boolean(aiResult.connectAdmin),
                    ticket: ticketSummary,
                },
            };
        });

        return res.status(result.status).json(result.body);
    } catch (error) {
        console.error("AI assistant reply error:", error.message);
        return res.status(500).json({
            success: false,
            message: "AI assistant is temporarily unavailable. You can connect with a live Admin anytime.",
        });
    }
};
