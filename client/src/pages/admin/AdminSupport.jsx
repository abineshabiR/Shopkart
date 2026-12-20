import { useState, useEffect, useRef, useMemo, useCallback } from "react";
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
    ArrowLeft,
    RefreshCw,
    RotateCw,
    Check,
    Clock,
} from "lucide-react";

import {
    getChatMessages,
    sendAdminMessage,
    sendSystemOrAiMessage,
    retrySupportMessage,
    fetchBackendTickets,
    fetchChatHistory,
    markChatAsRead,
    updateSupportTicketStatus,
    subscribeToRealtimeChat,
    subscribeToAdminSupportQueue,
    subscribeToChat,
    playChatChime,
    startAdminQueuePolling,
} from "../../services/customerServiceChat";
import { getRoleAuthToken, getSocketStatus, subscribeToSocketStatus } from "../../services/socketClient";

import "./AdminSupport.css";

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

function normalizeBackendTicket(bt) {
    if (!bt) return null;
    const chatKey = bt.chatKey || `shopkartSupportChats_${bt.ticketId}_${bt.orderId || "general"}`;
    const isTicket = String(bt.ticketId || "").startsWith("TICK-") || String(chatKey).startsWith("shopkartSupportChats_");
    const lastText = bt.lastMessage || bt.description || "";
    const updatedAt = bt.lastMessageAt || bt.updatedAt || bt.createdAt || new Date().toISOString();

    return {
        key: chatKey,
        id: String(bt._id || bt.ticketId || chatKey),
        ticketId: String(bt.ticketId || bt.id || "Chat"),
        orderId: bt.orderId || "",
        userId: bt.userId || null,
        customerName: bt.customerName || "Customer",
        customerEmail: bt.customerEmail || "",
        customerPhone: bt.customerPhone || "",
        subject: bt.subject || (bt.orderId ? `Order #${bt.orderId} Support` : "Customer Live Chat"),
        status: bt.status || "Open",
        source: isTicket ? "Support Ticket" : bt.orderId ? "Order Support" : "Live Chat",
        lastMessage: lastText ? { text: lastText, timestamp: updatedAt } : null,
        updatedAt,
        unreadCountAdmin: Number(bt.unreadCountAdmin || 0),
        unread: Number(bt.unreadCountAdmin || 0) > 0,
        messageCount: Number(bt.messageCount || 0),
    };
}

function AdminSupport() {
    const [searchParams] = useSearchParams();
    const urlChatKey = searchParams.get("chatKey");
    const urlTicketId = searchParams.get("ticketId");
    const urlSearch = searchParams.get("search") || "";

    const [threads, setThreads] = useState([]);
    const [loadingThreads, setLoadingThreads] = useState(true);
    const [threadsError, setThreadsError] = useState("");
    const [selectedThreadKey, setSelectedThreadKey] = useState(urlChatKey || null);
    const [mobileShowCanvas, setMobileShowCanvas] = useState(Boolean(urlChatKey || urlTicketId));

    const [activeMessages, setActiveMessages] = useState([]);
    const [loadingMessages, setLoadingMessages] = useState(false);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [hasMoreMessages, setHasMoreMessages] = useState(false);
    const [messagesError, setMessagesError] = useState("");

    const [searchQuery, setSearchQuery] = useState(urlSearch);
    const [statusFilter, setStatusFilter] = useState("all");
    const [replyText, setReplyText] = useState("");
    const [isSendingReply, setIsSendingReply] = useState(false);
    const [replyError, setReplyError] = useState("");
    const [socketStatus, setSocketStatus] = useState(() => getSocketStatus("admin"));

    const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);
    const [whatsappMsgText, setWhatsappMsgText] = useState("");
    const [whatsappSending, setWhatsappSending] = useState(false);
    const [whatsappAlert, setWhatsappAlert] = useState(null);

    const messagesEndRef = useRef(null);
    const textareaRef = useRef(null);
    const selectedThreadKeyRef = useRef(selectedThreadKey);
    const isMountedRef = useRef(true);
    const lastChimeMsgIdRef = useRef("");

    useEffect(() => {
        selectedThreadKeyRef.current = selectedThreadKey;
    }, [selectedThreadKey]);

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // Track socket status (4 states: connected, connecting, reconnecting, disconnected)
    useEffect(() => {
        const unsub = subscribeToSocketStatus(({ role, status }) => {
            if (role === "admin" && isMountedRef.current) {
                const next = typeof navigator !== "undefined" && !navigator.onLine ? "disconnected" : status;
                setSocketStatus(next);
                if (next === "connected") {
                    setThreadsError("");
                    setReplyError("");
                }
            }
        }, "admin");
        const onOnline = () => isMountedRef.current && setSocketStatus(getSocketStatus("admin"));
        const onOffline = () => isMountedRef.current && setSocketStatus("disconnected");
        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);
        return () => {
            unsub();
            window.removeEventListener("online", onOnline);
            window.removeEventListener("offline", onOffline);
        };
    }, []);

    // Load thread queue from MongoDB backend
    const loadThreadsFromBackend = useCallback(async (showSpinner = false) => {
        const adminToken = getRoleAuthToken("admin");
        if (!adminToken) {
            if (isMountedRef.current) {
                setLoadingThreads(false);
                setThreadsError("Admin authentication token missing. Please sign in to Admin Portal.");
            }
            return;
        }

        if (showSpinner && isMountedRef.current) {
            setLoadingThreads(true);
        }
        setThreadsError("");

        try {
            const backendTickets = await fetchBackendTickets({ role: "admin", limit: 150 });
            if (!isMountedRef.current) return;

            const normalized = backendTickets
                .map(normalizeBackendTicket)
                .filter(Boolean);

            if (urlChatKey && !normalized.some((t) => t.key === urlChatKey)) {
                normalized.unshift({
                    key: urlChatKey,
                    id: urlTicketId || `chat-${urlChatKey}`,
                    ticketId: urlTicketId || "Support Chat",
                    orderId: "",
                    customerName: "Customer",
                    customerEmail: "",
                    customerPhone: "",
                    subject: "Customer Live Chat",
                    status: "Waiting for Admin",
                    source: "Live Chat",
                    lastMessage: null,
                    updatedAt: new Date().toISOString(),
                    unreadCountAdmin: 0,
                    unread: false,
                });
            }

            normalized.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
            setThreads(normalized);

            setSelectedThreadKey((prevKey) => {
                if (urlChatKey && normalized.some((t) => t.key === urlChatKey)) {
                    return urlChatKey;
                }
                if (urlTicketId) {
                    const byTicket = normalized.find((t) => t.ticketId === urlTicketId || t.id === urlTicketId);
                    if (byTicket) return byTicket.key;
                }
                if (prevKey && normalized.some((t) => t.key === prevKey)) {
                    return prevKey;
                }
                return normalized.length > 0 ? normalized[0].key : null;
            });
        } catch {
            if (isMountedRef.current) {
                setThreadsError("Unable to load support inquiries from server.");
            }
        } finally {
            if (isMountedRef.current) {
                setLoadingThreads(false);
            }
        }
    }, [urlChatKey, urlTicketId]);

    // Merge incoming Socket.IO ticket update into threads list without re-fetching entire DB
    const upsertThreadSummary = useCallback((rawTicket, incomingMsg = null) => {
        const nextThread = normalizeBackendTicket(rawTicket);
        if (!nextThread) return;

        setThreads((prev) => {
            const idx = prev.findIndex((t) => t.key === nextThread.key);
            const isCurrentlySelected = selectedThreadKeyRef.current === nextThread.key;
            const mergedThread = {
                ...(idx >= 0 ? prev[idx] : {}),
                ...nextThread,
                unreadCountAdmin: isCurrentlySelected ? 0 : nextThread.unreadCountAdmin,
                unread: isCurrentlySelected ? false : nextThread.unreadCountAdmin > 0,
                ...(incomingMsg?.message
                    ? {
                          lastMessage: {
                              text: incomingMsg.message,
                              timestamp: incomingMsg.createdAt || new Date().toISOString(),
                          },
                          updatedAt: incomingMsg.createdAt || new Date().toISOString(),
                      }
                    : {}),
            };

            const nextList = idx >= 0
                ? prev.map((t, i) => (i === idx ? mergedThread : t))
                : [mergedThread, ...prev];

            return [...nextList].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        });
    }, []);

    // Initial load + Socket.IO Admin Queue Subscription
    useEffect(() => {
        const initTimer = setTimeout(() => {
            loadThreadsFromBackend(true);
        }, 0);

        const unsubAdminQueue = subscribeToAdminSupportQueue({
            onTicketCreated: (ticket) => {
                if (!isMountedRef.current) return;
                upsertThreadSummary(ticket);
                playChatChime("message");
                window.dispatchEvent(new Event("shopkart-support-requests-updated"));
            },
            onMessage: ({ chatKey, chatMessage, ticket }) => {
                if (!isMountedRef.current) return;
                if (ticket) {
                    upsertThreadSummary(ticket, chatMessage);
                }
                if (
                    chatMessage &&
                    chatMessage.sender === "customer" &&
                    chatMessage.id !== lastChimeMsgIdRef.current
                ) {
                    lastChimeMsgIdRef.current = chatMessage.id;
                    playChatChime("message");
                }
                if (chatKey && selectedThreadKeyRef.current === chatKey) {
                    markChatAsRead({ chatKey, role: "admin" });
                }
                window.dispatchEvent(new Event("shopkart-support-requests-updated"));
            },
            onTicketUpdated: (ticket) => {
                if (!isMountedRef.current) return;
                upsertThreadSummary(ticket);
                window.dispatchEvent(new Event("shopkart-support-requests-updated"));
            },
            onMessagesRead: ({ chatKey, readerRole, unreadCountAdmin }) => {
                if (!isMountedRef.current || readerRole !== "admin") return;
                setThreads((prev) =>
                    prev.map((t) =>
                        t.key === chatKey
                            ? {
                                  ...t,
                                  unreadCountAdmin: Number(unreadCountAdmin || 0),
                                  unread: Number(unreadCountAdmin || 0) > 0,
                              }
                            : t
                    )
                );
                window.dispatchEvent(new Event("shopkart-support-requests-updated"));
            },
        });

        // Disconnected-only fallback polling (skips automatically when Socket.IO is connected)
        const stopFallbackQueue = startAdminQueuePolling((backendTickets) => {
            if (!isMountedRef.current) return;
            const normalized = backendTickets.map(normalizeBackendTicket).filter(Boolean);
            normalized.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
            setThreads(normalized);
        }, 10000);

        return () => {
            clearTimeout(initTimer);
            unsubAdminQueue();
            stopFallbackQueue();
        };
    }, [loadThreadsFromBackend, upsertThreadSummary]);

    // Load paginated messages & subscribe to active selected chat room
    const loadSelectedChatMessages = useCallback(async (chatKey) => {
        if (!chatKey) {
            setActiveMessages([]);
            return;
        }

        setMessagesError("");
        const cached = getChatMessages(chatKey);
        setActiveMessages(cached);
        if (cached.length === 0) {
            setLoadingMessages(true);
        }

        const res = await fetchChatHistory(chatKey, { role: "admin", limit: 50 });
        if (!isMountedRef.current || selectedThreadKeyRef.current !== chatKey) return;
        setLoadingMessages(false);

        if (res.ok) {
            setActiveMessages(res.messages);
            setHasMoreMessages(res.hasMore);
            if (res.unreadCountAdmin > 0) {
                await markChatAsRead({ chatKey, role: "admin" });
                setThreads((prev) =>
                    prev.map((t) =>
                        t.key === chatKey ? { ...t, unreadCountAdmin: 0, unread: false } : t
                    )
                );
                window.dispatchEvent(new Event("shopkart-support-requests-updated"));
            }
        } else if (res.error) {
            setMessagesError(res.error);
        }
    }, []);

    useEffect(() => {
        const initMsgTimer = setTimeout(() => {
            if (!selectedThreadKey) {
                setActiveMessages([]);
                return;
            }
            loadSelectedChatMessages(selectedThreadKey);
        }, 0);

        if (!selectedThreadKey) {
            return () => clearTimeout(initMsgTimer);
        }

        const unsubLocal = subscribeToChat(selectedThreadKey, (updated) => {
            if (isMountedRef.current && selectedThreadKeyRef.current === selectedThreadKey) {
                setActiveMessages(updated);
            }
        });

        const unsubRealtime = subscribeToRealtimeChat(selectedThreadKey, {
            role: "admin",
            onMessagesUpdated: (updated, newMsg) => {
                if (!isMountedRef.current || selectedThreadKeyRef.current !== selectedThreadKey) return;
                setActiveMessages(updated);
                if (newMsg && newMsg.sender === "customer") {
                    markChatAsRead({ chatKey: selectedThreadKey, role: "admin" });
                }
            },
        });

        return () => {
            clearTimeout(initMsgTimer);
            unsubLocal();
            unsubRealtime();
        };
    }, [selectedThreadKey, loadSelectedChatMessages]);

    // Auto-scroll to bottom when messages arrive
    useEffect(() => {
        if (!loadingOlder && messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [activeMessages.length, loadingOlder]);

    const currentThread = useMemo(() => {
        return threads.find((t) => t.key === selectedThreadKey) || null;
    }, [threads, selectedThreadKey]);

    const filteredThreads = useMemo(() => {
        return threads.filter((t) => {
            if (statusFilter === "waiting" && t.status !== "Waiting for Admin" && t.status !== "Open") return false;
            if (statusFilter === "progress" && t.status !== "In Progress") return false;
            if (statusFilter === "resolved" && t.status !== "Resolved" && t.status !== "Closed") return false;

            if (searchQuery.trim()) {
                const query = searchQuery.toLowerCase();
                return (
                    String(t.customerName || "").toLowerCase().includes(query) ||
                    String(t.customerEmail || "").toLowerCase().includes(query) ||
                    String(t.orderId || "").toLowerCase().includes(query) ||
                    String(t.ticketId || "").toLowerCase().includes(query) ||
                    String(t.lastMessage?.text || "").toLowerCase().includes(query)
                );
            }
            return true;
        });
    }, [threads, statusFilter, searchQuery]);

    const stats = useMemo(() => {
        const total = threads.length;
        const waiting = threads.filter((t) => t.status === "Waiting for Admin" || t.status === "Open").length;
        const inProgress = threads.filter((t) => t.status === "In Progress").length;
        const resolved = threads.filter((t) => t.status === "Resolved" || t.status === "Closed").length;
        return { total, waiting, inProgress, resolved };
    }, [threads]);

    const handleLoadOlderMessages = async () => {
        if (loadingOlder || !hasMoreMessages || activeMessages.length === 0 || !selectedThreadKey) return;
        setLoadingOlder(true);
        const res = await fetchChatHistory(selectedThreadKey, {
            role: "admin",
            limit: 40,
            before: activeMessages[0]?.createdAt,
        });
        if (isMountedRef.current) {
            setLoadingOlder(false);
            if (res.ok) {
                setActiveMessages(res.messages);
                setHasMoreMessages(res.hasMore);
            }
        }
    };

    const handleSendReply = async (textToSend = null) => {
        const text = (textToSend !== null ? textToSend : replyText).trim();
        if (!text || !selectedThreadKey || isSendingReply) return;

        setIsSendingReply(true);
        setReplyError("");
        if (textToSend === null) setReplyText("");

        const newMsg = sendAdminMessage({
            chatKey: selectedThreadKey,
            message: text,
            adminName: "ShopKart Support Executive",
        });

        if (newMsg && isMountedRef.current) {
            setActiveMessages((prev) => {
                if (prev.some((m) => m.id === newMsg.id)) return prev;
                return [...prev, newMsg];
            });
        }

        if (newMsg?.deliveryPromise) {
            const delivery = await newMsg.deliveryPromise;
            if (!isMountedRef.current) return;

            setActiveMessages(getChatMessages(selectedThreadKey));
            if (delivery.ok) {
                playChatChime("admin");
                if (delivery.ticket) {
                    upsertThreadSummary(delivery.ticket, delivery.message);
                }
            } else {
                setReplyError(delivery.error || "Failed to deliver reply. Click Retry on the failed message.");
            }
        }

        if (isMountedRef.current) {
            setIsSendingReply(false);
        }
    };

    const handleRetryAdminReply = async (msg) => {
        if (!selectedThreadKey) return;
        setReplyError("");
        const res = await retrySupportMessage({
            chatKey: selectedThreadKey,
            messageObj: msg,
            role: "admin",
        });
        if (isMountedRef.current) {
            setActiveMessages(getChatMessages(selectedThreadKey));
            if (res.ok && res.ticket) {
                upsertThreadSummary(res.ticket, res.message);
            } else if (!res.ok) {
                setReplyError(res.error || "Retry failed.");
            }
        }
    };

    const handleStatusChange = async (newStatus) => {
        if (!selectedThreadKey) return;
        setReplyError("");

        const result = await updateSupportTicketStatus({
            ticketId: currentThread?.ticketId,
            chatKey: selectedThreadKey,
            status: newStatus,
            role: "admin",
        });

        if (!result.ok) {
            setReplyError(result.error || "Failed to update ticket status.");
            return;
        }

        if (result.ticket) {
            upsertThreadSummary(result.ticket);
        }

        if (newStatus === "Resolved") {
            const sysMsg = sendSystemOrAiMessage({
                chatKey: selectedThreadKey,
                message: "✅ This support inquiry has been marked as Resolved by ShopKart Admin.",
                sender: "system",
                role: "admin",
                persist: true,
            });
            if (sysMsg) {
                setActiveMessages((prev) => [...prev, sysMsg]);
            }
        }

        window.dispatchEvent(new Event("shopkart-support-requests-updated"));
    };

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
            const adminToken = getRoleAuthToken("admin");
            const response = await fetch(`${API_BASE_URL}/api/whatsapp/test-message`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(adminToken ? { Authorization: `Bearer ${adminToken}` } : {}),
                },
                body: JSON.stringify({
                    phoneNumber: currentThread.customerPhone,
                    message: whatsappMsgText,
                }),
            });

            const data = await response.json();

            if (response.ok && data.success) {
                setWhatsappAlert({ type: "success", message: "WhatsApp message delivered to customer successfully!" });

                sendSystemOrAiMessage({
                    chatKey: selectedThreadKey,
                    message: `📲 Admin sent WhatsApp update to ${currentThread.customerPhone}: "${whatsappMsgText}"`,
                    sender: "system",
                    role: "admin",
                    persist: true,
                });

                window.setTimeout(() => {
                    setWhatsappModalOpen(false);
                }, 1800);
            } else {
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

    const quickReplies = [
        "Hello! I am here to assist you.",
        "Your order has been verified and is on the way!",
        "Your replacement/refund request has been approved.",
        "Could you please share your order number or item details?",
        "Thank you for contacting ShopKart Support! Have a great day.",
    ];

    return (
        <div className="admin-support-page">
            {/* PAGE HEADER */}
            <div className="admin-support-header">
                <div className="admin-support-title-group">
                    <h1>
                        <Headphones size={26} color="#2563eb" />
                        Customer Support Desk
                    </h1>
                    <p>
                        Real-time customer live chat assistance, ticket management &amp; WhatsApp resolution portal{" "}
                        <span
                            style={{
                                color:
                                    socketStatus === "connected"
                                        ? "#16a34a"
                                        : socketStatus === "disconnected"
                                            ? "#dc2626"
                                            : "#d97706",
                                fontWeight: 700,
                                fontSize: "12px",
                            }}
                        >
                            {socketStatus === "connected"
                                ? "● Connected"
                                : socketStatus === "disconnected"
                                    ? "● Disconnected"
                                    : socketStatus === "connecting"
                                        ? "● Connecting..."
                                        : "● Reconnecting..."}
                        </span>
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

            {threadsError && (
                <div className="support-chat-error-banner" style={{ borderRadius: "10px" }}>
                    <AlertCircle size={16} />
                    <span>{threadsError}</span>
                    <button
                        type="button"
                        onClick={() => loadThreadsFromBackend(true)}
                        style={{ background: "#fff", border: "1px solid #fca5a5", borderRadius: "6px", padding: "4px 10px", cursor: "pointer", fontWeight: 600 }}
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* DESK TWO-COLUMN CANVAS */}
            <div className="admin-support-desk">
                {/* LEFT: THREADS LIST */}
                <div className={`support-threads-panel ${mobileShowCanvas ? "mobile-hidden" : ""}`}>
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
                        {loadingThreads ? (
                            <div className="support-empty-state">
                                <RefreshCw size={28} className="spin-icon" />
                                <p>Loading customer conversations...</p>
                            </div>
                        ) : filteredThreads.length === 0 ? (
                            <div className="support-empty-state">
                                <MessageSquare size={36} />
                                <h3>No Inquiries Found</h3>
                                <p>There are no customer conversations matching your filter.</p>
                            </div>
                        ) : (
                            filteredThreads.map((thread) => {
                                const isSelected = thread.key === selectedThreadKey;
                                const isWaiting = thread.status === "Waiting for Admin" || thread.status === "Open";
                                const isResolved = thread.status === "Resolved" || thread.status === "Closed";

                                return (
                                    <div
                                        key={thread.key}
                                        className={`support-thread-card ${isSelected ? "selected" : ""}`}
                                        onClick={() => {
                                            setSelectedThreadKey(thread.key);
                                            setMobileShowCanvas(true);
                                        }}
                                    >
                                        <div className="thread-card-top">
                                            <div className="thread-customer-name">
                                                {thread.unread && <span className="thread-unread-dot" />}
                                                <span>{thread.customerName}</span>
                                                {thread.unreadCountAdmin > 0 && (
                                                    <span style={{ fontSize: "10px", background: "#ef4444", color: "#fff", borderRadius: "999px", padding: "1px 6px", fontWeight: 700 }}>
                                                        {thread.unreadCountAdmin}
                                                    </span>
                                                )}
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

                {/* RIGHT: CONVERSATION CANVAS */}
                <div className={`support-canvas-panel ${!mobileShowCanvas ? "mobile-hidden" : ""}`}>
                    <div className="support-mobile-back-bar">
                        <button
                            type="button"
                            className="support-mobile-back-btn"
                            onClick={() => setMobileShowCanvas(false)}
                        >
                            <ArrowLeft size={15} /> Back to Conversations
                        </button>
                    </div>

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

                                    <select
                                        className="canvas-status-select"
                                        value={currentThread.status}
                                        onChange={(e) => handleStatusChange(e.target.value)}
                                    >
                                        <option value="Open">Open</option>
                                        <option value="Waiting for Admin">Waiting for Admin</option>
                                        <option value="In Progress">In Progress</option>
                                        <option value="Resolved">Resolved</option>
                                        <option value="Closed">Closed</option>
                                    </select>
                                </div>
                            </div>

                            {currentThread.orderId && (
                                <div className="support-order-banner">
                                    <div className="order-banner-left">
                                        <ShoppingBag size={16} color="#2563eb" />
                                        <span>
                                            Linked Order: <strong>#{currentThread.orderId}</strong>
                                        </span>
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

                            {messagesError && (
                                <div className="support-chat-error-banner">
                                    <AlertCircle size={15} />
                                    <span>{messagesError}</span>
                                    <button
                                        type="button"
                                        onClick={() => loadSelectedChatMessages(selectedThreadKey)}
                                        style={{ background: "#fff", border: "1px solid #fca5a5", borderRadius: "6px", padding: "3px 8px", cursor: "pointer", fontWeight: 600 }}
                                    >
                                        Reload
                                    </button>
                                </div>
                            )}

                            {/* Message Feed */}
                            <div className="support-chat-feed">
                                {hasMoreMessages && (
                                    <button
                                        type="button"
                                        onClick={handleLoadOlderMessages}
                                        disabled={loadingOlder}
                                        style={{
                                            alignSelf: "center",
                                            background: "#fff",
                                            border: "1px solid #cbd5e1",
                                            borderRadius: "999px",
                                            padding: "5px 14px",
                                            fontSize: "12px",
                                            fontWeight: 600,
                                            cursor: "pointer",
                                            marginBottom: "8px",
                                        }}
                                    >
                                        {loadingOlder ? "Loading older messages..." : "Load earlier messages"}
                                    </button>
                                )}

                                {loadingMessages && activeMessages.length === 0 ? (
                                    <div className="support-empty-state">
                                        <RefreshCw size={28} className="spin-icon" />
                                        <p>Loading conversation history...</p>
                                    </div>
                                ) : activeMessages.length === 0 ? (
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
                                        const deliveryStatus = msg.deliveryStatus || "sent";

                                        let typeClass = "customer";
                                        if (isAdmin) typeClass = "admin";
                                        else if (isAi) typeClass = "ai";
                                        else if (isSystem) typeClass = "system";

                                        return (
                                            <div key={msg.id || index} className={`chat-bubble-wrap ${typeClass}`}>
                                                <div className="chat-sender-label">
                                                    {isCustomer && (msg.senderName || msg.customerName || currentThread.customerName)}
                                                    {isAdmin && (msg.senderName || msg.adminName || "ShopKart Support")}
                                                    {isAi && "🤖 ShopKart Assistant"}
                                                    {isSystem && "System Notice"}
                                                </div>

                                                <div className="chat-bubble">
                                                    {msg.text || msg.message}
                                                    <span className="chat-bubble-time" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                        <span>{formatMessageTime(msg.createdAt || msg.timestamp)}</span>
                                                        {isAdmin && deliveryStatus === "sending" && (
                                                            <span style={{ opacity: 0.85 }}><Clock size={10} /> Sending</span>
                                                        )}
                                                        {isAdmin && deliveryStatus === "sent" && (
                                                            <span style={{ color: "#bfdbfe" }}><Check size={10} /></span>
                                                        )}
                                                        {isAdmin && deliveryStatus === "failed" && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleRetryAdminReply(msg)}
                                                                style={{
                                                                    background: "#fee2e2",
                                                                    color: "#b91c1c",
                                                                    border: "1px solid #fecaca",
                                                                    borderRadius: "999px",
                                                                    padding: "1px 6px",
                                                                    fontSize: "10px",
                                                                    fontWeight: 700,
                                                                    cursor: "pointer",
                                                                    display: "inline-flex",
                                                                    alignItems: "center",
                                                                    gap: "3px",
                                                                }}
                                                            >
                                                                <RotateCw size={10} /> Retry
                                                            </button>
                                                        )}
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
                                        disabled={isSendingReply}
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
                                    {isSendingReply ? <span className="support-sending-spinner" /> : <Send size={16} />}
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

            {/* WHATSAPP ASSIST MODAL */}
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
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "16px" }}>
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
