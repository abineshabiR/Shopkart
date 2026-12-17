const mongoose = require("mongoose");
const SupportTicket = require("../models/SupportTicket");
const Notification = require("../models/Notification");
const Order = require("../models/Order");

/**
 * Helper: Generate unique human-readable Ticket ID (e.g. TICK-104829)
 */
function generateTicketId() {
    const timestamp = Date.now().toString().slice(-6);
    const rand = Math.floor(100 + Math.random() * 900);
    return `TICK-${timestamp}${rand.toString().slice(0, 2)}`;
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
        const chatKey = `shopkartSupportChats_${ticketId}_${orderId ? String(orderId).trim() : "general"}`;

        const initialMessage = {
            id: `msg-${Date.now()}-init`,
            sender: "customer",
            senderId: String(userId),
            senderName: customerName,
            senderRole: "customer",
            message: description.trim(),
            createdAt: new Date(),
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
            orderId: orderId ? String(orderId).trim() : "",
            status: "Open",
            priority: priority || "Medium",
            chatKey,
            messages: [initialMessage],
            lastMessage: description.trim(),
            lastMessageAt: new Date(),
            unreadCountCustomer: 0,
            unreadCountAdmin: 1,
        });

        const savedTicket = await newTicket.save();

        // Emit notification to Admin inbox
        try {
            await Notification.create({
                recipientId: "admin",
                recipientRole: "admin",
                type: "support",
                title: `New Support Ticket #${ticketId}`,
                message: `${customerName}: "${subject.trim()}". Category: ${category || "General Inquiry"}.`,
                orderId: orderId ? String(orderId).trim() : "",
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
        } catch (notifErr) {
            if (notifErr?.code !== 11000) {
                console.error("Failed to emit admin support notification:", notifErr.message);
            }
        }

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
            const userId = String(req.user.id || req.user._id || "");
            const email = String(req.user.email || "").toLowerCase().trim();

            const userFilter = [
                ...(userId ? [{ userId }, { userId: new mongoose.Types.ObjectId(userId) }] : []),
                ...(email ? [{ customerEmail: email }] : []),
            ];

            if (userFilter.length > 0) {
                query.$or = userFilter;
            } else {
                return res.json({ success: true, count: 0, tickets: [] });
            }
        }

        // Status filter
        if (req.query.status && req.query.status !== "all" && req.query.status !== "All") {
            query.status = req.query.status;
        }

        // Search query
        if (req.query.search) {
            const regex = new RegExp(String(req.query.search).trim(), "i");
            const searchOr = [
                { ticketId: regex },
                { subject: regex },
                { customerName: regex },
                { customerEmail: regex },
                { orderId: regex },
            ];
            if (query.$or) {
                query.$and = [{ $or: query.$or }, { $or: searchOr }];
                delete query.$or;
            } else {
                query.$or = searchOr;
            }
        }

        const tickets = await SupportTicket.find(query).sort({ updatedAt: -1 }).lean();

        return res.status(200).json({
            success: true,
            count: tickets.length,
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

        const { ticketId } = req.params;
        const isMongoId = mongoose.Types.ObjectId.isValid(ticketId) && /^[0-9a-fA-F]{24}$/.test(ticketId);

        const ticket = await SupportTicket.findOne({
            $or: [
                { ticketId: String(ticketId).trim() },
                ...(isMongoId ? [{ _id: new mongoose.Types.ObjectId(ticketId) }] : []),
            ],
        });

        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: "Support ticket not found.",
            });
        }

        // Ownership verification (unless admin)
        if (req.user.role !== "admin") {
            const reqUserId = String(req.user.id || req.user._id || "");
            const reqEmail = String(req.user.email || "").toLowerCase().trim();

            const ticketUserId = String(ticket.userId || "");
            const ticketEmail = String(ticket.customerEmail || "").toLowerCase().trim();

            const isOwner = (ticketUserId && reqUserId && ticketUserId === reqUserId) ||
                            (ticketEmail && reqEmail && ticketEmail === reqEmail);

            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. You can only view your own support tickets.",
                });
            }
        }

        return res.status(200).json({
            success: true,
            ticket,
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

        const { ticketId } = req.params;
        const { message } = req.body || {};

        if (!message || !message.trim()) {
            return res.status(400).json({
                success: false,
                message: "Message content cannot be empty.",
            });
        }

        const isMongoId = mongoose.Types.ObjectId.isValid(ticketId) && /^[0-9a-fA-F]{24}$/.test(ticketId);
        const ticket = await SupportTicket.findOne({
            $or: [
                { ticketId: String(ticketId).trim() },
                ...(isMongoId ? [{ _id: new mongoose.Types.ObjectId(ticketId) }] : []),
            ],
        });

        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: "Support ticket not found.",
            });
        }

        const isAdmin = req.user.role === "admin";
        const reqUserId = String(req.user.id || req.user._id || "");
        const reqEmail = String(req.user.email || "").toLowerCase().trim();

        // Customer ownership check
        if (!isAdmin) {
            const ticketUserId = String(ticket.userId || "");
            const ticketEmail = String(ticket.customerEmail || "").toLowerCase().trim();
            const isOwner = (ticketUserId && reqUserId && ticketUserId === reqUserId) ||
                            (ticketEmail && reqEmail && ticketEmail === reqEmail);

            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. You cannot reply to another customer's ticket.",
                });
            }
        }

        const sender = isAdmin ? "support" : "customer";
        const senderRole = isAdmin ? "admin" : "customer";
        const senderName = isAdmin
            ? (req.user.name || "ShopKart Support Executive")
            : (req.user.name || ticket.customerName || "Customer");

        const newMsg = {
            id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            sender,
            senderId: reqUserId,
            senderName,
            senderRole,
            message: message.trim(),
            createdAt: new Date(),
            readByCustomer: !isAdmin,
            readByAdmin: isAdmin,
        };

        ticket.messages.push(newMsg);
        ticket.lastMessage = message.trim();
        ticket.lastMessageAt = new Date();

        if (isAdmin) {
            ticket.unreadCountCustomer = (ticket.unreadCountCustomer || 0) + 1;
            if (ticket.status === "Open" || ticket.status === "Waiting for Admin") {
                ticket.status = "In Progress";
            }

            // Emit notification to Customer inbox
            try {
                if (ticket.userId) {
                    await Notification.create({
                        recipientId: ticket.userId.toString(),
                        userId: ticket.userId,
                        recipientRole: "user",
                        type: "support",
                        title: `Support Reply: Ticket #${ticket.ticketId}`,
                        message: `ShopKart Support: "${message.trim().slice(0, 100)}${message.length > 100 ? "..." : ""}"`,
                        orderId: ticket.orderId || "",
                        read: false,
                        isRead: false,
                        metadata: {
                            ticketId: ticket.ticketId,
                            chatKey: ticket.chatKey,
                        },
                    });
                }
            } catch (notifErr) {
                console.error("Failed to notify customer:", notifErr.message);
            }
        } else {
            ticket.unreadCountAdmin = (ticket.unreadCountAdmin || 0) + 1;
            ticket.status = "Waiting for Admin";

            // Emit notification to Admin inbox
            try {
                await Notification.create({
                    recipientId: "admin",
                    recipientRole: "admin",
                    type: "support",
                    title: `Customer Message: #${ticket.ticketId}`,
                    message: `${senderName}: "${message.trim().slice(0, 100)}${message.length > 100 ? "..." : ""}"`,
                    orderId: ticket.orderId || "",
                    eventKey: `support_msg_${newMsg.id}`,
                    read: false,
                    isRead: false,
                    metadata: {
                        ticketId: ticket.ticketId,
                        chatKey: ticket.chatKey,
                        customerName: senderName,
                        customerEmail: ticket.customerEmail,
                        messageId: newMsg.id,
                    },
                });
            } catch (notifErr) {
                if (notifErr?.code !== 11000) {
                    console.error("Failed to notify admin:", notifErr.message);
                }
            }
        }

        const saved = await ticket.save();

        return res.status(200).json({
            success: true,
            message: "Message sent successfully.",
            chatMessage: newMsg,
            ticket: saved,
        });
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

        const { ticketId } = req.params;
        const { status } = req.body || {};

        const validStatuses = ["Open", "In Progress", "Waiting for Admin", "Resolved", "Closed"];
        if (!status || !validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Invalid status. Must be one of: ${validStatuses.join(", ")}`,
            });
        }

        const ticket = await SupportTicket.findOne({ ticketId: String(ticketId).trim() });
        if (!ticket) {
            return res.status(404).json({
                success: false,
                message: "Support ticket not found.",
            });
        }

        const isAdmin = req.user.role === "admin";
        if (!isAdmin) {
            // Customer can only mark their own ticket as Closed or Resolved
            if (status !== "Closed" && status !== "Resolved") {
                return res.status(403).json({
                    success: false,
                    message: "Customers may only close or resolve their own tickets.",
                });
            }

            const reqUserId = String(req.user.id || req.user._id || "");
            const reqEmail = String(req.user.email || "").toLowerCase().trim();
            const ticketUserId = String(ticket.userId || "");
            const ticketEmail = String(ticket.customerEmail || "").toLowerCase().trim();

            const isOwner = (ticketUserId && reqUserId && ticketUserId === reqUserId) ||
                            (ticketEmail && reqEmail && ticketEmail === reqEmail);

            if (!isOwner) {
                return res.status(403).json({
                    success: false,
                    message: "Access denied.",
                });
            }
        }

        ticket.status = status;
        const saved = await ticket.save();

        return res.status(200).json({
            success: true,
            message: `Ticket status updated to ${status}.`,
            ticket: saved,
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
   Mark messages read by caller
================================================================ */
exports.markTicketRead = async (req, res) => {
    try {
        if (!req.user) {
            return res.status(401).json({ success: false, message: "Authentication required." });
        }

        const { ticketId } = req.params;
        const ticket = await SupportTicket.findOne({ ticketId: String(ticketId).trim() });

        if (!ticket) {
            return res.status(404).json({ success: false, message: "Support ticket not found." });
        }

        const isAdmin = req.user.role === "admin";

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

        return res.status(200).json({
            success: true,
            message: "Messages marked as read.",
        });
    } catch (error) {
        console.error("Mark read error:", error.message);
        return res.status(500).json({ success: false, message: "Server error marking read." });
    }
};

/* ================================================================
   GET /api/support/chat/:chatKey
   Get or initialize conversation by standard chatKey with authorization
================================================================ */
exports.getOrCreateChat = async (req, res) => {
    try {
        const chatKey = String(req.params.chatKey || "").trim();
        if (!chatKey) {
            return res.status(400).json({ success: false, message: "chatKey is required." });
        }

        let record = await SupportTicket.findOne({ chatKey });

        // Authorization check for existing conversation
        if (record && req.user) {
            const isAdmin = req.user.role === "admin";
            if (!isAdmin) {
                const reqUserId = String(req.user.id || req.user._id || "");
                const reqEmail = String(req.user.email || "").toLowerCase().trim();

                const ticketUserId = String(record.userId || "");
                const ticketEmail = String(record.customerEmail || "").toLowerCase().trim();

                const isUnowned = !ticketUserId && (!ticketEmail || ticketEmail === "customer@shopkart.test");

                if (isUnowned) {
                    record.userId = req.user.id || req.user._id;
                    record.customerEmail = req.user.email;
                    if (req.user.name) record.customerName = req.user.name;
                    await record.save();
                } else {
                    const isOwner =
                        (ticketUserId && reqUserId && ticketUserId === reqUserId) ||
                        (ticketEmail && reqEmail && ticketEmail === reqEmail);

                    if (!isOwner) {
                        return res.status(403).json({
                            success: false,
                            message: "Access denied. You can only view your own conversations.",
                        });
                    }
                }
            }
        }

        if (!record) {
            // Determine orderId or guest reference from key
            let orderId = "";
            let email = "";
            if (chatKey.startsWith("shopkartCustomerChats_")) {
                const rem = chatKey.replace("shopkartCustomerChats_", "");
                if (rem.startsWith("general_")) {
                    email = rem.replace("general_", "").replace(/_/g, ".");
                } else {
                    orderId = rem;
                }
            }

            // Authorization check when initializing a user-specific chat key
            if (req.user && req.user.role !== "admin" && email) {
                const reqEmail = String(req.user.email || "").toLowerCase().trim();
                if (email.toLowerCase().trim() !== reqEmail) {
                    return res.status(403).json({
                        success: false,
                        message: "Access denied. You cannot initialize conversations for other users.",
                    });
                }
            }

            const ticketId = `CHAT-${Date.now().toString().slice(-6)}`;
            const customerName = req.user?.name || "Customer";
            const customerEmail = req.user?.email || (email.includes("@") ? email : "customer@shopkart.test");

            record = new SupportTicket({
                ticketId,
                userId: req.user?.id || req.user?._id || null,
                customerName,
                customerEmail,
                subject: orderId ? `Live Chat for Order #${orderId}` : "Customer Live Support Chat",
                category: orderId ? "Order & Delivery" : "General Inquiry",
                description: "Live customer service conversation thread.",
                orderId,
                status: "Open",
                chatKey,
                messages: [],
                unreadCountCustomer: 0,
                unreadCountAdmin: 0,
            });

            await record.save();
        }

        // Sort messages chronologically
        const sortedMessages = Array.isArray(record.messages)
            ? [...record.messages].sort(
                  (a, b) =>
                      new Date(a.createdAt || a.timestamp || 0) -
                      new Date(b.createdAt || b.timestamp || 0)
              )
            : [];

        return res.status(200).json({
            success: true,
            chatKey,
            ticketId: record.ticketId,
            status: record.status,
            messages: sortedMessages,
            ticket: record,
        });
    } catch (error) {
        console.error("Get or create chat error:", error.message);
        return res.status(500).json({ success: false, message: "Server error retrieving chat." });
    }
};

/* ================================================================
   POST /api/support/chat/:chatKey/messages
   Post message by chatKey (Persisted to MongoDB with duplicate prevention)
================================================================ */
exports.addChatMessageByKey = async (req, res) => {
    try {
        const chatKey = String(req.params.chatKey || "").trim();
        const {
            message,
            senderName: clientSenderName,
            sender: clientSender,
            id: clientMsgId,
        } = req.body || {};

        if (!message || !message.trim()) {
            return res.status(400).json({ success: false, message: "Message content cannot be empty." });
        }

        let record = await SupportTicket.findOne({ chatKey });

        const isAdmin = req.user && req.user.role === "admin";
        const sender = isAdmin
            ? "support"
            : clientSender === "ai" || clientSender === "system"
            ? clientSender
            : "customer";
        const senderRole = isAdmin
            ? "admin"
            : sender === "ai" || sender === "system"
            ? "system"
            : "customer";
        const senderName = isAdmin
            ? req.user.name || "ShopKart Support Executive"
            : clientSenderName || req.user?.name || "Customer";

        // Authorization check
        if (record && req.user && !isAdmin) {
            const reqUserId = String(req.user.id || req.user._id || "");
            const reqEmail = String(req.user.email || "").toLowerCase().trim();

            const ticketUserId = String(record.userId || "");
            const ticketEmail = String(record.customerEmail || "").toLowerCase().trim();

            const isUnowned = !ticketUserId && (!ticketEmail || ticketEmail === "customer@shopkart.test");

            if (isUnowned) {
                record.userId = req.user.id || req.user._id;
                record.customerEmail = req.user.email;
                if (req.user.name) record.customerName = req.user.name;
            } else {
                const isOwner =
                    (ticketUserId && reqUserId && ticketUserId === reqUserId) ||
                    (ticketEmail && reqEmail && ticketEmail === reqEmail);

                if (!isOwner) {
                    return res.status(403).json({
                        success: false,
                        message: "Access denied. You cannot send messages to another user's conversation.",
                    });
                }
            }
        }

        // Duplicate prevention check
        const targetId = String(clientMsgId || "").trim() || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

        if (record && Array.isArray(record.messages)) {
            const existingDuplicate = record.messages.find(
                (m) =>
                    (clientMsgId && m.id === clientMsgId) ||
                    (m.sender === sender &&
                        String(m.message || "").trim() === message.trim() &&
                        Math.abs(new Date(m.createdAt || 0).getTime() - Date.now()) < 8000)
            );

            if (existingDuplicate) {
                return res.status(200).json({
                    success: true,
                    chatMessage: existingDuplicate,
                    ticket: record,
                    duplicateIgnored: true,
                });
            }
        }

        const newMsg = {
            id: targetId,
            sender,
            senderId: req.user?.id || req.user?._id || "",
            senderName,
            senderRole,
            message: message.trim(),
            createdAt: new Date(),
            readByCustomer: !isAdmin,
            readByAdmin: isAdmin,
        };

        if (!record) {
            let orderId = "";
            if (chatKey.startsWith("shopkartCustomerChats_")) {
                const rem = chatKey.replace("shopkartCustomerChats_", "");
                if (!rem.startsWith("general")) orderId = rem;
            }

            const ticketId = `CHAT-${Date.now().toString().slice(-6)}`;
            record = new SupportTicket({
                ticketId,
                userId: req.user?.id || req.user?._id || null,
                customerName: senderName,
                customerEmail: req.user?.email || "customer@shopkart.test",
                subject: orderId ? `Order #${orderId} Chat` : "Customer Live Chat",
                category: orderId ? "Order & Delivery" : "General Inquiry",
                description: message.trim(),
                orderId,
                status: isAdmin ? "In Progress" : "Waiting for Admin",
                chatKey,
                messages: [newMsg],
                lastMessage: message.trim(),
                lastMessageAt: new Date(),
                unreadCountCustomer: isAdmin ? 1 : 0,
                unreadCountAdmin: isAdmin ? 0 : 1,
            });
        } else {
            record.messages.push(newMsg);
            record.lastMessage = message.trim();
            record.lastMessageAt = new Date();

            if (isAdmin) {
                record.unreadCountCustomer = (record.unreadCountCustomer || 0) + 1;
                record.status = "In Progress";
            } else {
                record.unreadCountAdmin = (record.unreadCountAdmin || 0) + 1;
                record.status = "Waiting for Admin";
            }
        }

        // Persist message to database first (guarantees message saved before notification created)
        await record.save();

        if (isAdmin) {
            // Customer notification
            if (record.userId) {
                try {
                    await Notification.create({
                        recipientId: record.userId.toString(),
                        userId: record.userId,
                        recipientRole: "user",
                        type: "support",
                        title: "Support Team Reply",
                        message: `Admin: "${message.trim().slice(0, 100)}"`,
                        orderId: record.orderId || "",
                        eventKey: `support_msg_${targetId}`,
                        read: false,
                        isRead: false,
                        metadata: {
                            chatKey,
                            ticketId: record.ticketId,
                            customerName: senderName,
                            messageId: targetId,
                        },
                    });
                } catch (e) {
                    if (e?.code !== 11000) {
                        console.error("Customer notify error:", e.message);
                    }
                }
            }
        } else {
            // Customer sent message -> Admin notification with idempotent eventKey
            try {
                await Notification.create({
                    recipientId: "admin",
                    recipientRole: "admin",
                    type: "support",
                    title: `Support Message: ${senderName}`,
                    message: `"${message.trim().slice(0, 100)}${message.length > 100 ? "..." : ""}"`,
                    orderId: record.orderId || "",
                    eventKey: `support_msg_${targetId}`,
                    read: false,
                    isRead: false,
                    metadata: {
                        chatKey,
                        ticketId: record.ticketId,
                        customerName: senderName,
                        customerEmail: record.customerEmail || req.user?.email || "",
                        messageId: targetId,
                    },
                });
            } catch (e) {
                if (e?.code !== 11000) {
                    console.error("Admin notify error:", e.message);
                }
            }
        }

        return res.status(200).json({
            success: true,
            chatMessage: newMsg,
            ticket: record,
        });
    } catch (error) {
        console.error("Add chat message by key error:", error.message);
        return res.status(500).json({ success: false, message: "Server error saving chat message." });
    }
};

