import { useState, useEffect, useRef, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import API_BASE_URL from "../../config/api";
import {
    Headphones,
    MessageSquare,
    Send,
    CheckCircle2,
    Search,
    Phone,
    Mail,
    ExternalLink,
    MessageCircle,
    AlertCircle,
    ShoppingBag,
    Sparkles,
} from "lucide-react";

import {
    getChatMessages,
    sendAdminMessage,
    sendSystemOrAiMessage,
    subscribeToAllChats,
    subscribeToChat,
    playChatChime,
    startChatPolling,
    stopChatPolling,
    startAdminQueuePolling,
} from "../../services/customerServiceChat";

import "./AdminSupport.css";

// Helper: Safely read and parse array from localStorage
function readStorageArray(key) {
    try {
        const val = JSON.parse(localStorage.getItem(key) || "[]");
        return Array.isArray(val) ? val : [];
    } catch {
        return [];
    }
}

// Helper: Format timestamp
function formatTimeAgo(dateString) {
    if (!dateString) return "Just now";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "Recently";

    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return "Just now";
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
}

function formatMessageTime(dateString) {
    if (!dateString) return "";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function AdminSupport() {
    const [searchParams] = useSearchParams();
    const urlChatKey = searchParams.get("chatKey");
    const urlTicketId = searchParams.get("ticketId");

    const [threads, setThreads] = useState([]);
    const [selectedThreadKey, setSelectedThreadKey] = useState(urlChatKey || null);
    const [activeMessages, setActiveMessages] = useState([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("all"); // all, waiting, progress, resolved
    const [replyText, setReplyText] = useState("");
    const [isSendingReply, setIsSendingReply] = useState(false);
    const [replyError, setReplyError] = useState("");
    const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);
    const [whatsappMsgText, setWhatsappMsgText] = useState("");
    const [whatsappSending, setWhatsappSending] = useState(false);
    const [whatsappAlert, setWhatsappAlert] = useState(null);

    const messagesEndRef = useRef(null);
    const textareaRef = useRef(null);

    // ========================================================
    // LOAD AND UNIFY ALL CHAT THREADS & SUPPORT REQUESTS
    // ========================================================
    const loadAllThreads = () => {
        const orders = readStorageArray("shopkartOrders");
        const customers = readStorageArray("shopkartCustomers");
        const supportRequests = readStorageArray("shopkartSupportRequests");

        const threadsMap = new Map();

        // 1. Process explicit support requests from customers
        supportRequests.forEach((req, idx) => {
            const chatKey = req.chatKey || (req.orderId ? `shopkartCustomerChats_${req.orderId}` : `shopkartCustomerChats_general_${(req.customerEmail || `req_${idx}`).replace(/[^a-z0-9]/g, "_")}`);
            const messages = getChatMessages(chatKey);

            // Find matching order if any
            const matchedOrder = orders.find(
                (o) => String(o.orderId || o.id || o._id) === String(req.orderId)
            );

            // Find matching customer
            const matchedCustomer = customers.find(
                (c) =>
                    (req.customerEmail && String(c.email || "").toLowerCase() === req.customerEmail.toLowerCase()) ||
                    (req.customerName && String(c.name || "").toLowerCase() === req.customerName.toLowerCase())
            );

            const lastMsg = messages.length > 0 ? messages[messages.length - 1] : null;

            threadsMap.set(chatKey, {
                key: chatKey,
                id: req.id || `req-${idx}`,
                ticketId: req.id || (req.subject ? req.subject.slice(0, 12) : `T-${idx + 1}`),
                orderId: req.orderId || "",
                customerName: req.customerName || matchedCustomer?.name || matchedOrder?.customerName || "Customer",
                customerEmail: req.customerEmail || matchedCustomer?.email || matchedOrder?.customerEmail || "",
                customerPhone: matchedCustomer?.phone || matchedOrder?.phone || matchedOrder?.customerPhone || "",
                subject: req.subject || (req.orderId ? `Order #${req.orderId} Inquiry` : "Live Support Chat"),
                status: req.status || "Waiting for Admin",
                source: req.orderId ? "Order Support" : "Support Ticket",
                messages,
                lastMessage: lastMsg || { text: req.message || "Customer requested live support", timestamp: req.createdAt },
                updatedAt: lastMsg?.timestamp || req.createdAt || new Date().toISOString(),
                unread: !req.adminRead || messages.some((m) => m.sender === "customer" && !m.adminRead),
                order: matchedOrder,
            });
        });

        // 2. Scan localStorage for any other customer chat keys
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                if (!key) continue;

                if (key.startsWith("shopkartCustomerChats_") || key.startsWith("shopkartSupportChats_")) {
                    if (threadsMap.has(key)) continue;

                    const messages = getChatMessages(key);
                    if (messages.length === 0) continue;

                    const lastMsg = messages[messages.length - 1];

                    // Extract potential order ID from key
                    let orderId = "";
                    let isTicket = false;
                    if (key.startsWith("shopkartSupportChats_")) {
                        isTicket = true;
                        const remainder = key.replace("shopkartSupportChats_", "");
                        const sepIdx = remainder.lastIndexOf("_");
                        orderId = sepIdx >= 0 ? remainder.slice(sepIdx + 1) : "";
                    } else {
                        const remainder = key.replace("shopkartCustomerChats_", "");
                        if (!remainder.startsWith("general")) {
                            orderId = remainder;
                        }
                    }

                    const matchedOrder = orderId && orderId !== "general"
                        ? orders.find((o) => String(o.orderId || o.id || o._id) === String(orderId))
                        : null;

                    const customerName =
                        messages.find((m) => m.customerName)?.customerName ||
                        matchedOrder?.customerName ||
                        "Customer";
                    const customerEmail =
                        messages.find((m) => m.customerEmail)?.customerEmail ||
                        matchedOrder?.customerEmail ||
                        "";

                    const matchedCustomer = customers.find(
                        (c) =>
                            (customerEmail && String(c.email || "").toLowerCase() === customerEmail.toLowerCase()) ||
                            (customerName && String(c.name || "").toLowerCase() === customerName.toLowerCase())
                    );

                    const hasAdminReply = messages.some((m) => m.sender === "admin" || m.sender === "support");

                    threadsMap.set(key, {
                        key,
                        id: `chat-${key}`,
                        ticketId: isTicket ? "Ticket" : (orderId ? `Order #${orderId}` : "Live Chat"),
                        orderId: orderId === "general" ? "" : orderId,
                        customerName,
                        customerEmail,
                        customerPhone: matchedCustomer?.phone || matchedOrder?.phone || "",
                        subject: orderId ? `Order #${orderId} Chat` : "Customer Live Chat",
                        status: hasAdminReply ? "In Progress" : "Waiting for Admin",
                        source: isTicket ? "Support Ticket" : (orderId ? "Order Support" : "Live Chat"),
                        messages,
                        lastMessage: lastMsg,
                        updatedAt: lastMsg?.timestamp || new Date().toISOString(),
                        unread: messages.some((m) => m.sender === "customer"),
                        order: matchedOrder,
                    });
                }
            }
        } catch (e) {
            console.error("Error reading chat keys from localStorage:", e);
        }

        // If URL specified a chatKey not yet present in threadsMap, add a stub
        if (urlChatKey && !threadsMap.has(urlChatKey)) {
            const msgs = getChatMessages(urlChatKey);
            threadsMap.set(urlChatKey, {
                key: urlChatKey,
                id: `chat-${urlChatKey}`,
                ticketId: urlTicketId || "Support Chat",
                orderId: "",
                customerName: msgs.find((m) => m.customerName)?.customerName || "Customer",
                customerEmail: msgs.find((m) => m.customerEmail)?.customerEmail || "",
                customerPhone: "",
                subject: "Customer Live Chat",
                status: "Waiting for Admin",
                source: "Live Chat",
                messages: msgs,
                lastMessage: msgs[msgs.length - 1] || null,
                updatedAt: new Date().toISOString(),
                unread: false,
                order: null,
            });
        }

        const sorted = Array.from(threadsMap.values()).sort(
            (a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)
        );

        setThreads(sorted);

        // Keep current selected thread active, prioritize URL parameter, or default to first
        setSelectedThreadKey((prevKey) => {
            if (urlChatKey && threadsMap.has(urlChatKey)) {
                return urlChatKey;
            }
            if (urlTicketId) {
                const found = sorted.find((t) => t.ticketId === urlTicketId || t.id === urlTicketId);
                if (found) return found.key;
            }
            if (prevKey && threadsMap.has(prevKey)) {
                return prevKey;
            }
            return sorted.length > 0 ? sorted[0].key : null;
        });
    };

    // Initial load and global listeners
    useEffect(() => {
        const syncBackendAndLoad = () => {
            const adminToken = localStorage.getItem("shopkartAdminToken") || localStorage.getItem("shopkartToken");
            if (adminToken) {
                fetch(`${API_BASE_URL}/api/support/tickets`, {
                    headers: { Authorization: `Bearer ${adminToken}` },
                })
                    .then((r) => (r.ok ? r.json() : null))
                    .then((data) => {
                        if (data && Array.isArray(data.tickets)) {
                            const requests = readStorageArray("shopkartSupportRequests");
                            const reqMap = new Map();
                            requests.forEach((r) => reqMap.set(String(r.ticketId || r.id), r));

                            data.tickets.forEach((bt) => {
                                const id = String(bt.ticketId || bt.id);
                                const existing = reqMap.get(id);
                                reqMap.set(id, {
                                    ...existing,
                                    id,
                                    ticketId: id,
                                    chatKey: bt.chatKey,
                                    orderId: bt.orderId,
                                    customerName: bt.customerName,
                                    customerEmail: bt.customerEmail,
                                    subject: bt.subject,
                                    category: bt.category,
                                    message: bt.lastMessage || bt.description,
                                    status: bt.status,
                                    priority: bt.priority,
                                    createdAt: bt.createdAt,
                                    adminRead: existing?.adminRead !== undefined ? existing.adminRead : (bt.unreadCountAdmin === 0),
                                });

                                // Sync message history to chatKey if backend has messages
                                if (Array.isArray(bt.messages) && bt.messages.length > 0 && bt.chatKey) {
                                    const localMsgs = getChatMessages(bt.chatKey);
                                    if (bt.messages.length > localMsgs.length) {
                                        localStorage.setItem(bt.chatKey, JSON.stringify(bt.messages));
                                    }
                                }
                            });

                            localStorage.setItem(
                                "shopkartSupportRequests",
                                JSON.stringify(Array.from(reqMap.values()))
                            );
                        }
                        loadAllThreads();
                    })
                    .catch(() => {
                        loadAllThreads();
                    });
            } else {
                loadAllThreads();
            }
        };

        syncBackendAndLoad();

        const handleUpdate = () => {
            loadAllThreads();
        };

        const unsubscribe = subscribeToAllChats(() => {
            loadAllThreads();
        });

        // Real-time synchronization polling for incoming tickets and threads
        const stopQueuePolling = startAdminQueuePolling(loadAllThreads, 3500);

        window.addEventListener("shopkart-support-requests-updated", handleUpdate);
        window.addEventListener("shopkartSupportChatUpdated", handleUpdate);
        window.addEventListener("storage", handleUpdate);

        return () => {
            unsubscribe();
            stopQueuePolling();
            window.removeEventListener("shopkart-support-requests-updated", handleUpdate);
            window.removeEventListener("shopkartSupportChatUpdated", handleUpdate);
            window.removeEventListener("storage", handleUpdate);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Subscribe to active thread messages
    useEffect(() => {
        const timer = setTimeout(() => {
            if (!selectedThreadKey) {
                setActiveMessages([]);
                return;
            }
            const initial = getChatMessages(selectedThreadKey);
            setActiveMessages(initial);
        }, 0);

        // Mark adminRead in support requests
        try {
            const requests = readStorageArray("shopkartSupportRequests");
            let changed = false;
            requests.forEach((r) => {
                if (r.chatKey === selectedThreadKey && !r.adminRead) {
                    r.adminRead = true;
                    changed = true;
                }
            });
            if (changed) {
                localStorage.setItem("shopkartSupportRequests", JSON.stringify(requests));
                window.dispatchEvent(new Event("shopkart-support-requests-updated"));
            }
        } catch {
            // ignore
        }

        const unsubscribe = subscribeToChat(selectedThreadKey, (updated, newMsg) => {
            setActiveMessages(updated);
            if (newMsg && newMsg.sender === "customer") {
                playChatChime("message");
            }
        });

        // Active background polling of MongoDB for current selected conversation
        const stopChatPoll = startChatPolling(selectedThreadKey, (updated, newMsg) => {
            setActiveMessages(updated);
            if (newMsg && newMsg.sender === "customer") {
                playChatChime("message");
            }
        }, 2500);

        return () => {
            clearTimeout(timer);
            unsubscribe();
            stopChatPoll();
            stopChatPolling(selectedThreadKey);
        };
    }, [selectedThreadKey]);

    // Scroll to bottom on message change
    useEffect(() => {
        if (messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [activeMessages]);

    // Current selected thread object
    const currentThread = useMemo(() => {
        return threads.find((t) => t.key === selectedThreadKey) || null;
    }, [threads, selectedThreadKey]);

    // Filter threads
    const filteredThreads = useMemo(() => {
        return threads.filter((t) => {
            // Status filter
            if (statusFilter === "waiting" && t.status !== "Waiting for Admin") return false;
            if (statusFilter === "progress" && t.status !== "In Progress") return false;
            if (statusFilter === "resolved" && t.status !== "Resolved") return false;

            // Search query
            if (searchQuery.trim()) {
                const query = searchQuery.toLowerCase();
                const matchName = String(t.customerName || "").toLowerCase().includes(query);
                const matchEmail = String(t.customerEmail || "").toLowerCase().includes(query);
                const matchOrder = String(t.orderId || "").toLowerCase().includes(query);
                const matchTicket = String(t.ticketId || "").toLowerCase().includes(query);
                const matchSnippet = String(t.lastMessage?.text || "").toLowerCase().includes(query);
                return matchName || matchEmail || matchOrder || matchTicket || matchSnippet;
            }

            return true;
        });
    }, [threads, statusFilter, searchQuery]);

    // Quick Stats
    const stats = useMemo(() => {
        const total = threads.length;
        const waiting = threads.filter((t) => t.status === "Waiting for Admin").length;
        const inProgress = threads.filter((t) => t.status === "In Progress").length;
        const resolved = threads.filter((t) => t.status === "Resolved").length;
        return { total, waiting, inProgress, resolved };
    }, [threads]);

    // ========================================================
    // ACTION: SEND ADMIN MESSAGE
    // ========================================================
    const handleSendReply = (textToSend = null) => {
        const text = (textToSend !== null ? textToSend : replyText).trim();
        if (!text || !selectedThreadKey || isSendingReply) return;

        setIsSendingReply(true);
        setReplyError("");

        try {
            const newMsg = sendAdminMessage({
                chatKey: selectedThreadKey,
                message: text,
                adminName: "ShopKart Support Executive",
            });

            if (newMsg) {
                if (textToSend === null) setReplyText("");
                setActiveMessages((prev) => {
                    if (prev.some((m) => m.id === newMsg.id)) return prev;
                    return [...prev, newMsg];
                });
                playChatChime("admin");
            } else {
                setReplyError("Failed to deliver message. Draft preserved.");
            }

            // Update status to "In Progress" in requests
            try {
                const requests = readStorageArray("shopkartSupportRequests");
                let found = false;
                requests.forEach((r) => {
                    if (r.chatKey === selectedThreadKey) {
                        if (r.status === "Waiting for Admin") {
                            r.status = "In Progress";
                        }
                        r.adminRead = true;
                        found = true;
                    }
                });
                if (found) {
                    localStorage.setItem("shopkartSupportRequests", JSON.stringify(requests));
                    window.dispatchEvent(new Event("shopkart-support-requests-updated"));
                }
            } catch {
                // ignore
            }

            loadAllThreads();
        } catch (err) {
            console.error("Admin send reply error:", err);
            setReplyError("Error delivering reply. Draft preserved.");
        } finally {
            setIsSendingReply(false);
        }
    };

    // ========================================================
    // ACTION: UPDATE STATUS
    // ========================================================
    const handleStatusChange = (newStatus) => {
        if (!selectedThreadKey) return;

        try {
            const requests = readStorageArray("shopkartSupportRequests");
            let found = false;
            requests.forEach((r) => {
                if (r.chatKey === selectedThreadKey) {
                    r.status = newStatus;
                    found = true;
                }
            });

            if (found) {
                localStorage.setItem("shopkartSupportRequests", JSON.stringify(requests));
            } else {
                // If not in requests, add a stub record
                requests.unshift({
                    id: currentThread?.ticketId || `SUP-${Date.now()}`,
                    chatKey: selectedThreadKey,
                    orderId: currentThread?.orderId || "",
                    customerName: currentThread?.customerName || "Customer",
                    customerEmail: currentThread?.customerEmail || "",
                    subject: currentThread?.subject || "Live Support",
                    status: newStatus,
                    createdAt: new Date().toISOString(),
                    adminRead: true,
                });
                localStorage.setItem("shopkartSupportRequests", JSON.stringify(requests));
            }

            if (newStatus === "Resolved") {
                sendSystemOrAiMessage({
                    chatKey: selectedThreadKey,
                    message: "✅ This support inquiry has been marked as Resolved by ShopKart Admin.",
                    sender: "system",
                });
            }

            window.dispatchEvent(new Event("shopkart-support-requests-updated"));
            loadAllThreads();
        } catch (e) {
            console.error("Error changing status:", e);
        }
    };

    // ========================================================
    // ACTION: DIRECT WHATSAPP ASSIST
    // ========================================================
    const handleOpenWhatsAppModal = () => {
        if (!currentThread) return;
        const orderId = currentThread.orderId || "";
        const defaultMsg = `Hello ${currentThread.customerName || "Customer"}! This is ShopKart Support regarding ${
            orderId ? `your Order #${orderId}` : "your support request"
        }. How can we assist you today?`;

        setWhatsappMsgText(defaultMsg);
        setWhatsappAlert(null);
        setWhatsappModalOpen(true);
    };

    const handleSendDirectWhatsApp = async () => {
        if (!currentThread?.customerPhone) {
            setWhatsappAlert({ type: "error", message: "Customer does not have a registered phone number." });
            return;
        }

        setWhatsappSending(true);
        setWhatsappAlert(null);

        try {
            const response = await fetch(`${API_BASE_URL}/api/whatsapp/test-message`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    phoneNumber: currentThread.customerPhone,
                    message: whatsappMsgText,
                }),
            });

            const data = await response.json();

            if (response.ok && data.success) {
                setWhatsappAlert({ type: "success", message: "WhatsApp message delivered to customer successfully!" });

                // Add note in chat
                sendSystemOrAiMessage({
                    chatKey: selectedThreadKey,
                    message: `📲 Admin sent WhatsApp update to ${currentThread.customerPhone}: "${whatsappMsgText}"`,
                    sender: "system",
                });

                window.setTimeout(() => {
                    setWhatsappModalOpen(false);
                }, 1800);
            } else {
                // If backend WhatsApp is offline, fallback to wa.me browser link
                const cleanPhone = String(currentThread.customerPhone).replace(/\D/g, "");
                const waNumber = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
                const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(whatsappMsgText)}`;
                window.open(waUrl, "_blank");

                setWhatsappAlert({
                    type: "info",
                    message: "WhatsApp server session offline. Opened WhatsApp Web link in new tab for direct reply.",
                });

                window.setTimeout(() => {
                    setWhatsappModalOpen(false);
                }, 2200);
            }
        } catch {
            // Fallback to wa.me link
            const cleanPhone = String(currentThread.customerPhone).replace(/\D/g, "");
            const waNumber = cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone;
            const waUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(whatsappMsgText)}`;
            window.open(waUrl, "_blank");

            setWhatsappAlert({
                type: "info",
                message: "Opened direct WhatsApp chat in browser.",
            });

            window.setTimeout(() => {
                setWhatsappModalOpen(false);
            }, 2000);
        } finally {
            setWhatsappSending(false);
        }
    };

    // Quick Reply Templates
    const quickReplies = [
        "Hello! I am here to assist you.",
        "Your order has been verified and is on the way!",
        "Your replacement/refund request has been approved.",
        "Could you please share your order number or item details?",
        "Thank you for contacting ShopKart Support! Have a great day.",
    ];

    return (
        <div className="admin-support-page">
            {/* ========================================================
                PAGE HEADER
            ======================================================== */}
            <div className="admin-support-header">
                <div className="admin-support-title-group">
                    <h1>
                        <Headphones size={26} color="#2563eb" />
                        Customer Support Desk
                    </h1>
                    <p>
                        Real-time customer live chat assistance, ticket management & WhatsApp resolution portal
                    </p>
                </div>

                <div className="admin-support-header-stats">
                    <button
                        type="button"
                        className={`support-stat-pill ${statusFilter === "all" ? "active" : ""}`}
                        onClick={() => setStatusFilter("all")}
                    >
                        <span>All Inquiries</span>
                        <span className="count">{stats.total}</span>
                    </button>
                    <button
                        type="button"
                        className={`support-stat-pill urgent ${statusFilter === "waiting" ? "active" : ""}`}
                        onClick={() => setStatusFilter("waiting")}
                    >
                        <span>Waiting for Admin</span>
                        <span className="count">{stats.waiting}</span>
                    </button>
                    <button
                        type="button"
                        className={`support-stat-pill ${statusFilter === "progress" ? "active" : ""}`}
                        onClick={() => setStatusFilter("progress")}
                    >
                        <span>In Progress</span>
                        <span className="count">{stats.inProgress}</span>
                    </button>
                    <button
                        type="button"
                        className={`support-stat-pill success ${statusFilter === "resolved" ? "active" : ""}`}
                        onClick={() => setStatusFilter("resolved")}
                    >
                        <span>Resolved</span>
                        <span className="count">{stats.resolved}</span>
                    </button>
                </div>
            </div>

            {/* ========================================================
                DESK TWO-COLUMN CANVAS
            ======================================================== */}
            <div className="admin-support-desk">
                {/* ---------------- LEFT: THREADS LIST ---------------- */}
                <div className="support-threads-panel">
                    <div className="support-threads-search-bar">
                        <div className="support-search-input-wrap">
                            <Search size={16} />
                            <input
                                type="text"
                                className="support-search-input"
                                placeholder="Search by customer, order, message..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                        </div>

                        <div className="support-filter-tabs">
                            <button
                                type="button"
                                className={`support-tab-btn ${statusFilter === "all" ? "active" : ""}`}
                                onClick={() => setStatusFilter("all")}
                            >
                                All ({stats.total})
                            </button>
                            <button
                                type="button"
                                className={`support-tab-btn ${statusFilter === "waiting" ? "active" : ""}`}
                                onClick={() => setStatusFilter("waiting")}
                            >
                                Pending ({stats.waiting})
                            </button>
                            <button
                                type="button"
                                className={`support-tab-btn ${statusFilter === "progress" ? "active" : ""}`}
                                onClick={() => setStatusFilter("progress")}
                            >
                                Active ({stats.inProgress})
                            </button>
                            <button
                                type="button"
                                className={`support-tab-btn ${statusFilter === "resolved" ? "active" : ""}`}
                                onClick={() => setStatusFilter("resolved")}
                            >
                                Closed ({stats.resolved})
                            </button>
                        </div>
                    </div>

                    <div className="support-threads-list">
                        {filteredThreads.length === 0 ? (
                            <div className="support-empty-state">
                                <MessageSquare size={36} />
                                <h3>No Inquiries Found</h3>
                                <p>There are no customer conversations matching your filter.</p>
                            </div>
                        ) : (
                            filteredThreads.map((thread) => {
                                const isSelected = thread.key === selectedThreadKey;
                                const isWaiting = thread.status === "Waiting for Admin";
                                const isResolved = thread.status === "Resolved";

                                return (
                                    <div
                                        key={thread.key}
                                        className={`support-thread-card ${isSelected ? "selected" : ""}`}
                                        onClick={() => setSelectedThreadKey(thread.key)}
                                    >
                                        <div className="thread-card-top">
                                            <div className="thread-customer-name">
                                                {thread.unread && <span className="thread-unread-dot" />}
                                                <span>{thread.customerName}</span>
                                            </div>
                                            <span className="thread-time">
                                                {formatTimeAgo(thread.updatedAt)}
                                            </span>
                                        </div>

                                        <div className="thread-card-meta">
                                            <span
                                                className={`thread-badge ${
                                                    thread.source === "Live Chat"
                                                        ? "source-live"
                                                        : thread.source === "Order Support"
                                                        ? "source-order"
                                                        : "source-ticket"
                                                }`}
                                            >
                                                {thread.orderId ? `Order #${thread.orderId}` : thread.source}
                                            </span>

                                            <span
                                                className={`thread-status-pill ${
                                                    isWaiting ? "waiting" : isResolved ? "resolved" : "progress"
                                                }`}
                                            >
                                                {thread.status}
                                            </span>
                                        </div>

                                        <p className="thread-snippet">
                                            {thread.lastMessage?.text || "No message preview"}
                                        </p>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* ---------------- RIGHT: CONVERSATION CANVAS ---------------- */}
                <div className="support-canvas-panel">
                    {!currentThread ? (
                        <div className="support-empty-state">
                            <Headphones size={48} />
                            <h3>Select a Customer Conversation</h3>
                            <p>Choose an inquiry from the left to view the live chat thread and respond.</p>
                        </div>
                    ) : (
                        <>
                            {/* Header */}
                            <div className="support-canvas-header">
                                <div className="canvas-customer-info">
                                    <div className="canvas-customer-avatar">
                                        {(currentThread.customerName || "C").charAt(0).toUpperCase()}
                                    </div>
                                    <div className="canvas-customer-text">
                                        <h2>
                                            {currentThread.customerName}
                                            <span
                                                style={{
                                                    fontSize: "12px",
                                                    fontWeight: 600,
                                                    color: "#64748b",
                                                }}
                                            >
                                                ({currentThread.ticketId})
                                            </span>
                                        </h2>
                                        <p>
                                            {currentThread.customerEmail && (
                                                <span>
                                                    <Mail size={13} /> {currentThread.customerEmail}
                                                </span>
                                            )}
                                            {currentThread.customerPhone && (
                                                <span>
                                                    <Phone size={13} /> +91 {currentThread.customerPhone}
                                                </span>
                                            )}
                                        </p>
                                    </div>
                                </div>

                                <div className="canvas-header-actions">
                                    {/* Direct WhatsApp Assist Button */}
                                    {currentThread.customerPhone && (
                                        <button
                                            type="button"
                                            className="whatsapp-assist-btn"
                                            onClick={handleOpenWhatsAppModal}
                                            title="Send WhatsApp message directly to customer"
                                        >
                                            <MessageCircle size={16} />
                                            WhatsApp Assist
                                        </button>
                                    )}

                                    {/* Status Selector */}
                                    <select
                                        className="canvas-status-select"
                                        value={currentThread.status}
                                        onChange={(e) => handleStatusChange(e.target.value)}
                                    >
                                        <option value="Waiting for Admin">Waiting for Admin</option>
                                        <option value="In Progress">In Progress</option>
                                        <option value="Resolved">Resolved</option>
                                    </select>
                                </div>
                            </div>

                            {/* Order Context Banner (if tied to order) */}
                            {currentThread.orderId && (
                                <div className="support-order-banner">
                                    <div className="order-banner-left">
                                        <ShoppingBag size={16} color="#2563eb" />
                                        <span>
                                            Linked Order: <strong>#{currentThread.orderId}</strong>
                                        </span>
                                        {currentThread.order?.totalAmount && (
                                            <span className="order-badge-pill">
                                                ₹{Number(currentThread.order.totalAmount).toLocaleString("en-IN")}
                                            </span>
                                        )}
                                        {currentThread.order?.orderStatus && (
                                            <span className="order-badge-pill">
                                                Status: {currentThread.order.orderStatus}
                                            </span>
                                        )}
                                    </div>

                                    <Link
                                        to={`/admin/orders/${currentThread.orderId}`}
                                        style={{
                                            color: "#2563eb",
                                            fontWeight: 700,
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "4px",
                                            textDecoration: "none",
                                            fontSize: "12px",
                                        }}
                                    >
                                        View Full Order <ExternalLink size={13} />
                                    </Link>
                                </div>
                            )}

                            {/* Message Feed */}
                            <div className="support-chat-feed">
                                {activeMessages.length === 0 ? (
                                    <div className="support-empty-state">
                                        <Sparkles size={32} />
                                        <h3>Conversation Ready</h3>
                                        <p>Send a message below to connect with {currentThread.customerName}.</p>
                                    </div>
                                ) : (
                                    activeMessages.map((msg, index) => {
                                        const isCustomer = msg.sender === "customer";
                                        const isAdmin = msg.sender === "admin" || msg.sender === "support";
                                        const isAi = msg.sender === "ai";
                                        const isSystem = msg.sender === "system";

                                        let typeClass = "customer";
                                        if (isAdmin) typeClass = "admin";
                                        else if (isAi) typeClass = "ai";
                                        else if (isSystem) typeClass = "system";

                                        return (
                                            <div key={msg.id || index} className={`chat-bubble-wrap ${typeClass}`}>
                                                <div className="chat-sender-label">
                                                    {isCustomer && (msg.customerName || currentThread.customerName)}
                                                    {isAdmin && (msg.adminName || "ShopKart Support")}
                                                    {isAi && "🤖 ShopKart Assistant"}
                                                    {isSystem && "System Notice"}
                                                </div>

                                                <div className="chat-bubble">
                                                    {msg.text || msg.message}
                                                    <span className="chat-bubble-time">
                                                        {formatMessageTime(msg.timestamp)}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                                <div ref={messagesEndRef} />
                            </div>

                            {/* Quick Replies Bar */}
                            <div className="support-quick-replies">
                                <span style={{ fontSize: "11px", fontWeight: 700, color: "#94a3b8", flexShrink: 0 }}>
                                    QUICK REPLIES:
                                </span>
                                {quickReplies.map((qr, idx) => (
                                    <button
                                        key={idx}
                                        type="button"
                                        className="quick-reply-btn"
                                        onClick={() => handleSendReply(qr)}
                                    >
                                        {qr}
                                    </button>
                                ))}
                            </div>

                            {/* Reply Error Banner */}
                            {replyError && (
                                <div style={{ padding: "8px 14px", background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: "8px", fontSize: "13px", margin: "0 16px 8px 16px", display: "flex", alignItems: "center", gap: "8px" }}>
                                    <AlertCircle size={15} />
                                    <span>{replyError}</span>
                                </div>
                            )}

                            {/* Reply Input Bar */}
                            <div className="support-chat-input-area">
                                <textarea
                                    ref={textareaRef}
                                    className="support-textarea"
                                    placeholder={`Reply to ${currentThread.customerName}... (Press Enter to send, Shift+Enter for newline)`}
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    disabled={isSendingReply}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" && !e.shiftKey) {
                                            e.preventDefault();
                                            handleSendReply();
                                        }
                                    }}
                                />

                                <button
                                    type="button"
                                    className="support-send-btn"
                                    disabled={!replyText.trim() || isSendingReply}
                                    onClick={() => handleSendReply()}
                                >
                                    <Send size={16} />
                                    {isSendingReply ? "Sending..." : "Send Reply"}
                                </button>

                                {currentThread.status !== "Resolved" && (
                                    <button
                                        type="button"
                                        className="support-resolve-btn"
                                        onClick={() => handleStatusChange("Resolved")}
                                        title="Mark this inquiry as resolved"
                                    >
                                        <CheckCircle2 size={16} />
                                        Resolve
                                    </button>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* ========================================================
                WHATSAPP ASSIST MODAL
            ======================================================== */}
            {whatsappModalOpen && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(15, 23, 42, 0.6)",
                        backdropFilter: "blur(4px)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 9999,
                        padding: "20px",
                    }}
                    onClick={() => setWhatsappModalOpen(false)}
                >
                    <div
                        style={{
                            background: "#ffffff",
                            borderRadius: "16px",
                            maxWidth: "500px",
                            width: "100%",
                            padding: "24px",
                            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.2)",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "10px",
                                marginBottom: "16px",
                            }}
                        >
                            <div
                                style={{
                                    width: "36px",
                                    height: "36px",
                                    borderRadius: "10px",
                                    background: "#25d366",
                                    color: "#ffffff",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                }}
                            >
                                <MessageCircle size={20} />
                            </div>
                            <div>
                                <h3 style={{ margin: 0, fontSize: "17px", color: "#1e293b" }}>
                                    Direct WhatsApp Support
                                </h3>
                                <p style={{ margin: 0, fontSize: "12px", color: "#64748b" }}>
                                    Deliver WhatsApp message to +91 {currentThread?.customerPhone}
                                </p>
                            </div>
                        </div>

                        {whatsappAlert && (
                            <div
                                style={{
                                    padding: "10px 14px",
                                    borderRadius: "8px",
                                    marginBottom: "14px",
                                    fontSize: "13px",
                                    background:
                                        whatsappAlert.type === "success"
                                            ? "#ecfdf5"
                                            : whatsappAlert.type === "info"
                                            ? "#eff6ff"
                                            : "#fef2f2",
                                    color:
                                        whatsappAlert.type === "success"
                                            ? "#065f46"
                                            : whatsappAlert.type === "info"
                                            ? "#1e40af"
                                            : "#991b1b",
                                }}
                            >
                                {whatsappAlert.message}
                            </div>
                        )}

                        <div style={{ marginBottom: "16px" }}>
                            <label
                                style={{
                                    display: "block",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                    color: "#475569",
                                    marginBottom: "6px",
                                }}
                            >
                                WhatsApp Message:
                            </label>
                            <textarea
                                style={{
                                    width: "100%",
                                    minHeight: "110px",
                                    padding: "10px 12px",
                                    borderRadius: "10px",
                                    border: "1px solid #cbd5e1",
                                    fontSize: "13.5px",
                                    fontFamily: "inherit",
                                    outline: "none",
                                    resize: "vertical",
                                }}
                                value={whatsappMsgText}
                                onChange={(e) => setWhatsappMsgText(e.target.value)}
                            />
                        </div>

                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                            <button
                                type="button"
                                style={{
                                    border: "1px solid #cbd5e1",
                                    background: "#ffffff",
                                    padding: "9px 16px",
                                    borderRadius: "8px",
                                    fontSize: "13px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                }}
                                onClick={() => setWhatsappModalOpen(false)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                style={{
                                    border: "none",
                                    background: "#25d366",
                                    color: "#ffffff",
                                    padding: "9px 18px",
                                    borderRadius: "8px",
                                    fontSize: "13px",
                                    fontWeight: 700,
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px",
                                }}
                                disabled={whatsappSending || !whatsappMsgText.trim()}
                                onClick={handleSendDirectWhatsApp}
                            >
                                {whatsappSending ? "Sending..." : "Send via WhatsApp"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminSupport;
