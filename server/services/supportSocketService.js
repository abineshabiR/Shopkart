const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const SupportTicket = require("../models/SupportTicket");

let ioInstance = null;

/**
 * Verify a customer owns (or may join) a given chatKey room.
 */
async function canSocketJoinChat(user, chatKey) {
    if (!chatKey) return false;
    if (user?.role === "admin") return true;

    const record = await SupportTicket.findOne({ chatKey })
        .select("userId customerEmail")
        .lean();

    if (!record) {
        // Allow customer to join their own initialized general/order thread if authenticated or guest general thread
        if (!user) {
            return chatKey === "shopkartCustomerChats_general_guest";
        }
        return true;
    }

    const ticketUserId = String(record.userId || "").trim();
    const ticketEmail = String(record.customerEmail || "").toLowerCase().trim();
    const isUnowned = !ticketUserId && (!ticketEmail || ticketEmail === "customer@shopkart.test");

    if (isUnowned) return true;
    if (!user) return false;

    const reqUserId = String(user.id || user._id || "").trim();
    const reqEmail = String(user.email || "").toLowerCase().trim();

    return Boolean(
        (ticketUserId && reqUserId && ticketUserId === reqUserId) ||
        (ticketEmail && reqEmail && ticketEmail === reqEmail)
    );
}

/**
 * Initialize Socket.IO on the shared ShopKart HTTP server.
 */
function initSupportSocket(httpServer, isAllowedOrigin) {
    if (ioInstance) return ioInstance;

    ioInstance = new Server(httpServer, {
        cors: {
            origin: (origin, callback) => {
                if (!isAllowedOrigin || isAllowedOrigin(origin)) {
                    return callback(null, true);
                }
                return callback(new Error(`Socket.IO CORS blocked for origin: ${origin}`));
            },
            credentials: true,
        },
        pingTimeout: 20000,
        pingInterval: 15000,
        transports: ["websocket", "polling"],
    });

    ioInstance.use((socket, next) => {
        try {
            const rawAuth = socket.handshake.auth?.token || socket.handshake.headers?.authorization || "";
            const token = rawAuth.startsWith("Bearer ") ? rawAuth.slice(7).trim() : String(rawAuth).trim();
            if (token) {
                const decoded = jwt.verify(
                    token,
                    process.env.JWT_SECRET || "shopkart_secret_key"
                );
                socket.user = decoded;
                socket.authError = "";
            } else {
                socket.user = null;
                socket.authError = "";
            }
        } catch {
            socket.user = null;
            socket.authError = "Session expired or invalid authentication token. Please sign in again.";
        }
        next();
    });

    ioInstance.on("connection", (socket) => {
        if (socket.user?.role === "admin") {
            socket.join("admin:support");
        } else if (socket.user) {
            const uid = String(socket.user.id || socket.user._id || "").trim();
            if (uid) socket.join(`user:${uid}`);
        }

        socket.on("support:join", async (payload = {}, ack) => {
            try {
                const chatKey = String(payload.chatKey || "").trim();
                const allowed = await canSocketJoinChat(socket.user, chatKey);
                if (!allowed) {
                    if (typeof ack === "function") {
                        ack({
                            ok: false,
                            error: socket.authError || "Access denied for this conversation.",
                        });
                    }
                    return;
                }
                socket.join(`chat:${chatKey}`);
                if (typeof ack === "function") {
                    ack({ ok: true, chatKey });
                }
            } catch (err) {
                if (typeof ack === "function") {
                    ack({ ok: false, error: err.message });
                }
            }
        });

        socket.on("support:leave", (payload = {}) => {
            const chatKey = String(payload.chatKey || "").trim();
            if (chatKey) {
                socket.leave(`chat:${chatKey}`);
            }
        });

        socket.on("support:typing", async (payload = {}) => {
            try {
                const chatKey = String(payload.chatKey || "").trim();
                if (!chatKey) return;
                const allowed = await canSocketJoinChat(socket.user, chatKey);
                if (!allowed) return;

                socket.to(`chat:${chatKey}`).emit("support:typing", {
                    chatKey,
                    senderRole: socket.user?.role === "admin" ? "admin" : "customer",
                    senderName: socket.user?.name || (socket.user?.role === "admin" ? "ShopKart Support" : "Customer"),
                    isTyping: Boolean(payload.isTyping),
                });
            } catch (err) {
                console.error("support:typing socket error:", err.message);
            }
        });
    });

    return ioInstance;
}

function getSupportIO() {
    return ioInstance;
}

function emitSupportMessage({ chatKey, ticketId, userId, chatMessage, ticketSummary }) {
    if (!ioInstance || !chatKey) return;
    const payload = {
        chatKey,
        ticketId,
        chatMessage,
        ticket: ticketSummary,
    };
    let emitter = ioInstance.to(`chat:${chatKey}`).to("admin:support");
    if (userId) {
        emitter = emitter.to(`user:${String(userId)}`);
    }
    emitter.emit("support:message", payload);
}

function emitSupportTicketCreated({ ticketSummary }) {
    if (!ioInstance || !ticketSummary) return;
    const payload = { ticket: ticketSummary };
    let emitter = ioInstance.to("admin:support");
    if (ticketSummary.userId) {
        emitter = emitter.to(`user:${String(ticketSummary.userId)}`);
    }
    emitter.emit("support:ticket-created", payload);
}

function emitSupportTicketUpdated({ chatKey, ticketSummary }) {
    if (!ioInstance || !ticketSummary) return;
    const payload = { chatKey, ticket: ticketSummary };
    let emitter = ioInstance.to("admin:support");
    if (chatKey) {
        emitter = emitter.to(`chat:${chatKey}`);
    }
    if (ticketSummary.userId) {
        emitter = emitter.to(`user:${String(ticketSummary.userId)}`);
    }
    emitter.emit("support:ticket-updated", payload);
}

function emitSupportMessagesRead({ chatKey, ticketId, userId, readerRole, unreadCountAdmin, unreadCountCustomer }) {
    if (!ioInstance || !chatKey) return;
    const payload = {
        chatKey,
        ticketId,
        readerRole,
        unreadCountAdmin,
        unreadCountCustomer,
    };
    let emitter = ioInstance.to(`chat:${chatKey}`).to("admin:support");
    if (userId) {
        emitter = emitter.to(`user:${String(userId)}`);
    }
    emitter.emit("support:messages-read", payload);
}

function emitOrderEvent(eventName, orderDoc) {
    if (!ioInstance || !orderDoc) return;
    const payload = { order: orderDoc, orderId: orderDoc.orderId || "" };
    let emitter = ioInstance.to("admin:support");
    const uid = String(orderDoc.userId || orderDoc.customer?.id || orderDoc.customer?.userId || "").trim();
    if (uid) {
        emitter = emitter.to(`user:${uid}`);
    }
    emitter.emit(eventName, payload);
}

function emitNotificationCreated(notifDoc) {
    if (!ioInstance || !notifDoc) return;
    const notif = typeof notifDoc.toObject === "function" ? notifDoc.toObject() : notifDoc;
    const payload = { notification: notif };
    const role = String(notif.recipientRole || "user").toLowerCase();
    const recId = String(notif.recipientId || notif.userId || "").trim();

    if (role === "admin" || recId === "admin") {
        ioInstance.to("admin:support").emit("notification:created", payload);
    } else if (recId) {
        ioInstance.to(`user:${recId}`).emit("notification:created", payload);
    }
}

function emitNotificationRead({ recipientId, recipientRole, notificationId = "", all = false, cleared = false }) {
    if (!ioInstance) return;
    const payload = {
        notificationId: String(notificationId || ""),
        all: Boolean(all),
        cleared: Boolean(cleared),
    };
    const role = String(recipientRole || "user").toLowerCase();
    const recId = String(recipientId || "").trim();

    if (role === "admin" || recId === "admin") {
        ioInstance.to("admin:support").emit("notification:updated", payload);
    } else if (recId) {
        ioInstance.to(`user:${recId}`).emit("notification:updated", payload);
    }
}

module.exports = {
    initSupportSocket,
    getSupportIO,
    emitSupportMessage,
    emitSupportTicketCreated,
    emitSupportTicketUpdated,
    emitSupportMessagesRead,
    emitOrderEvent,
    emitNotificationCreated,
    emitNotificationRead,
};
