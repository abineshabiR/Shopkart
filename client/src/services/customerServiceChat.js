import API_BASE_URL from "../config/api";
import {
    getRoleAuthToken,
    getSupportSocket,
    joinChatRoom,
    emitTypingIndicator,
} from "./socketClient";

// Shared BroadcastChannel for zero-latency, cross-tab and cross-window sync
const CHANNEL_NAME = "shopkart_customer_service_chat";
let broadcastChannel = null;

try {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
        broadcastChannel = new BroadcastChannel(CHANNEL_NAME);
    }
} catch {
    broadcastChannel = null;
}

// Web Audio API chime for live message alerts
export function playChatChime(type = "message") {
    try {
        if (typeof window === "undefined") return;
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;

        const ctx = new AudioContext();
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        gain.gain.setValueAtTime(0.04, ctx.currentTime);

        if (type === "admin") {
            osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
            osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1); // A5
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.36);
        } else {
            osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
            osc.frequency.setValueAtTime(659.25, ctx.currentTime + 0.08); // E5
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.28);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.3);
        }
    } catch {
        // Audio policy or unsupported browser; ignore silently
    }
}

/**
 * Get current customer profile from localStorage
 */
export function getCurrentCustomer() {
    try {
        const user = JSON.parse(localStorage.getItem("shopkartUser") || "null");
        if (user && (user.name || user.email || user.fullName)) {
            return {
                id: user.id || user._id || user.userId || "",
                name: user.name || user.fullName || "Customer",
                email: String(user.email || "").toLowerCase().trim(),
                phone: user.phone || user.mobileNumber || user.mobile || "",
            };
        }
    } catch {
        // ignore
    }
    return {
        id: "",
        name: "Customer",
        email: "",
        phone: "",
    };
}

/**
 * Account-isolated storage key for cached support requests
 */
export function getSupportRequestsStorageKey() {
    const customer = getCurrentCustomer();
    const uid = customer.id || (customer.email ? customer.email.replace(/[^a-z0-9]/g, "_") : "guest");
    return `shopkartSupportRequests_${uid}`;
}

/**
 * Get customer recent orders from localStorage fallback
 */
export function getCustomerRecentOrders() {
    try {
        const orders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
        if (!Array.isArray(orders)) return [];

        const customer = getCurrentCustomer();
        const email = String(customer.email || "").trim().toLowerCase();

        return orders
            .filter((order) => {
                if (!email) return true;
                const orderEmail = String(
                    order?.customer?.email ||
                    order?.customerEmail ||
                    order?.email ||
                    ""
                ).trim().toLowerCase();
                return !orderEmail || orderEmail === email;
            })
            .slice(0, 15);
    } catch {
        return [];
    }
}

/**
 * Fetch authenticated customer's live orders from MongoDB backend
 */
export async function fetchCustomerOrders() {
    const token = getRoleAuthToken("customer");
    if (!token) {
        return getCustomerRecentOrders();
    }

    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);
        const res = await fetch(`${API_BASE_URL}/api/orders`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
        });
        clearTimeout(timeoutId);

        if (res.ok) {
            const data = await res.json();
            const list = Array.isArray(data?.orders) ? data.orders : Array.isArray(data) ? data : [];
            return list.slice(0, 15);
        }
    } catch {
        // Fallback to local cache when offline
    }
    return getCustomerRecentOrders();
}

/**
 * Resolve standard chat storage key
 */
export function getChatKey({ orderId = "", ticketId = "", userEmail = "" } = {}) {
    if (ticketId) {
        return `shopkartSupportChats_${ticketId}_${orderId || "general"}`;
    }
    if (orderId && orderId !== "general") {
        return `shopkartCustomerChats_${orderId}`;
    }
    const cleanEmail = String(userEmail || getCurrentCustomer().email || "guest")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "_");
    return `shopkartCustomerChats_general_${cleanEmail || "guest"}`;
}

/**
 * Read cached messages for a specific chat key
 */
export function getChatMessages(key) {
    if (!key) return [];
    try {
        const saved = localStorage.getItem(key);
        const parsed = saved ? JSON.parse(saved) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

/**
 * Save messages to local cache (kept bounded to last 200 messages per key)
 */
export function saveChatMessages(key, messages) {
    if (!key) return;
    try {
        const safe = Array.isArray(messages) ? messages.slice(-200) : [];
        localStorage.setItem(key, JSON.stringify(safe));
    } catch (err) {
        console.error("Failed to save chat messages:", err);
    }
}

function updateCachedMessageStatus(chatKey, msgId, replacementFields) {
    const current = getChatMessages(chatKey);
    let found = false;
    const next = current.map((m) => {
        if (m.id === msgId) {
            found = true;
            return {
                ...m,
                ...replacementFields,
            };
        }
        return m;
    });
    const finalList = found ? next : mergeAndDeduplicateMessages(current, [replacementFields]);
    saveChatMessages(chatKey, finalList);
    const updatedMsg = finalList.find((m) => m.id === (replacementFields.id || msgId)) || replacementFields;
    broadcastChatMessage(chatKey, updatedMsg, finalList);
    return { updatedList: finalList, updatedMsg };
}

/**
 * Helper: POST a chat message to backend with AbortController timeout and status tracking
 */
async function postChatMessageToBackend({ chatKey, payload, role = "customer", timeoutMs = 10000 }) {
    const token = getRoleAuthToken(role);

    if (role === "admin" && !token) {
        return {
            ok: false,
            error: "Admin session missing or expired. Please sign in to the Admin Portal again.",
            status: 401,
        };
    }

    const attemptPost = async () => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
            const res = await fetch(`${API_BASE_URL}/api/support/chat/${encodeURIComponent(chatKey)}/messages`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify(payload),
                signal: controller.signal,
            });
            clearTimeout(timer);

            let data = {};
            try {
                data = await res.json();
            } catch {
                data = {};
            }

            if (!res.ok) {
                return {
                    ok: false,
                    status: res.status,
                    error: data.message || `Delivery failed (HTTP ${res.status}).`,
                };
            }

            return {
                ok: true,
                status: res.status,
                chatMessage: data.chatMessage,
                ticket: data.ticket,
                duplicateIgnored: Boolean(data.duplicateIgnored),
            };
        } catch (err) {
            clearTimeout(timer);
            const isTimeout = err?.name === "AbortError";
            return {
                ok: false,
                status: 0,
                error: isTimeout
                    ? "Request timed out. Please check your connection and retry."
                    : "Network unavailable. Message not delivered.",
            };
        }
    };

    const firstTry = await attemptPost();
    // Automatic short retry for transient network / 5xx hiccups using same idempotent msgId
    if (!firstTry.ok && (firstTry.status === 0 || firstTry.status >= 502) && (typeof navigator === "undefined" || navigator.onLine)) {
        await new Promise((r) => setTimeout(r, 800));
        return await attemptPost();
    }
    return firstTry;
}

/**
 * Send customer message to a chat thread with optimistic status + awaited deliveryPromise
 */
export function sendCustomerMessage({
    chatKey,
    message,
    orderId = "",
    ticketId = "",
    customerName = "",
    customerEmail = "",
    needAdmin = false,
}) {
    const text = String(message || "").trim();
    if (!text || !chatKey) return null;

    const customer = getCurrentCustomer();
    const finalCustomerName = customerName || customer.name || "Customer";
    const finalCustomerEmail = customerEmail || customer.email || "";

    const msgId = `customer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newMessage = {
        id: msgId,
        sender: "customer",
        senderName: finalCustomerName,
        message: text,
        customerName: finalCustomerName,
        customerEmail: finalCustomerEmail,
        orderId: orderId || "",
        ticketId: ticketId || "",
        createdAt: new Date().toISOString(),
        needAdmin: Boolean(needAdmin),
        deliveryStatus: "sending",
    };

    const currentMessages = getChatMessages(chatKey);
    const updatedMessages = [...currentMessages, newMessage];
    saveChatMessages(chatKey, updatedMessages);

    // Broadcast optimistic message locally
    broadcastChatMessage(chatKey, newMessage, updatedMessages);

    const deliveryPromise = postChatMessageToBackend({
        chatKey,
        role: "customer",
        payload: {
            id: msgId,
            message: text,
            sender: "customer",
            senderName: finalCustomerName,
        },
    }).then((result) => {
        if (result.ok && result.chatMessage) {
            const serverMsg = {
                ...result.chatMessage,
                deliveryStatus: "sent",
                errorMessage: "",
            };
            updateCachedMessageStatus(chatKey, msgId, serverMsg);
            return { ok: true, message: serverMsg, ticket: result.ticket };
        }

        const failedFields = {
            deliveryStatus: "failed",
            errorMessage: result.error || "Failed to send message.",
        };
        const { updatedMsg } = updateCachedMessageStatus(chatKey, msgId, failedFields);
        return { ok: false, error: result.error, message: updatedMsg };
    });

    Object.defineProperty(newMessage, "deliveryPromise", {
        value: deliveryPromise,
        enumerable: false,
        configurable: true,
    });

    return newMessage;
}

/**
 * Send admin reply to a customer chat thread using strictly the Admin token
 */
export function sendAdminMessage({
    chatKey,
    message,
    adminName = "ShopKart Support Executive",
}) {
    const text = String(message || "").trim();
    if (!text || !chatKey) return null;

    const msgId = `admin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newMessage = {
        id: msgId,
        sender: "support",
        senderRole: "admin",
        senderName: adminName || "ShopKart Support Executive",
        adminName: adminName || "ShopKart Support Executive",
        message: text,
        createdAt: new Date().toISOString(),
        deliveryStatus: "sending",
    };

    const currentMessages = getChatMessages(chatKey);
    const updatedMessages = [...currentMessages, newMessage];
    saveChatMessages(chatKey, updatedMessages);
    broadcastChatMessage(chatKey, newMessage, updatedMessages);

    const deliveryPromise = postChatMessageToBackend({
        chatKey,
        role: "admin",
        payload: {
            id: msgId,
            message: text,
            sender: "support",
            senderName: adminName || "ShopKart Support Executive",
        },
    }).then((result) => {
        if (result.ok && result.chatMessage) {
            const serverMsg = {
                ...result.chatMessage,
                deliveryStatus: "sent",
                errorMessage: "",
            };
            updateCachedMessageStatus(chatKey, msgId, serverMsg);
            return { ok: true, message: serverMsg, ticket: result.ticket };
        }

        const failedFields = {
            deliveryStatus: "failed",
            errorMessage: result.error || "Failed to deliver reply.",
        };
        const { updatedMsg } = updateCachedMessageStatus(chatKey, msgId, failedFields);
        return { ok: false, error: result.error, message: updatedMsg };
    });

    Object.defineProperty(newMessage, "deliveryPromise", {
        value: deliveryPromise,
        enumerable: false,
        configurable: true,
    });

    return newMessage;
}

/**
 * Retry sending a failed message with the same clientMsgId (idempotent in MongoDB)
 */
export async function retrySupportMessage({ chatKey, messageObj, role = "customer" }) {
    if (!chatKey || !messageObj?.id || !messageObj?.message) {
        return { ok: false, error: "Invalid message to retry." };
    }

    updateCachedMessageStatus(chatKey, messageObj.id, {
        deliveryStatus: "sending",
        errorMessage: "",
    });

    const sender = role === "admin" ? "support" : messageObj.sender || "customer";
    const senderName =
        role === "admin"
            ? messageObj.adminName || messageObj.senderName || "ShopKart Support Executive"
            : messageObj.senderName || messageObj.customerName || "Customer";

    const result = await postChatMessageToBackend({
        chatKey,
        role,
        payload: {
            id: messageObj.id,
            message: messageObj.message,
            sender,
            senderName,
        },
    });

    if (result.ok && result.chatMessage) {
        const serverMsg = {
            ...result.chatMessage,
            deliveryStatus: "sent",
            errorMessage: "",
        };
        updateCachedMessageStatus(chatKey, messageObj.id, serverMsg);
        return { ok: true, message: serverMsg, ticket: result.ticket };
    }

    const { updatedMsg } = updateCachedMessageStatus(chatKey, messageObj.id, {
        deliveryStatus: "failed",
        errorMessage: result.error || "Retry failed.",
    });
    return { ok: false, error: result.error, message: updatedMsg };
}

const activeFlushes = new Set();

/**
 * Automatically retry all locally failed messages in chronological order when connection restores
 */
export async function flushPendingMessages(chatKey, role = "customer") {
    if (!chatKey || activeFlushes.has(chatKey)) return { retried: 0, sent: 0 };
    if (typeof navigator !== "undefined" && !navigator.onLine) return { retried: 0, sent: 0 };

    const pending = getChatMessages(chatKey).filter((m) => m.deliveryStatus === "failed" && m.message);
    if (pending.length === 0) return { retried: 0, sent: 0 };

    activeFlushes.add(chatKey);
    let sentCount = 0;
    try {
        for (const msg of pending) {
            if (role === "admin" && msg.sender !== "support" && msg.sender !== "system") continue;
            if (role === "customer" && msg.sender !== "customer" && msg.sender !== "system") continue;
            const res = await retrySupportMessage({ chatKey, messageObj: msg, role });
            if (res.ok) {
                sentCount++;
            } else if (res.status === 0) {
                break; // Backend still unreachable
            }
        }
    } finally {
        activeFlushes.delete(chatKey);
    }
    return { retried: pending.length, sent: sentCount };
}

/**
 * Merge and deduplicate messages from local cache and backend MongoDB
 */
export function mergeAndDeduplicateMessages(local = [], remote = []) {
    const map = new Map();
    const seenContent = new Map();

    // Process remote first so authoritative DB records win on ID/timestamp collisions
    const combined = [...(Array.isArray(remote) ? remote : []), ...(Array.isArray(local) ? local : [])];

    combined.forEach((m) => {
        if (!m || (!m.message && !m.text)) return;
        const msgText = String(m.message || m.text || "").trim();
        const sender = m.sender || "customer";
        const id = String(m.id || m._id || "");
        const time = new Date(m.createdAt || m.timestamp || Date.now()).getTime();

        const normalized = {
            ...m,
            id: id || `${sender}::${msgText}::${time}`,
            message: msgText,
            text: msgText,
            createdAt: m.createdAt || m.timestamp || new Date().toISOString(),
            deliveryStatus: m.deliveryStatus || "sent",
        };

        if (map.has(normalized.id)) {
            const existing = map.get(normalized.id);
            // Prefer sent/server copy over optimistic sending/failed copy
            if (existing.deliveryStatus === "sent" && normalized.deliveryStatus !== "sent") {
                return;
            }
            map.set(normalized.id, { ...existing, ...normalized });
            return;
        }

        const contentKey = `${sender}::${msgText}`;
        const prev = seenContent.get(contentKey);
        if (prev && Math.abs(time - prev.time) < 8000) {
            return;
        }

        map.set(normalized.id, normalized);
        seenContent.set(contentKey, { time, id: normalized.id });
    });

    return Array.from(map.values()).sort(
        (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );
}

/**
 * Fetch paginated or incremental chat history from MongoDB
 */
export async function fetchChatHistory(chatKey, { role = "customer", limit = 50, before = "", since = "" } = {}) {
    if (!chatKey) {
        return { ok: false, messages: [], hasMore: false, totalMessages: 0, ticket: null };
    }

    const token = getRoleAuthToken(role);
    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (before) params.set("before", String(before));
    if (since) params.set("since", String(since));

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
        const res = await fetch(
            `${API_BASE_URL}/api/support/chat/${encodeURIComponent(chatKey)}?${params.toString()}`,
            {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
                signal: controller.signal,
            }
        );
        clearTimeout(timer);

        let data = {};
        try {
            data = await res.json();
        } catch {
            data = {};
        }

        if (!res.ok) {
            return {
                ok: false,
                status: res.status,
                error: data.message || `Failed to load chat (${res.status})`,
                messages: getChatMessages(chatKey),
                hasMore: false,
                totalMessages: 0,
                ticket: null,
            };
        }

        const remoteMsgs = Array.isArray(data.messages) ? data.messages : [];
        if (!before) {
            const localMsgs = getChatMessages(chatKey);
            const merged = since
                ? mergeAndDeduplicateMessages(localMsgs, remoteMsgs)
                : mergeAndDeduplicateMessages(
                      localMsgs.filter((m) => m.deliveryStatus === "failed" || m.deliveryStatus === "sending"),
                      remoteMsgs
                  );
            saveChatMessages(chatKey, merged);
            return {
                ok: true,
                messages: merged,
                hasMore: Boolean(data.hasMore),
                totalMessages: data.totalMessages || merged.length,
                ticket: data.ticket || null,
                ticketId: data.ticketId || "",
                status: data.status || "Open",
                unreadCountCustomer: data.unreadCountCustomer || 0,
                unreadCountAdmin: data.unreadCountAdmin || 0,
            };
        }

        // Loading older messages (?before=...): merge and persist with existing state
        const localMsgs = getChatMessages(chatKey);
        const mergedOlder = mergeAndDeduplicateMessages(localMsgs, remoteMsgs);
        saveChatMessages(chatKey, mergedOlder);
        return {
            ok: true,
            messages: mergedOlder,
            olderMessages: remoteMsgs,
            hasMore: Boolean(data.hasMore),
            totalMessages: data.totalMessages || mergedOlder.length,
            ticket: data.ticket || null,
        };
    } catch (err) {
        clearTimeout(timer);
        return {
            ok: false,
            error: err?.name === "AbortError" ? "Chat loading timed out." : "Unable to reach support server.",
            messages: getChatMessages(chatKey),
            hasMore: false,
            totalMessages: 0,
            ticket: null,
        };
    }
}

/**
 * Mark a chat or ticket as read on the backend
 */
export async function markChatAsRead({ chatKey = "", ticketId = "", role = "customer" }) {
    const token = getRoleAuthToken(role);
    if (!token || (!chatKey && !ticketId)) return false;

    try {
        const url = chatKey
            ? `${API_BASE_URL}/api/support/chat/${encodeURIComponent(chatKey)}/read`
            : `${API_BASE_URL}/api/support/tickets/${encodeURIComponent(ticketId)}/read`;

        const res = await fetch(url, {
            method: "PATCH",
            headers: { Authorization: `Bearer ${token}` },
        });
        return res.ok;
    } catch {
        return false;
    }
}

/**
 * Update support ticket status in MongoDB
 */
export async function updateSupportTicketStatus({ ticketId = "", chatKey = "", status, role = "admin" }) {
    const identifier = ticketId || chatKey;
    const token = getRoleAuthToken(role);
    if (!identifier || !status || !token) {
        return { ok: false, error: "Authentication or ticket identifier missing." };
    }

    try {
        const res = await fetch(`${API_BASE_URL}/api/support/tickets/${encodeURIComponent(identifier)}/status`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ status }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            return { ok: false, error: data.message || "Unable to update status." };
        }
        return { ok: true, ticket: data.ticket };
    } catch {
        return { ok: false, error: "Network error updating ticket status." };
    }
}

/**
 * Subscribe to real-time Socket.IO events for a specific chatKey,
 * with automatic incremental sync on reconnect and offline fallback polling ONLY if socket is disconnected.
 */
export function subscribeToRealtimeChat(
    chatKey,
    {
        role = "customer",
        onMessagesUpdated,
        onTicketUpdated,
        onMessagesRead,
        onTyping,
        onJoinError,
    } = {}
) {
    if (!chatKey) return () => {};

    const socket = getSupportSocket(role);
    const leaveRoom = joinChatRoom(chatKey, role, onJoinError);

    const handleSocketMessage = (payload) => {
        if (!payload || payload.chatKey !== chatKey || !payload.chatMessage) return;
        const incoming = { ...payload.chatMessage, deliveryStatus: "sent" };
        const current = getChatMessages(chatKey);
        const merged = mergeAndDeduplicateMessages(current, [incoming]);
        saveChatMessages(chatKey, merged);
        broadcastChatMessage(chatKey, incoming, merged);
        if (typeof onMessagesUpdated === "function") {
            onMessagesUpdated(merged, incoming, payload.ticket);
        }
    };

    const handleSocketTicketUpdated = (payload) => {
        if (!payload || (payload.chatKey !== chatKey && payload.ticket?.chatKey !== chatKey)) return;
        if (typeof onTicketUpdated === "function") {
            onTicketUpdated(payload.ticket);
        }
    };

    const handleSocketRead = (payload) => {
        if (!payload || payload.chatKey !== chatKey) return;
        if (typeof onMessagesRead === "function") {
            onMessagesRead(payload);
        }
    };

    const handleSocketTyping = (payload) => {
        if (!payload || payload.chatKey !== chatKey) return;
        if (typeof onTyping === "function") {
            onTyping(payload);
        }
    };

    let hasConnectedOnce = socket.connected;
    const handleReconnectSync = async () => {
        // Flush any queued failed messages first so server history includes them cleanly
        await flushPendingMessages(chatKey, role);
        if (!hasConnectedOnce) {
            hasConnectedOnce = true;
            return;
        }
        const current = getChatMessages(chatKey);
        const lastSent = [...current].reverse().find((m) => m.deliveryStatus === "sent");
        const since = lastSent?.createdAt || "";
        const res = await fetchChatHistory(chatKey, { role, since });
        if (res.ok && typeof onMessagesUpdated === "function") {
            onMessagesUpdated(res.messages, null, res.ticket);
        }
    };

    const handleOnlineFlush = () => {
        flushPendingMessages(chatKey, role).then((flushRes) => {
            if (flushRes.sent > 0 && typeof onMessagesUpdated === "function") {
                onMessagesUpdated(getChatMessages(chatKey), null, null);
            }
        });
    };

    socket.on("support:message", handleSocketMessage);
    socket.on("support:ticket-updated", handleSocketTicketUpdated);
    socket.on("support:messages-read", handleSocketRead);
    socket.on("support:typing", handleSocketTyping);
    socket.on("connect", handleReconnectSync);
    window.addEventListener("online", handleOnlineFlush);

    // Lightweight fallback poll ONLY when Socket.IO is disconnected
    const fallbackTimer = setInterval(async () => {
        if (socket.connected) return;
        const current = getChatMessages(chatKey);
        const lastSent = [...current].reverse().find((m) => m.deliveryStatus === "sent");
        const res = await fetchChatHistory(chatKey, {
            role,
            since: lastSent?.createdAt || "",
        });
        if (res.ok) {
            await flushPendingMessages(chatKey, role);
            if (typeof onMessagesUpdated === "function") {
                onMessagesUpdated(getChatMessages(chatKey), null, res.ticket);
            }
        }
    }, 6000);

    return () => {
        clearInterval(fallbackTimer);
        if (typeof leaveRoom === "function") leaveRoom();
        socket.off("support:message", handleSocketMessage);
        socket.off("support:ticket-updated", handleSocketTicketUpdated);
        socket.off("support:messages-read", handleSocketRead);
        socket.off("support:typing", handleSocketTyping);
        socket.off("connect", handleReconnectSync);
        window.removeEventListener("online", handleOnlineFlush);
    };
}

/**
 * Subscribe to Admin Support queue real-time events
 */
export function subscribeToAdminSupportQueue({ onTicketCreated, onMessage, onTicketUpdated, onMessagesRead } = {}) {
    const socket = getSupportSocket("admin");

    const handleCreated = (payload) => {
        if (typeof onTicketCreated === "function" && payload?.ticket) {
            onTicketCreated(payload.ticket);
        }
    };

    const handleMsg = (payload) => {
        if (typeof onMessage === "function" && payload) {
            onMessage(payload);
        }
    };

    const handleUpdated = (payload) => {
        if (typeof onTicketUpdated === "function" && payload?.ticket) {
            onTicketUpdated(payload.ticket);
        }
    };

    const handleRead = (payload) => {
        if (typeof onMessagesRead === "function" && payload) {
            onMessagesRead(payload);
        }
    };

    socket.on("support:ticket-created", handleCreated);
    socket.on("support:message", handleMsg);
    socket.on("support:ticket-updated", handleUpdated);
    socket.on("support:messages-read", handleRead);

    return () => {
        socket.off("support:ticket-created", handleCreated);
        socket.off("support:message", handleMsg);
        socket.off("support:ticket-updated", handleUpdated);
        socket.off("support:messages-read", handleRead);
    };
}

// Legacy polling compatibility map (kept lightweight and non-duplicative)
const activePollers = new Map();

export function startChatPolling(chatKey, onUpdate, interval = 8000, role = "customer") {
    if (!chatKey || typeof onUpdate !== "function") return () => {};
    stopChatPolling(chatKey);

    let inFlight = false;
    let isStopped = false;

    const poll = async () => {
        if (isStopped || inFlight) return;
        const socket = getSupportSocket(role);
        if (socket.connected) return; // Skip redundant HTTP polling while WebSocket is live
        inFlight = true;
        try {
            const current = getChatMessages(chatKey);
            const lastSent = [...current].reverse().find((m) => m.deliveryStatus === "sent");
            const res = await fetchChatHistory(chatKey, {
                role,
                since: lastSent?.createdAt || "",
            });
            if (res.ok && !isStopped && res.messages.length !== current.length) {
                const latest = res.messages[res.messages.length - 1];
                onUpdate(res.messages, latest);
            }
        } catch {
            // ignore temporary network issues
        } finally {
            inFlight = false;
        }
    };

    const timerId = setInterval(poll, interval);
    activePollers.set(chatKey, {
        timerId,
        stop: () => {
            isStopped = true;
            clearInterval(timerId);
        },
    });

    return () => {
        isStopped = true;
        stopChatPolling(chatKey);
    };
}

export function stopChatPolling(chatKey) {
    if (!chatKey) return;
    const poller = activePollers.get(chatKey);
    if (poller) {
        if (typeof poller.stop === "function") {
            poller.stop();
        } else {
            clearInterval(poller.timerId || poller);
        }
        activePollers.delete(chatKey);
    }
}

export function startAdminQueuePolling(onUpdate, interval = 10000) {
    if (typeof onUpdate !== "function") return () => {};

    let inFlight = false;
    let isStopped = false;

    const pollQueue = async () => {
        if (isStopped || inFlight) return;
        const socket = getSupportSocket("admin");
        if (socket.connected) return; // Real-time Socket.IO handles updates while connected

        const adminToken = getRoleAuthToken("admin");
        if (!adminToken) return;

        inFlight = true;
        try {
            const res = await fetch(`${API_BASE_URL}/api/support/tickets?limit=100`, {
                headers: { Authorization: `Bearer ${adminToken}` },
            });
            if (res.ok && !isStopped) {
                const data = await res.json();
                if (data && Array.isArray(data.tickets)) {
                    onUpdate(data.tickets);
                }
            }
        } catch {
            // ignore
        } finally {
            inFlight = false;
        }
    };

    const timer = setInterval(pollQueue, interval);
    return () => {
        isStopped = true;
        clearInterval(timer);
    };
}

/**
 * Fetch tickets from backend MongoDB using role-scoped token
 */
export async function fetchBackendTickets({ role = "customer", status = "all", search = "", limit = 100 } = {}) {
    const token = getRoleAuthToken(role);
    if (!token) return [];

    const params = new URLSearchParams();
    if (limit) params.set("limit", String(limit));
    if (status && status !== "all") params.set("status", status);
    if (search) params.set("search", search);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    try {
        const res = await fetch(`${API_BASE_URL}/api/support/tickets?${params.toString()}`, {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
        });
        clearTimeout(timer);
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.tickets)) {
                return data.tickets;
            }
        }
    } catch (err) {
        clearTimeout(timer);
        console.warn("Fetch backend tickets failed:", err.message);
    }
    return [];
}

/**
 * Create a support ticket on backend MongoDB
 */
export async function createBackendTicket(ticketData) {
    const token = getRoleAuthToken("customer");
    if (!token) {
        throw new Error("Please log in to submit a support ticket.");
    }

    const res = await fetch(`${API_BASE_URL}/api/support/tickets`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(ticketData),
    });

    const data = await res.json();
    if (!res.ok) {
        throw new Error(data.message || "Failed to create support ticket.");
    }

    return data.ticket;
}

/**
 * Sync chat messages from backend MongoDB
 */
export async function syncBackendChat(chatKey, role = "customer") {
    const res = await fetchChatHistory(chatKey, { role, limit: 50 });
    return res.messages;
}

/**
 * Request AI reply from backend (with fast timeout and local fallback)
 */
export async function requestShopKartAiReply({
    chatKey,
    message,
    orderId = "",
    order = null,
    requestMsgId = "",
}) {
    const text = String(message || "").trim();
    if (!chatKey || !text) return null;

    const token = getRoleAuthToken("customer");
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);

    try {
        const res = await fetch(`${API_BASE_URL}/api/support/chat/${encodeURIComponent(chatKey)}/ai`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
                message: text,
                orderId: orderId || "",
                requestMsgId: requestMsgId || "",
            }),
            signal: controller.signal,
        });
        clearTimeout(timer);

        if (res.ok) {
            const data = await res.json();
            if (data?.chatMessage) {
                const serverAiMsg = {
                    ...data.chatMessage,
                    deliveryStatus: "sent",
                    connectAdmin: Boolean(data.connectAdmin || data.chatMessage.connectAdmin),
                };
                const merged = mergeAndDeduplicateMessages(getChatMessages(chatKey), [serverAiMsg]);
                saveChatMessages(chatKey, merged);
                broadcastChatMessage(chatKey, serverAiMsg, merged);
                return {
                    ok: true,
                    chatMessage: serverAiMsg,
                    connectAdmin: Boolean(data.connectAdmin),
                };
            }
        }
    } catch {
        clearTimeout(timer);
    }

    // Resilient fallback if backend AI endpoint times out or offline
    const fallbackEval = getShopKartAiReply(text, { order, orderId });
    const fallbackMsg = sendSystemOrAiMessage({
        chatKey,
        message: fallbackEval.message,
        sender: "ai",
        persist: false,
        extra: {
            id: requestMsgId ? `ai-for-${requestMsgId}` : undefined,
            connectAdmin: Boolean(fallbackEval.connectAdmin),
            isOfflineFallback: true,
        },
    });
    return {
        ok: false,
        chatMessage: fallbackMsg,
        connectAdmin: Boolean(fallbackEval.connectAdmin),
    };
}

/**
 * Send AI or system message (persists to MongoDB by default when persist !== false)
 */
export function sendSystemOrAiMessage({
    chatKey,
    message,
    sender = "ai",
    role = "customer",
    persist = true,
    extra = {},
}) {
    if (!message || !chatKey) return null;

    const msgId = extra.id || `${sender}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newMessage = {
        id: msgId,
        sender,
        message,
        createdAt: new Date().toISOString(),
        deliveryStatus: persist ? "sending" : "sent",
        ...extra,
    };

    const currentMessages = getChatMessages(chatKey);
    const updatedMessages = mergeAndDeduplicateMessages(currentMessages, [newMessage]);
    saveChatMessages(chatKey, updatedMessages);
    broadcastChatMessage(chatKey, newMessage, updatedMessages);

    if (persist) {
        const deliveryPromise = postChatMessageToBackend({
            chatKey,
            role,
            payload: {
                id: msgId,
                message,
                sender,
                senderName: sender === "ai" ? "ShopKart Assistant" : "ShopKart System",
                connectAdmin: Boolean(extra.connectAdmin),
            },
        }).then((result) => {
            if (result.ok && result.chatMessage) {
                updateCachedMessageStatus(chatKey, msgId, {
                    ...result.chatMessage,
                    deliveryStatus: "sent",
                });
                return { ok: true, chatMessage: result.chatMessage, ticket: result.ticket };
            }
            updateCachedMessageStatus(chatKey, msgId, {
                deliveryStatus: "failed",
                errorMessage: result.error || "Failed to deliver message.",
            });
            return { ok: false, error: result.error || "Failed to deliver message." };
        });

        Object.defineProperty(newMessage, "deliveryPromise", {
            value: deliveryPromise,
            enumerable: false,
            configurable: true,
        });
    }

    return newMessage;
}

/**
 * Broadcast chat update to all tabs and listeners in same browser
 */
function broadcastChatMessage(key, message, allMessages) {
    try {
        window.dispatchEvent(
            new CustomEvent("shopkartSupportChatUpdated", {
                detail: {
                    key,
                    message,
                    messages: allMessages,
                },
            })
        );
    } catch {
        // ignore
    }

    try {
        if (broadcastChannel) {
            broadcastChannel.postMessage({
                type: "CHAT_MESSAGE",
                key,
                message,
                messages: allMessages,
                timestamp: Date.now(),
            });
        }
    } catch {
        // ignore
    }
}

/**
 * Create or update admin support queue alerts (localStorage event + account-isolated cache)
 */
export function createAdminSupportAlert({
    chatKey,
    orderId = "",
    ticketId = "",
    customerName = "Customer",
    customerEmail = "",
    message = "Customer requested live support.",
}) {
    const finalCustomer = customerName || "Customer";
    const finalOrderId = orderId === "general" ? "" : orderId;

    // Update account-isolated support requests cache
    try {
        const storageKey = getSupportRequestsStorageKey();
        const requests = JSON.parse(localStorage.getItem(storageKey) || "[]");
        const existingIdx = requests.findIndex(
            (r) =>
                (r.chatKey && r.chatKey === chatKey) ||
                (finalOrderId && String(r.orderId) === String(finalOrderId))
        );

        const newRequest = {
            id: ticketId || `SUP-${Date.now()}`,
            chatKey,
            orderId: finalOrderId || "General Support",
            customerName: finalCustomer,
            customerEmail: customerEmail || "",
            subject: finalOrderId ? `Order #${finalOrderId} Support` : "Customer Live Chat",
            message: message || "Customer connected with live support.",
            status: "Waiting for Admin",
            priority: "High",
            createdAt: new Date().toISOString(),
            adminRead: false,
        };

        if (existingIdx >= 0) {
            requests[existingIdx] = {
                ...requests[existingIdx],
                ...newRequest,
                id: requests[existingIdx].id || newRequest.id,
            };
        } else {
            requests.unshift(newRequest);
        }

        localStorage.setItem(storageKey, JSON.stringify(requests.slice(0, 100)));
    } catch {
        // ignore
    }

    try {
        window.dispatchEvent(new Event("shopkart-support-requests-updated"));
        window.dispatchEvent(new Event("shopkart-support-request-created"));
        window.dispatchEvent(new Event("shopkart-notifications-updated"));
    } catch {
        // ignore
    }

    try {
        if (broadcastChannel) {
            broadcastChannel.postMessage({
                type: "SUPPORT_REQUEST_CREATED",
                chatKey,
                orderId: finalOrderId,
                customerName: finalCustomer,
                timestamp: Date.now(),
            });
        }
    } catch {
        // ignore
    }
}

/**
 * Subscribe to real-time local/cross-tab chat updates for a specific key
 */
export function subscribeToChat(chatKey, onUpdate) {
    if (!chatKey || typeof onUpdate !== "function") {
        return () => {};
    }

    const handleCustomEvent = (event) => {
        if (event.detail && event.detail.key === chatKey) {
            const updated = getChatMessages(chatKey);
            onUpdate(updated, event.detail.message);
        }
    };

    const handleStorageEvent = (event) => {
        if (event.key === chatKey) {
            const updated = getChatMessages(chatKey);
            onUpdate(updated, null);
        }
    };

    const handleBroadcastMessage = (event) => {
        if (event.data && event.data.type === "CHAT_MESSAGE" && event.data.key === chatKey) {
            const merged = mergeAndDeduplicateMessages(getChatMessages(chatKey), event.data.messages || []);
            saveChatMessages(chatKey, merged);
            onUpdate(merged, event.data.message);
        }
    };

    window.addEventListener("shopkartSupportChatUpdated", handleCustomEvent);
    window.addEventListener("storage", handleStorageEvent);

    if (broadcastChannel) {
        broadcastChannel.addEventListener("message", handleBroadcastMessage);
    }

    return () => {
        window.removeEventListener("shopkartSupportChatUpdated", handleCustomEvent);
        window.removeEventListener("storage", handleStorageEvent);
        if (broadcastChannel) {
            broadcastChannel.removeEventListener("message", handleBroadcastMessage);
        }
    };
}

/**
 * Subscribe to all local chat updates
 */
export function subscribeToAllChats(onUpdate) {
    if (typeof onUpdate !== "function") {
        return () => {};
    }

    const handleCustomEvent = (event) => {
        onUpdate(event.detail);
    };

    const handleStorageEvent = (event) => {
        if (
            event.key &&
            (event.key.startsWith("shopkartCustomerChats_") ||
                event.key.startsWith("shopkartSupportChats_"))
        ) {
            onUpdate({ key: event.key });
        }
    };

    const handleBroadcastMessage = (event) => {
        if (
            event.data &&
            (event.data.type === "CHAT_MESSAGE" ||
                event.data.type === "SUPPORT_REQUEST_CREATED")
        ) {
            onUpdate(event.data);
        }
    };

    window.addEventListener("shopkartSupportChatUpdated", handleCustomEvent);
    window.addEventListener("storage", handleStorageEvent);
    if (broadcastChannel) {
        broadcastChannel.addEventListener("message", handleBroadcastMessage);
    }

    return () => {
        window.removeEventListener("shopkartSupportChatUpdated", handleCustomEvent);
        window.removeEventListener("storage", handleStorageEvent);
        if (broadcastChannel) {
            broadcastChannel.removeEventListener("message", handleBroadcastMessage);
        }
    };
}

/**
 * Offline / client-side ShopKart AI reply fallback generator
 */
export function getShopKartAiReply(messageText, context = {}) {
    const text = String(messageText || "").toLowerCase().trim();
    const order = context.order || null;
    const orderId = context.orderId || order?.orderId || "";

    if (
        /\b(admin|human|agent|person|representative|executive|customer service|support executive|support agent|real person|manager)\b/.test(
            text
        )
    ) {
        return {
            message:
                "I can certainly connect you with a live ShopKart Admin. Click 'Connect to Admin' below, and a support executive will join this chat.",
            connectAdmin: true,
        };
    }

    if (text.includes("where") || text.includes("track") || text.includes("status")) {
        if (order) {
            const status = order.status || order.orderStatus || "Processing";
            const location = order.trackingLocation || "Hub Center";
            return {
                message: `Order #${orderId} is currently ${status}. Latest checkpoint: ${location}. You can also view live delivery timeline on the tracking page.`,
            };
        }
        return {
            message:
                "To track your order status, please select your Order ID in the chat selector above, or visit Orders & Returns in your Account page.",
        };
    }

    if (text.includes("when") || text.includes("deliver") || text.includes("arrive") || text.includes("time")) {
        if (order) {
            const est = order.expectedDeliveryDate || order.estimatedDelivery || order.expectedDelivery || "within 2-4 business days";
            return {
                message: `Expected delivery for Order #${orderId} is ${est}. Our courier partner will deliver to your saved address.`,
            };
        }
        return {
            message:
                "Standard deliveries typically take 2-4 business days. For express shipments, delivery is within 24-48 hours.",
        };
    }

    if (text.includes("cancel")) {
        if (order) {
            const status = String(order.orderStatus || order.status || "").toLowerCase();
            const canCancel = ["order placed", "placed", "confirmed", "processing", "packed"].includes(status);
            return {
                message: canCancel
                    ? `You can cancel Order #${orderId} directly from the Order Details / Tracking page under 'Quick Actions -> Cancel Order'.`
                    : `Order #${orderId} has already been dispatched. You can refuse delivery at your doorstep or initiate an easy return once delivered.`,
            };
        }
        return {
            message:
                "Orders can be cancelled before they leave the main distribution hub. Open your order in Account -> Orders to view cancellation options.",
        };
    }

    if (text.includes("return") || text.includes("replace") || text.includes("replacement")) {
        return {
            message:
                "ShopKart offers an easy 7-day hassle-free return and replacement policy for eligible items. Open your order from the Account page to initiate a return or replacement.",
        };
    }

    if (text.includes("refund")) {
        return {
            message:
                "Refunds are credited to the original payment source (UPI/Card/Net Banking) within 3-5 business days after product pickup and quality check.",
        };
    }

    if (text.includes("pay") || text.includes("payment") || text.includes("cod") || text.includes("upi")) {
        return {
            message:
                "We accept UPI (GPay, PhonePe, Paytm), Credit/Debit Cards, Net Banking, and Cash on Delivery (COD). All online payments are secured via 256-bit SSL encryption.",
        };
    }

    if (text.includes("invoice") || text.includes("bill") || text.includes("receipt")) {
        return {
            message:
                "You can download your official GST invoice in PDF format anytime from your Order Tracking page under 'Quick Actions -> Download Invoice'.",
        };
    }

    if (/^(hi|hello|hey|greetings|good morning|good evening)/i.test(text)) {
        return {
            message:
                "Hello! Welcome to ShopKart Customer Service. How can I help you today? You can ask about your orders, tracking, refunds, or request to connect with a live Admin.",
        };
    }

    return {
        message:
            "Thank you for contacting ShopKart Customer Support! I can assist with order tracking, cancellations, returns, refunds, payments, and invoices. Would you like to connect with a live Admin?",
        connectAdmin: true,
    };
}

/**
 * Retrieve all chat threads associated with a specific customer
 */
export function getCustomerChatThreads(customer = {}) {
    const email = String(customer.email || "").trim().toLowerCase();
    const cleanEmail = email ? email.replace(/[^a-z0-9]/g, "_") : "";
    const name = String(customer.name || "").trim().toLowerCase();
    const orderIds = new Set();

    if (Array.isArray(customer.orderList)) {
        customer.orderList.forEach((order) => {
            const id = String(order?.orderId || order?.id || "").trim();
            if (id) orderIds.add(id);
        });
    }

    const threadsMap = new Map();

    const generalKey = `shopkartCustomerChats_general_${cleanEmail || "guest"}`;
    const generalMessages = getChatMessages(generalKey);
    threadsMap.set(generalKey, {
        key: generalKey,
        title: "💬 General Live Chat",
        orderId: "",
        ticketId: "",
        source: "General Customer Support",
        messages: generalMessages,
        lastMessage: generalMessages[generalMessages.length - 1] || null,
        unreadCount: generalMessages.filter((m) => m.sender === "customer").length,
    });

    try {
        if (typeof window !== "undefined" && window.localStorage) {
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (!key) continue;

                if (key.startsWith("shopkartCustomerChats_") && key !== generalKey) {
                    const remainder = key.replace("shopkartCustomerChats_", "");
                    const messages = getChatMessages(key);
                    const isOrderChat = orderIds.has(remainder);
                    const hasCustomerMsg = messages.some(
                        (m) =>
                            (email && String(m.customerEmail || "").trim().toLowerCase() === email) ||
                            (name && String(m.customerName || "").trim().toLowerCase() === name)
                    );

                    if (isOrderChat || hasCustomerMsg) {
                        threadsMap.set(key, {
                            key,
                            title: remainder.startsWith("general") ? "💬 Live Chat" : `📦 Order #${remainder}`,
                            orderId: remainder.startsWith("general") ? "" : remainder,
                            ticketId: "",
                            source: "Order Live Chat",
                            messages,
                            lastMessage: messages[messages.length - 1] || null,
                            unreadCount: messages.filter((m) => m.sender === "customer").length,
                        });
                    }
                } else if (key.startsWith("shopkartSupportChats_")) {
                    const remainder = key.replace("shopkartSupportChats_", "");
                    const sepIdx = remainder.lastIndexOf("_");
                    const ticketId = sepIdx >= 0 ? remainder.slice(0, sepIdx) : remainder;
                    const orderId = sepIdx >= 0 ? remainder.slice(sepIdx + 1) : "";
                    const messages = getChatMessages(key);
                    const isOrderChat = orderId && orderIds.has(orderId);
                    const hasCustomerMsg = messages.some(
                        (m) =>
                            (email && String(m.customerEmail || "").trim().toLowerCase() === email) ||
                            (name && String(m.customerName || "").trim().toLowerCase() === name)
                    );

                    if (isOrderChat || hasCustomerMsg) {
                        threadsMap.set(key, {
                            key,
                            title: `🎫 Ticket #${ticketId}${orderId && orderId !== "general" ? ` (Order #${orderId})` : ""}`,
                            orderId: orderId === "general" ? "" : orderId,
                            ticketId,
                            source: "Support Ticket Chat",
                            messages,
                            lastMessage: messages[messages.length - 1] || null,
                            unreadCount: messages.filter((m) => m.sender === "customer").length,
                        });
                    }
                }
            }
        }
    } catch {
        // ignore
    }

    orderIds.forEach((orderId) => {
        const orderKey = `shopkartCustomerChats_${orderId}`;
        if (!threadsMap.has(orderKey)) {
            const msgs = getChatMessages(orderKey);
            threadsMap.set(orderKey, {
                key: orderKey,
                title: `📦 Order #${orderId}`,
                orderId,
                ticketId: "",
                source: "Order Support Chat",
                messages: msgs,
                lastMessage: msgs[msgs.length - 1] || null,
                unreadCount: msgs.filter((m) => m.sender === "customer").length,
            });
        }
    });

    return Array.from(threadsMap.values());
}

export function getCustomerChatCount(customer = {}) {
    const threads = getCustomerChatThreads(customer);
    return threads.reduce((total, thread) => total + (thread.messages?.length || 0), 0);
}

export { emitTypingIndicator };
