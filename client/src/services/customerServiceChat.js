import { addCustomerNotification } from "../utils/customerNotifications";
import API_BASE_URL from "../config/api";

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

// Web Audio API chime for live message alerts (no external audio files required)
export function playChatChime(type = "message") {
    try {
        if (typeof window === "undefined") return;
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;

        const ctx = new AudioContext();
        if (ctx.state === "suspended") {
            ctx.resume();
        }

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = "sine";
        gain.gain.setValueAtTime(0.04, ctx.currentTime);

        if (type === "admin") {
            // Friendly double chime for admin reply
            osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
            osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1); // A5
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.36);
        } else {
            // Soft single chime for customer or general message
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
                name: user.name || user.fullName || "Customer",
                email: user.email || "",
                phone: user.phone || user.mobile || "",
            };
        }
    } catch {
        // ignore
    }
    return {
        name: "Customer",
        email: "",
        phone: "",
    };
}

/**
 * Get customer recent orders for order selector in chat
 */
export function getCustomerRecentOrders() {
    try {
        const orders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
        if (!Array.isArray(orders)) return [];

        const customer = getCurrentCustomer();
        const email = String(customer.email || "").trim().toLowerCase();

        return orders.filter((order) => {
            if (!email) return true;
            const orderEmail = String(
                order?.customer?.email ||
                order?.customerEmail ||
                order?.email ||
                ""
            ).trim().toLowerCase();
            return !orderEmail || orderEmail === email;
        }).slice(0, 10);
    } catch {
        return [];
    }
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
    return `shopkartCustomerChats_general_${cleanEmail}`;
}

/**
 * Read messages for a specific chat key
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
 * Save messages to a specific chat key
 */
export function saveChatMessages(key, messages) {
    if (!key) return;
    try {
        localStorage.setItem(key, JSON.stringify(messages));
    } catch (err) {
        console.error("Failed to save chat messages:", err);
    }
}

/**
 * Send customer message to a chat thread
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

    const newMessage = {
        id: `customer-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: "customer",
        message: text,
        customerName: finalCustomerName,
        customerEmail: finalCustomerEmail,
        orderId: orderId || "",
        ticketId: ticketId || "",
        createdAt: new Date().toISOString(),
        needAdmin: Boolean(needAdmin),
    };

    const currentMessages = getChatMessages(chatKey);
    const updatedMessages = [...currentMessages, newMessage];
    saveChatMessages(chatKey, updatedMessages);

    // If customer explicitly requested human admin or message suggests admin connection
    if (needAdmin || /\b(admin|human|agent|person|representative|executive|manager)\b/i.test(text)) {
        createAdminSupportAlert({
            chatKey,
            orderId,
            ticketId,
            customerName: finalCustomerName,
            customerEmail: finalCustomerEmail,
            message: text,
        });
    }

    // Broadcast across windows and tabs
    broadcastChatMessage(chatKey, newMessage, updatedMessages);

    // Asynchronously persist to backend MongoDB with client message ID
    try {
        const token = localStorage.getItem("shopkartToken");
        fetch(`${API_BASE_URL}/api/support/chat/${encodeURIComponent(chatKey)}/messages`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
                id: newMessage.id,
                message: text,
                sender: "customer",
                senderName: finalCustomerName,
            }),
        }).catch((err) => {
            console.warn("Backend chat persistence fallback to local:", err.message);
        });
    } catch {
        // ignore
    }

    return newMessage;
}

/**
 * Send admin reply to a customer chat thread
 */
export function sendAdminMessage({
    chatKey,
    message,
    adminName = "ShopKart Admin",
}) {
    const text = String(message || "").trim();
    if (!text || !chatKey) return null;

    const newMessage = {
        id: `admin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: "support",
        message: text,
        adminName: adminName || "ShopKart Admin",
        createdAt: new Date().toISOString(),
    };

    const currentMessages = getChatMessages(chatKey);
    const updatedMessages = [...currentMessages, newMessage];
    saveChatMessages(chatKey, updatedMessages);

    // Add customer inbox notification
    try {
        addCustomerNotification({
            type: "support",
            title: "Support Team Reply",
            message: text.length > 85 ? `${text.slice(0, 85)}...` : text,
            createdAt: newMessage.createdAt,
        });
    } catch (err) {
        console.warn("Could not add customer inbox notification:", err);
    }

    // Broadcast across tabs/windows
    broadcastChatMessage(chatKey, newMessage, updatedMessages);

    // Play chime on receiving end
    playChatChime("admin");

    // Asynchronously persist to backend MongoDB with client message ID
    try {
        const adminToken = localStorage.getItem("shopkartAdminToken") || localStorage.getItem("shopkartToken");
        fetch(`${API_BASE_URL}/api/support/chat/${encodeURIComponent(chatKey)}/messages`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
            },
            body: JSON.stringify({
                id: newMessage.id,
                message: text,
                sender: "support",
                senderName: adminName,
            }),
        }).catch((err) => {
            console.warn("Backend admin reply persistence fallback:", err.message);
        });
    } catch {
        // ignore
    }

    return newMessage;
}

/**
 * Merge and deduplicate messages from local storage and backend MongoDB
 */
export function mergeAndDeduplicateMessages(local = [], remote = []) {
    const list = [...(Array.isArray(local) ? local : []), ...(Array.isArray(remote) ? remote : [])];
    const map = new Map();
    const seenContent = new Map();

    list.forEach((m) => {
        if (!m || (!m.message && !m.text)) return;
        const msgText = String(m.message || m.text || "").trim();
        const sender = m.sender || "customer";
        const id = String(m.id || m._id || "");
        const time = new Date(m.createdAt || m.timestamp || Date.now()).getTime();

        const contentKey = `${sender}::${msgText}`;
        const prevTime = seenContent.get(contentKey);

        // If duplicate message within 8-second window, prefer the backend message ID
        if (prevTime && Math.abs(time - prevTime) < 8000 && !id.startsWith("msg-")) {
            return;
        }

        const normalized = {
            ...m,
            id: id || `${contentKey}::${time}`,
            message: msgText,
            text: msgText,
            createdAt: m.createdAt || m.timestamp || new Date().toISOString(),
        };

        map.set(normalized.id, normalized);
        seenContent.set(contentKey, time);
    });

    return Array.from(map.values()).sort(
        (a, b) => new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime()
    );
}

// Map tracking active polling intervals by chatKey
const activePollers = new Map();

/**
 * Start lightweight polling for an active chat conversation (2.5s interval)
 * Respects in-flight locking and gracefully handles network drops
 */
export function startChatPolling(chatKey, onUpdate, interval = 2500) {
    if (!chatKey || typeof onUpdate !== "function") return () => {};

    // Stop existing poller for this chatKey if any
    stopChatPolling(chatKey);

    let inFlight = false;
    let isStopped = false;

    const poll = async () => {
        if (isStopped || inFlight) return;
        inFlight = true;

        try {
            const token = localStorage.getItem("shopkartToken") || localStorage.getItem("shopkartAdminToken");
            const res = await fetch(`${API_BASE_URL}/api/support/chat/${encodeURIComponent(chatKey)}`, {
                headers: token ? { Authorization: `Bearer ${token}` } : {},
            });

            if (res.ok && !isStopped) {
                const data = await res.json();
                if (data && Array.isArray(data.messages)) {
                    const localMsgs = getChatMessages(chatKey);
                    const merged = mergeAndDeduplicateMessages(localMsgs, data.messages);

                    // Check if new messages arrived
                    if (merged.length !== localMsgs.length || JSON.stringify(merged) !== JSON.stringify(localMsgs)) {
                        saveChatMessages(chatKey, merged);
                        const latest = merged[merged.length - 1];
                        onUpdate(merged, latest);

                        // Broadcast to other tabs as well
                        broadcastChatMessage(chatKey, latest, merged);
                    }
                }
            }
        } catch {
            // Gracefully ignore temporary network failures
        } finally {
            inFlight = false;
        }
    };

    // Initial check immediately
    poll();

    // Periodic poll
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

/**
 * Stop polling for a specific chatKey
 */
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

/**
 * Start background polling for Admin ticket queue to detect new customer inquiries (3.5s interval)
 */
export function startAdminQueuePolling(onUpdate, interval = 3500) {
    if (typeof onUpdate !== "function") return () => {};

    let inFlight = false;
    let isStopped = false;

    const pollQueue = async () => {
        if (isStopped || inFlight) return;
        const adminToken = localStorage.getItem("shopkartAdminToken") || localStorage.getItem("shopkartToken");
        if (!adminToken) return;

        inFlight = true;
        try {
            const res = await fetch(`${API_BASE_URL}/api/support/tickets`, {
                headers: { Authorization: `Bearer ${adminToken}` },
            });
            if (res.ok && !isStopped) {
                const data = await res.json();
                if (data && Array.isArray(data.tickets)) {
                    onUpdate(data.tickets);
                }
            }
        } catch {
            // Gracefully ignore network blips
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
 * Fetch tickets from backend MongoDB with fallback
 */
export async function fetchBackendTickets() {
    const token = localStorage.getItem("shopkartToken") || localStorage.getItem("shopkartAdminToken");
    if (!token) return [];

    try {
        const res = await fetch(`${API_BASE_URL}/api/support/tickets`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.tickets)) {
                return data.tickets;
            }
        }
    } catch (err) {
        console.warn("Fetch backend tickets failed, using local cache:", err.message);
    }
    return [];
}

/**
 * Create a support ticket on backend MongoDB
 */
export async function createBackendTicket(ticketData) {
    const token = localStorage.getItem("shopkartToken");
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
export async function syncBackendChat(chatKey) {
    if (!chatKey) return [];
    try {
        const token = localStorage.getItem("shopkartToken") || localStorage.getItem("shopkartAdminToken");
        const res = await fetch(`${API_BASE_URL}/api/support/chat/${encodeURIComponent(chatKey)}`, {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.messages) && data.messages.length > 0) {
                const local = getChatMessages(chatKey);
                const merged = mergeAndDeduplicateMessages(local, data.messages);
                saveChatMessages(chatKey, merged);
                return merged;
            }
        }
    } catch (err) {
        console.warn("Backend chat sync fallback:", err.message);
    }
    return getChatMessages(chatKey);
}


/**
 * Send AI or system message
 */
export function sendSystemOrAiMessage({
    chatKey,
    message,
    sender = "ai",
    extra = {},
}) {
    if (!message || !chatKey) return null;

    const newMessage = {
        id: `${sender}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender,
        message,
        createdAt: new Date().toISOString(),
        ...extra,
    };

    const currentMessages = getChatMessages(chatKey);
    const updatedMessages = [...currentMessages, newMessage];
    saveChatMessages(chatKey, updatedMessages);

    broadcastChatMessage(chatKey, newMessage, updatedMessages);

    return newMessage;
}

/**
 * Broadcast chat update to all tabs and listeners
 */
function broadcastChatMessage(key, message, allMessages) {
    // 1. Dispatch custom event in current window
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

    // 2. BroadcastChannel to other tabs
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
 * Create or update admin support queue requests & notifications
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

    // 1. Update shopkartSupportRequests (read by AdminNotifications support tab)
    try {
        const requests = JSON.parse(
            localStorage.getItem("shopkartSupportRequests") || "[]"
        );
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
                message: message || requests[existingIdx].message,
                status: "Waiting for Admin",
                adminRead: false,
            };
        } else {
            requests.unshift(newRequest);
        }

        localStorage.setItem(
            "shopkartSupportRequests",
            JSON.stringify(requests.slice(0, 100))
        );
    } catch (err) {
        console.error("Error updating shopkartSupportRequests:", err);
    }

    // 2. Also update shopkartAdminSupportRequests (OrderTracking legacy key)
    try {
        const legacyRequests = JSON.parse(
            localStorage.getItem("shopkartAdminSupportRequests") || "[]"
        );
        const exists = legacyRequests.some(
            (r) => String(r.orderId) === String(finalOrderId) && r.status === "Waiting for Admin"
        );
        if (!exists) {
            legacyRequests.unshift({
                id: `SUP-${Date.now()}`,
                orderId: finalOrderId || "General",
                customerName: finalCustomer,
                customerEmail,
                message,
                status: "Waiting for Admin",
                createdAt: new Date().toISOString(),
            });
            localStorage.setItem(
                "shopkartAdminSupportRequests",
                JSON.stringify(legacyRequests.slice(0, 100))
            );
        }
    } catch {
        // ignore
    }

    // 3. Add to admin notifications list (shopkartNotifications)
    try {
        const notifs = JSON.parse(
            localStorage.getItem("shopkartNotifications") || "[]"
        );
        const notifId = `notif-chat-${Date.now()}`;
        notifs.unshift({
            id: notifId,
            type: "support",
            title: `Live Support Request: ${finalCustomer}`,
            message: message.length > 90 ? `${message.slice(0, 90)}...` : message,
            customerName: finalCustomer,
            customerEmail,
            orderId: finalOrderId,
            chatKey,
            createdAt: new Date().toISOString(),
            read: false,
        });

        localStorage.setItem(
            "shopkartNotifications",
            JSON.stringify(notifs.slice(0, 100))
        );
    } catch {
        // ignore
    }

    // Dispatch global events for real-time admin response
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
 * Subscribe to real-time chat updates for a specific key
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
            const updated = getChatMessages(chatKey);
            onUpdate(updated, event.data.message);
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
 * Subscribe to all chat updates (used by Admin Dashboard and notification badges)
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
 * Intelligent ShopKart AI reply generator
 */
export function getShopKartAiReply(messageText, context = {}) {
    const text = String(messageText || "").toLowerCase().trim();
    const order = context.order || null;
    const orderId = context.orderId || order?.orderId || "";

    // 1. Human / Admin request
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

    // 2. Order Tracking / Location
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

    // 3. Delivery date / Expected arrival
    if (text.includes("when") || text.includes("deliver") || text.includes("arrive") || text.includes("time")) {
        if (order) {
            const est = order.estimatedDelivery || order.expectedDelivery || "within 2-4 business days";
            return {
                message: `Expected delivery for Order #${orderId} is ${est}. Our courier partner will deliver to your saved address.`,
            };
        }
        return {
            message:
                "Standard deliveries typically take 2-4 business days. For express shipments, delivery is within 24-48 hours.",
        };
    }

    // 4. Cancellation
    if (text.includes("cancel")) {
        if (order) {
            const status = String(order.status || "").toLowerCase();
            const canCancel = ["placed", "confirmed", "processing"].includes(status);
            return {
                message: canCancel
                    ? `You can cancel Order #${orderId} directly from the Order Details / Tracking page under 'Quick Actions → Cancel Order'.`
                    : `Order #${orderId} has already been dispatched. You can refuse delivery at your doorstep or initiate an easy return once delivered.`,
            };
        }
        return {
            message:
                "Orders can be cancelled before they leave the main distribution hub. Open your order in Account → Orders to view cancellation options.",
        };
    }

    // 5. Return & Replacement
    if (text.includes("return") || text.includes("replace") || text.includes("replacement")) {
        return {
            message:
                "ShopKart offers an easy 7-day hassle-free return and replacement policy for eligible items. Open your order from the Account page to initiate a return or replacement.",
        };
    }

    // 6. Refund
    if (text.includes("refund")) {
        return {
            message:
                "Refunds are credited to the original payment source (UPI/Card/Net Banking) within 3-5 business days after product pickup and quality check.",
        };
    }

    // 7. Payment / COD / Invoice
    if (text.includes("pay") || text.includes("payment") || text.includes("cod") || text.includes("upi")) {
        return {
            message:
                "We accept UPI (GPay, PhonePe, Paytm), Credit/Debit Cards, Net Banking, and Cash on Delivery (COD). All online payments are secured via 256-bit SSL encryption.",
        };
    }

    if (text.includes("invoice") || text.includes("bill") || text.includes("receipt")) {
        return {
            message:
                "You can download your official GST invoice in PDF format anytime from your Order Tracking page under 'Quick Actions → Download Invoice'.",
        };
    }

    // 8. Greeting
    if (/^(hi|hello|hey|greetings|good morning|good evening)/i.test(text)) {
        return {
            message:
                "Hello! Welcome to ShopKart Customer Service. How can I help you today? You can ask about your orders, tracking, refunds, or request to connect with a live Admin.",
        };
    }

    // 9. Default Fallback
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

    // 1. Primary general live chat thread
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

    // 2. Scan localStorage for any existing order chats or ticket chats belonging to this customer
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

    // 3. Ensure order threads exist for any known orders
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

/**
 * Get total chat message count from a customer across all threads
 */
export function getCustomerChatCount(customer = {}) {
    const threads = getCustomerChatThreads(customer);
    return threads.reduce((total, thread) => total + (thread.messages?.length || 0), 0);
}
