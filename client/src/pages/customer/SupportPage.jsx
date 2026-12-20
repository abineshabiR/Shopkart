import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
    Headphones,
    MessageCircle,
    Send,
    Bot,
    ShieldCheck,
    Truck,
    RotateCcw,
    Ticket,
    PlusCircle,
    Clock,
    AlertCircle,
    CheckCircle2,
    RefreshCw,
    ExternalLink,
    Inbox,
    Search,
    Check,
    RotateCw,
} from "lucide-react";

import CustomerHeader from "./CustomerHeader";
import {
    getChatKey,
    getChatMessages,
    getSupportRequestsStorageKey,
    sendCustomerMessage,
    sendSystemOrAiMessage,
    retrySupportMessage,
    subscribeToChat,
    subscribeToRealtimeChat,
    fetchChatHistory,
    markChatAsRead,
    createAdminSupportAlert,
    getCurrentCustomer,
    getCustomerRecentOrders,
    fetchCustomerOrders,
    requestShopKartAiReply,
    playChatChime,
    fetchBackendTickets,
    createBackendTicket,
} from "../../services/customerServiceChat";
import {
    getRoleAuthToken,
    getSocketStatus,
    refreshSupportSocketAuth,
    subscribeToSocketStatus,
} from "../../services/socketClient";

import "./SupportPage.css";
import "./HomeFooter.css";

function SupportPage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const [customer, setCustomer] = useState(() => getCurrentCustomer());
    const [token, setToken] = useState(() => getRoleAuthToken("customer"));

    // Active primary tab: "tickets" or "chat"
    const [activeTab, setActiveTab] = useState(() => {
        const paramChat = searchParams.get("chatKey") || searchParams.get("ticketId") || searchParams.get("orderId") || searchParams.get("tab");
        return paramChat ? "chat" : "tickets";
    });

    // Tickets State
    const [tickets, setTickets] = useState([]);
    const [loadingTickets, setLoadingTickets] = useState(true);
    const [ticketError, setTicketError] = useState("");
    const [ticketSearch, setTicketSearch] = useState("");

    // Ticket Form State
    const [ticketSubject, setTicketSubject] = useState("");
    const [ticketCategory, setTicketCategory] = useState("General Inquiry");
    const [ticketOrderId, setTicketOrderId] = useState("");
    const [ticketDescription, setTicketDescription] = useState("");
    const [ticketPriority, setTicketPriority] = useState("Medium");
    const [submittingTicket, setSubmittingTicket] = useState(false);
    const [ticketFormError, setTicketFormError] = useState("");
    const [ticketFormSuccess, setTicketFormSuccess] = useState("");

    // Live Chat State
    const [orders, setOrders] = useState(() => getCustomerRecentOrders());
    const [selectedOrderId, setSelectedOrderId] = useState(() => searchParams.get("orderId") || "");
    const [selectedTicketId, setSelectedTicketId] = useState(() => searchParams.get("ticketId") || "");
    const [selectedTicketChatKey, setSelectedTicketChatKey] = useState(() => searchParams.get("chatKey") || "");
    const [messages, setMessages] = useState([]);
    const [loadingChat, setLoadingChat] = useState(false);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [hasMoreMessages, setHasMoreMessages] = useState(false);
    const [chatError, setChatError] = useState("");
    const [chatInput, setChatInput] = useState("");
    const [isSendingChat, setIsSendingChat] = useState(false);
    const [adminConnected, setAdminConnected] = useState(false);
    const [isTyping, setIsTyping] = useState(false);
    const [adminTyping, setAdminTyping] = useState(false);
    const [connectionStatus, setConnectionStatus] = useState(() => getSocketStatus("customer"));

    const messagesEndRef = useRef(null);
    const inFlightSendRef = useRef(false);
    const isMountedRef = useRef(true);
    const lastChimeIdRef = useRef("");

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    useEffect(() => {
        const unsub = subscribeToSocketStatus(({ role, status }) => {
            if (role === "customer" && isMountedRef.current) {
                const next = typeof navigator !== "undefined" && !navigator.onLine ? "disconnected" : status;
                setConnectionStatus(next);
                if (next === "connected") {
                    setChatError("");
                }
            }
        }, "customer");
        const onOnline = () => isMountedRef.current && setConnectionStatus(getSocketStatus("customer"));
        const onOffline = () => isMountedRef.current && setConnectionStatus("disconnected");
        window.addEventListener("online", onOnline);
        window.addEventListener("offline", onOffline);
        return () => {
            unsub();
            window.removeEventListener("online", onOnline);
            window.removeEventListener("offline", onOffline);
        };
    }, []);

    const currentChatKey = selectedTicketChatKey
        ? selectedTicketChatKey
        : selectedTicketId
            ? `shopkartSupportChats_${selectedTicketId}_${selectedOrderId || "general"}`
            : getChatKey({
                  orderId: selectedOrderId,
                  userEmail: customer.email,
              });

    // 1. Load Support Tickets (MongoDB primary + account-isolated fallback)
    const loadTickets = useCallback(async () => {
        setLoadingTickets(true);
        setTicketError("");
        const activeToken = getRoleAuthToken("customer");
        const storageKey = getSupportRequestsStorageKey();

        try {
            if (activeToken) {
                const backendTickets = await fetchBackendTickets({ role: "customer", limit: 100 });
                if (isMountedRef.current) {
                    setTickets(backendTickets);
                }
            } else {
                const local = JSON.parse(localStorage.getItem(storageKey) || "[]");
                if (isMountedRef.current) {
                    setTickets(Array.isArray(local) ? local : []);
                }
            }
        } catch {
            if (isMountedRef.current) {
                setTicketError("Unable to retrieve support tickets.");
                const local = JSON.parse(localStorage.getItem(storageKey) || "[]");
                setTickets(Array.isArray(local) ? local : []);
            }
        } finally {
            if (isMountedRef.current) {
                setLoadingTickets(false);
            }
        }
    }, []);

    const syncAuthAndOrders = useCallback(async () => {
        setCustomer(getCurrentCustomer());
        setToken(getRoleAuthToken("customer"));
        if (!searchParams.get("ticketId") && !searchParams.get("chatKey")) {
            setSelectedTicketId("");
        }
        if (!searchParams.get("orderId")) {
            setSelectedOrderId("");
        }
        refreshSupportSocketAuth("customer");
        const [liveOrders] = await Promise.all([fetchCustomerOrders(), loadTickets()]);
        if (isMountedRef.current) {
            setOrders(liveOrders);
        }
    }, [loadTickets, searchParams]);

    useEffect(() => {
        const chatKeyParam = searchParams.get("chatKey") || "";
        const ticketIdParam = searchParams.get("ticketId") || "";
        const orderIdParam = searchParams.get("orderId") || "";
        if (chatKeyParam || ticketIdParam || orderIdParam || searchParams.get("tab") === "chat") {
            const timer = setTimeout(() => {
                setActiveTab("chat");
                if (chatKeyParam) setSelectedTicketChatKey(chatKeyParam);
                if (ticketIdParam) setSelectedTicketId(ticketIdParam);
                if (orderIdParam) setSelectedOrderId(orderIdParam);
            }, 0);
            return () => clearTimeout(timer);
        }
        return undefined;
    }, [searchParams]);

    useEffect(() => {
        const initTimer = setTimeout(() => {
            syncAuthAndOrders();
        }, 0);

        const handleAuth = () => syncAuthAndOrders();
        const handleTicketsSync = () => loadTickets();
        window.addEventListener("shopkartAuthChanged", handleAuth);
        window.addEventListener("shopkartUserUpdated", handleAuth);
        window.addEventListener("shopkart-support-requests-updated", handleTicketsSync);

        return () => {
            clearTimeout(initTimer);
            window.removeEventListener("shopkartAuthChanged", handleAuth);
            window.removeEventListener("shopkartUserUpdated", handleAuth);
            window.removeEventListener("shopkart-support-requests-updated", handleTicketsSync);
        };
    }, [syncAuthAndOrders, loadTickets]);

    // 2. Load Paginated Chat History & Subscribe to Socket.IO Updates
    const loadActiveChatHistory = useCallback(async () => {
        setChatError("");
        const cached = getChatMessages(currentChatKey);
        setMessages(cached);
        setAdminConnected(cached.some((m) => m.sender === "support" || m.sender === "admin"));

        if (cached.length === 0) {
            setLoadingChat(true);
        }

        const res = await fetchChatHistory(currentChatKey, { role: "customer", limit: 50 });
        if (!isMountedRef.current) return;
        setLoadingChat(false);

        if (res.ok) {
            setMessages(res.messages);
            setHasMoreMessages(res.hasMore);
            const hasAdminNow = res.messages.some(
                (m) => m.sender === "support" || m.sender === "admin" || m.connectAdmin === true
            );
            setAdminConnected(hasAdminNow || res.status === "Waiting for Admin" || res.status === "In Progress");
            if (activeTab === "chat" && res.unreadCountCustomer > 0) {
                markChatAsRead({ chatKey: currentChatKey, role: "customer" });
            }
        } else if (res.status === 401) {
            setChatError("Session expired. Please log in again to access live support.");
        } else if (res.error) {
            setChatError(res.error);
        }
    }, [currentChatKey, activeTab]);

    useEffect(() => {
        const initChatTimer = setTimeout(() => {
            loadActiveChatHistory();
        }, 0);

        const unsubscribeLocal = subscribeToChat(currentChatKey, (updatedMsgs) => {
            if (isMountedRef.current) {
                setMessages(updatedMsgs);
            }
        });

        const unsubscribeRealtime = subscribeToRealtimeChat(currentChatKey, {
            role: "customer",
            onMessagesUpdated: (updatedMsgs, newMsg) => {
                if (!isMountedRef.current) return;
                setMessages(updatedMsgs);
                setChatError("");
                if (newMsg && (newMsg.sender === "support" || newMsg.sender === "admin")) {
                    setAdminConnected(true);
                    setAdminTyping(false);
                    if (newMsg.id !== lastChimeIdRef.current) {
                        lastChimeIdRef.current = newMsg.id;
                        playChatChime("admin");
                    }
                    if (activeTab === "chat") {
                        markChatAsRead({ chatKey: currentChatKey, role: "customer" });
                    }
                }
            },
            onTicketUpdated: (ticket) => {
                if (!isMountedRef.current || !ticket) return;
                if (ticket.status === "Waiting for Admin" || ticket.status === "In Progress") {
                    setAdminConnected(true);
                }
            },
            onTyping: ({ senderRole, isTyping: typing }) => {
                if (senderRole === "admin" && isMountedRef.current) {
                    setAdminTyping(Boolean(typing));
                }
            },
            onJoinError: (errMsg) => {
                if (isMountedRef.current && errMsg) {
                    setChatError(errMsg);
                }
            },
        });

        return () => {
            clearTimeout(initChatTimer);
            unsubscribeLocal();
            unsubscribeRealtime();
        };
    }, [currentChatKey, activeTab, loadActiveChatHistory]);

    // 3. Scroll to bottom of chat
    useEffect(() => {
        if (activeTab === "chat" && !loadingOlder && messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages.length, isTyping, activeTab, loadingOlder]);

    const handleLoadOlder = async () => {
        if (loadingOlder || !hasMoreMessages || messages.length === 0) return;
        setLoadingOlder(true);
        const res = await fetchChatHistory(currentChatKey, {
            role: "customer",
            limit: 40,
            before: messages[0]?.createdAt,
        });
        if (isMountedRef.current) {
            setLoadingOlder(false);
            if (res.ok) {
                setMessages(res.messages);
                setHasMoreMessages(res.hasMore);
            }
        }
    };

    // 4. Submit New Support Ticket
    const handleCreateTicketSubmit = async (e) => {
        e.preventDefault();
        setTicketFormError("");
        setTicketFormSuccess("");

        if (!ticketSubject.trim()) {
            setTicketFormError("Please enter a ticket subject.");
            return;
        }

        if (!ticketDescription.trim()) {
            setTicketFormError("Please provide a description of your issue or request.");
            return;
        }

        setSubmittingTicket(true);

        const ticketData = {
            subject: ticketSubject.trim(),
            category: ticketCategory,
            orderId: ticketOrderId.trim(),
            description: ticketDescription.trim(),
            priority: ticketPriority,
        };

        try {
            const activeToken = getRoleAuthToken("customer");
            const storageKey = getSupportRequestsStorageKey();

            if (activeToken) {
                const created = await createBackendTicket(ticketData);
                setTicketFormSuccess(
                    `Support Ticket #${created.ticketId} created successfully! Our team will respond shortly.`
                );
                setTickets((prev) => [created, ...prev]);

                const localRequests = JSON.parse(localStorage.getItem(storageKey) || "[]");
                localRequests.unshift({
                    id: created.ticketId,
                    ticketId: created.ticketId,
                    chatKey: created.chatKey,
                    orderId: created.orderId,
                    customerName: customer.name || "Customer",
                    customerEmail: customer.email || "",
                    subject: created.subject,
                    category: created.category,
                    message: created.description,
                    status: created.status || "Waiting for Admin",
                    priority: created.priority || "Medium",
                    createdAt: created.createdAt || new Date().toISOString(),
                    adminRead: false,
                });
                localStorage.setItem(storageKey, JSON.stringify(localRequests.slice(0, 100)));
                window.dispatchEvent(new Event("shopkart-support-requests-updated"));
            } else {
                const fallbackId = `TICK-${Date.now().toString().slice(-6)}`;
                const chatKey = `shopkartSupportChats_${fallbackId}_${ticketOrderId || "general"}`;
                const newReq = {
                    id: fallbackId,
                    ticketId: fallbackId,
                    chatKey,
                    orderId: ticketOrderId,
                    customerName: customer.name || "Guest Customer",
                    customerEmail: customer.email || "",
                    subject: ticketSubject.trim(),
                    category: ticketCategory,
                    message: ticketDescription.trim(),
                    status: "Open",
                    priority: ticketPriority,
                    createdAt: new Date().toISOString(),
                    adminRead: false,
                };
                const localRequests = JSON.parse(localStorage.getItem(storageKey) || "[]");
                localRequests.unshift(newReq);
                localStorage.setItem(storageKey, JSON.stringify(localRequests.slice(0, 100)));
                setTickets((prev) => [newReq, ...prev]);
                setTicketFormSuccess(`Support Ticket #${fallbackId} created!`);
            }

            setTicketSubject("");
            setTicketDescription("");
            setTicketOrderId("");
        } catch (err) {
            setTicketFormError(err.message || "Failed to submit support ticket. Please try again.");
        } finally {
            setSubmittingTicket(false);
        }
    };

    // 5. Open Ticket in Chat Dialogue
    const handleOpenTicketChat = (ticket) => {
        const tId = ticket.ticketId || ticket.id;
        setSelectedTicketChatKey(ticket.chatKey || "");
        setSelectedTicketId(tId);
        setSelectedOrderId(ticket.orderId || "");
        setActiveTab("chat");
    };

    // 6. Send Chat Message (reliable + duplicate protected)
    const handleSendChatMessage = async (textToSend = null) => {
        const text = (textToSend !== null ? textToSend : chatInput).trim();
        if (!text || inFlightSendRef.current) return;

        inFlightSendRef.current = true;
        setIsSendingChat(true);
        setChatError("");
        if (textToSend === null) setChatInput("");

        const newMsg = sendCustomerMessage({
            chatKey: currentChatKey,
            message: text,
            orderId: selectedOrderId,
            ticketId: selectedTicketId,
            customerName: customer.name,
            customerEmail: customer.email,
        });

        if (newMsg && isMountedRef.current) {
            setMessages((prev) => {
                if (prev.some((m) => m.id === newMsg.id)) return prev;
                return [...prev, newMsg];
            });
        }

        let messageDelivered = true;
        if (newMsg?.deliveryPromise) {
            const delivery = await newMsg.deliveryPromise;
            messageDelivered = Boolean(delivery?.ok);
            if (!delivery?.ok && isMountedRef.current) {
                setChatError(delivery?.error || "Failed to deliver message. You can retry.");
            }
            if (isMountedRef.current) {
                setMessages(getChatMessages(currentChatKey));
            }
        }

        inFlightSendRef.current = false;
        if (isMountedRef.current) {
            setIsSendingChat(false);
        }

        const asksForAdmin = /\b(admin|human|agent|person|representative|executive|manager)\b/i.test(text);
        if (messageDelivered && (!adminConnected || asksForAdmin)) {
            const orderObj = orders.find((o) => String(o.orderId || o.id) === String(selectedOrderId));
            if (isMountedRef.current) setIsTyping(true);
            const aiRes = await requestShopKartAiReply({
                chatKey: currentChatKey,
                message: text,
                orderId: selectedOrderId,
                order: orderObj,
                requestMsgId: newMsg?.id || "",
            });
            if (isMountedRef.current) {
                setIsTyping(false);
                if (aiRes?.chatMessage) {
                    setMessages(getChatMessages(currentChatKey));
                }
            }
        }
    };

    const handleRetryMessage = async (msg) => {
        setChatError("");
        const res = await retrySupportMessage({
            chatKey: currentChatKey,
            messageObj: msg,
            role: "customer",
        });
        if (isMountedRef.current) {
            setMessages(getChatMessages(currentChatKey));
            if (!res.ok) {
                setChatError(res.error || "Retry failed.");
            }
        }
    };

    // 7. Connect to Human Admin
    const handleConnectAdmin = async () => {
        setChatError("");
        const sysMsg = sendSystemOrAiMessage({
            chatKey: currentChatKey,
            message:
                "Connecting you with ShopKart Admin Support. An executive has been alerted and will respond right here.",
            sender: "system",
            role: "customer",
            persist: true,
            extra: { connectAdmin: true },
        });

        if (sysMsg) {
            setMessages((prev) => {
                if (prev.some((m) => m.id === sysMsg.id)) return prev;
                return [...prev, sysMsg];
            });
        }

        if (sysMsg?.deliveryPromise) {
            const res = await sysMsg.deliveryPromise;
            if (!res?.ok && isMountedRef.current) {
                setChatError(res?.error || "Unable to connect to Admin Support. Please retry once connected.");
                return;
            }
        }

        if (isMountedRef.current) {
            setAdminConnected(true);
        }

        createAdminSupportAlert({
            chatKey: currentChatKey,
            orderId: selectedOrderId,
            ticketId: selectedTicketId,
            customerName: customer.name,
            customerEmail: customer.email,
            message: `Customer ${customer.name} requested live admin support.`,
        });

        playChatChime("message");
    };

    // Filter tickets
    const filteredTickets = tickets.filter((t) => {
        if (!ticketSearch.trim()) return true;
        const q = ticketSearch.toLowerCase();
        return (
            String(t.ticketId || t.id || "").toLowerCase().includes(q) ||
            String(t.subject || "").toLowerCase().includes(q) ||
            String(t.category || "").toLowerCase().includes(q) ||
            String(t.orderId || "").toLowerCase().includes(q)
        );
    });

    return (
        <div className="support-page">
            <CustomerHeader active="support" />

            <main className="support-main">
                {/* Header Breadcrumb & Actions */}
                <div className="support-header-bar">
                    <div>
                        <div className="support-breadcrumb">
                            <Link to="/home">Home</Link>
                            <span>/</span>
                            <Link to="/account">My Account</Link>
                            <span>/</span>
                            <strong>Customer Support</strong>
                        </div>
                        <h1 className="support-page-title">Customer Support &amp; Help Center</h1>
                        <p className="support-page-subtitle">
                            We're here to help. Create a formal support ticket, chat live with our store team, or track your orders.
                        </p>
                    </div>

                    <div className="support-quick-nav">
                        <Link to="/account" className="support-nav-btn">
                            My Account
                        </Link>
                        <Link to="/orders" className="support-nav-btn primary">
                            <Truck size={14} /> Orders &amp; Returns
                        </Link>
                    </div>
                </div>

                {/* Quick Assistance Cards */}
                <div className="support-options-grid">
                    <div className="support-option-card" onClick={() => navigate("/orders")}>
                        <div className="support-option-icon blue">
                            <Truck size={22} />
                        </div>
                        <div>
                            <h4>Track Your Shipment</h4>
                            <p>Real-time delivery milestones and carrier waybill details.</p>
                        </div>
                    </div>

                    <div className="support-option-card" onClick={() => navigate("/orders")}>
                        <div className="support-option-icon amber">
                            <RotateCcw size={22} />
                        </div>
                        <div>
                            <h4>Returns &amp; Cancellations</h4>
                            <p>Easy 7-day return policy and pre-dispatch cancellation.</p>
                        </div>
                    </div>

                    <div
                        className={`support-option-card ${activeTab === "tickets" ? "active" : ""}`}
                        onClick={() => setActiveTab("tickets")}
                    >
                        <div className="support-option-icon purple">
                            <Ticket size={22} />
                        </div>
                        <div>
                            <h4>Support Tickets</h4>
                            <p>Create and manage formal inquiries with our team.</p>
                        </div>
                    </div>

                    <div
                        className={`support-option-card ${activeTab === "chat" ? "active" : ""}`}
                        onClick={() => setActiveTab("chat")}
                    >
                        <div className="support-option-icon green">
                            <MessageCircle size={22} />
                        </div>
                        <div>
                            <h4>Live Chat with Admin</h4>
                            <p>Instant chat dialogue with store support executives.</p>
                        </div>
                    </div>
                </div>

                {/* Primary Tabs Navigation */}
                <div className="support-tabs-bar">
                    <button
                        type="button"
                        className={`support-tab-btn ${activeTab === "tickets" ? "active" : ""}`}
                        onClick={() => setActiveTab("tickets")}
                    >
                        <Ticket size={16} />
                        <span>Support Tickets</span>
                        {tickets.length > 0 && <span className="support-tab-badge">{tickets.length}</span>}
                    </button>

                    <button
                        type="button"
                        className={`support-tab-btn ${activeTab === "chat" ? "active" : ""}`}
                        onClick={() => setActiveTab("chat")}
                    >
                        <MessageCircle size={16} />
                        <span>Live Support Chat</span>
                        {selectedTicketId && <span className="support-tab-badge active">#{selectedTicketId}</span>}
                    </button>
                </div>

                {/* =========================================================
                    TAB 1: SUPPORT TICKETS & HISTORY
                ========================================================= */}
                {activeTab === "tickets" && (
                    <div className="support-tickets-layout">
                        <div className="support-ticket-form-card">
                            <div className="support-card-header">
                                <PlusCircle size={20} className="text-primary" />
                                <div>
                                    <h3>Create Support Ticket</h3>
                                    <p>Submit your issue and our customer care team will review it.</p>
                                </div>
                            </div>

                            {ticketFormError && (
                                <div className="support-form-alert error">
                                    <AlertCircle size={16} />
                                    <span>{ticketFormError}</span>
                                </div>
                            )}

                            {ticketFormSuccess && (
                                <div className="support-form-alert success">
                                    <CheckCircle2 size={16} />
                                    <span>{ticketFormSuccess}</span>
                                </div>
                            )}

                            <form onSubmit={handleCreateTicketSubmit} className="support-ticket-form">
                                <div className="support-form-group">
                                    <label>Ticket Subject *</label>
                                    <input
                                        type="text"
                                        placeholder="e.g., Delay in order delivery, Payment deducted but order pending..."
                                        value={ticketSubject}
                                        onChange={(e) => setTicketSubject(e.target.value)}
                                        required
                                    />
                                </div>

                                <div className="support-form-row">
                                    <div className="support-form-group">
                                        <label htmlFor="ticket-category-select">Category *</label>
                                        <select
                                            id="ticket-category-select"
                                            value={ticketCategory}
                                            onChange={(e) => setTicketCategory(e.target.value)}
                                            aria-label="Ticket Category"
                                        >
                                            <option value="General Inquiry">General Inquiry</option>
                                            <option value="Order & Delivery">Order &amp; Delivery</option>
                                            <option value="Return & Refund">Return &amp; Refund</option>
                                            <option value="Payment & Invoice">Payment &amp; Invoice</option>
                                            <option value="Product Defect">Product Defect</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>

                                    <div className="support-form-group">
                                        <label htmlFor="ticket-priority-select">Priority</label>
                                        <select
                                            id="ticket-priority-select"
                                            value={ticketPriority}
                                            onChange={(e) => setTicketPriority(e.target.value)}
                                            aria-label="Ticket Priority"
                                        >
                                            <option value="Low">Low</option>
                                            <option value="Medium">Medium</option>
                                            <option value="High">High</option>
                                            <option value="Urgent">Urgent</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="support-form-group">
                                    <label htmlFor="ticket-order-select">Related Order Reference (Optional)</label>
                                    <select
                                        id="ticket-order-select"
                                        value={ticketOrderId}
                                        onChange={(e) => setTicketOrderId(e.target.value)}
                                        aria-label="Related Order Reference"
                                    >
                                        <option value="">None / General Inquiry</option>
                                        {orders.map((o) => {
                                            const id = o.orderId || o.id;
                                            return (
                                                <option key={id} value={id}>
                                                    Order #{id} ({o.orderStatus || "Processing"})
                                                </option>
                                            );
                                        })}
                                    </select>
                                </div>

                                <div className="support-form-group">
                                    <label htmlFor="ticket-description-input">Description &amp; Details *</label>
                                    <textarea
                                        id="ticket-description-input"
                                        rows={4}
                                        placeholder="Please provide full details about your issue, question, or request..."
                                        value={ticketDescription}
                                        onChange={(e) => setTicketDescription(e.target.value)}
                                        aria-label="Ticket Description"
                                        required
                                    />
                                </div>

                                <div className="support-form-actions">
                                    <button
                                        type="submit"
                                        className="support-submit-btn"
                                        disabled={submittingTicket}
                                    >
                                        {submittingTicket ? (
                                            <>
                                                <RefreshCw size={15} className="spin-icon" />
                                                <span>Submitting Ticket...</span>
                                            </>
                                        ) : (
                                            <>
                                                <Send size={15} />
                                                <span>Submit Ticket</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </form>
                        </div>

                        <div className="support-ticket-list-card">
                            <div className="support-card-header flex-between">
                                <div className="flex-align-gap">
                                    <Ticket size={20} className="text-primary" />
                                    <div>
                                        <h3>My Support Tickets</h3>
                                        <p>Track your submitted inquiries and responses.</p>
                                    </div>
                                </div>

                                <div className="support-ticket-search-wrap">
                                    <Search size={14} />
                                    <input
                                        type="text"
                                        placeholder="Search tickets..."
                                        value={ticketSearch}
                                        onChange={(e) => setTicketSearch(e.target.value)}
                                        aria-label="Search tickets"
                                    />
                                </div>
                            </div>

                            {ticketError && (
                                <div className="ticket-form-error" style={{ margin: "10px 16px" }}>
                                    <AlertCircle size={14} />
                                    <span>{ticketError}</span>
                                </div>
                            )}

                            {!token && (
                                <div className="support-form-alert" style={{ margin: "10px 16px", background: "#eff6ff", color: "#1e40af" }}>
                                    <AlertCircle size={14} />
                                    <span>Sign in to sync your support tickets across devices.</span>
                                </div>
                            )}

                            {loadingTickets ? (
                                <div className="support-loading-state">
                                    <RefreshCw size={28} className="spin-icon" />
                                    <p>Loading your support tickets...</p>
                                </div>
                            ) : filteredTickets.length === 0 ? (
                                <div className="support-empty-state">
                                    <Inbox size={40} className="empty-icon" />
                                    <h4>No Support Tickets Found</h4>
                                    <p>
                                        {ticketSearch
                                            ? "No tickets match your search criteria."
                                            : "You haven't submitted any support tickets yet. Use the form on the left to submit an inquiry."}
                                    </p>
                                </div>
                            ) : (
                                <div className="support-tickets-items">
                                    {filteredTickets.map((t) => {
                                        const tId = t.ticketId || t.id;
                                        const status = t.status || "Open";
                                        const category = t.category || "General Inquiry";
                                        const dateStr = t.createdAt
                                            ? new Date(t.createdAt).toLocaleDateString("en-IN", {
                                                  month: "short",
                                                  day: "numeric",
                                                  year: "numeric",
                                              })
                                            : "Recent";

                                        return (
                                            <div key={tId} className="support-ticket-item">
                                                <div className="ticket-item-top">
                                                    <div className="ticket-item-ref">
                                                        <strong>#{tId}</strong>
                                                        <span className="ticket-category-pill">{category}</span>
                                                        {t.orderId && (
                                                            <Link to={`/track-order/${t.orderId}`} className="ticket-order-tag">
                                                                Order #{t.orderId}
                                                            </Link>
                                                        )}
                                                    </div>

                                                    <span className={`ticket-status-pill ${status.toLowerCase().replace(/\s+/g, "-")}`}>
                                                        {status}
                                                    </span>
                                                </div>

                                                <h4 className="ticket-subject">{t.subject}</h4>
                                                <p className="ticket-snippet">{t.lastMessage || t.description || t.message || "No description provided."}</p>

                                                <div className="ticket-item-footer">
                                                    <span className="ticket-date">
                                                        <Clock size={12} /> {dateStr}
                                                    </span>

                                                    <button
                                                        type="button"
                                                        className="ticket-open-chat-btn"
                                                        onClick={() => handleOpenTicketChat(t)}
                                                    >
                                                        <MessageCircle size={14} /> Open Conversation
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* =========================================================
                    TAB 2: LIVE CHAT WITH ADMIN / ASSISTANT
                ========================================================= */}
                {activeTab === "chat" && (
                    <div className="support-chat-full-layout">
                        <div className="support-chat-card-enhanced">
                            {/* Chat Header */}
                            <div className="support-chat-header">
                                <div className="support-chat-header-info">
                                    <div className="support-chat-avatar">
                                        <Headphones size={22} />
                                    </div>
                                    <div>
                                        <h3>
                                            {selectedTicketId ? `Ticket #${selectedTicketId} Discussion` : "ShopKart Live Support Chat"}
                                        </h3>
                                        <p>
                                            <span
                                                className="support-online-dot"
                                                style={{
                                                    background:
                                                        connectionStatus === "connected"
                                                            ? "#22c55e"
                                                            : connectionStatus === "disconnected"
                                                                ? "#ef4444"
                                                                : "#f59e0b",
                                                }}
                                            />
                                            {connectionStatus === "connected"
                                                ? adminConnected
                                                    ? "Connected · Live Dialogue with Admin Active"
                                                    : "Connected · AI Assistant & Live Queue"
                                                : connectionStatus === "disconnected"
                                                    ? "Disconnected · Offline"
                                                    : connectionStatus === "connecting"
                                                        ? "Connecting to Support..."
                                                        : "Reconnecting to Support..."}
                                        </p>
                                    </div>
                                </div>

                                <div className="support-chat-header-controls">
                                    {selectedTicketId && (
                                        <button
                                            type="button"
                                            className="support-header-action-btn"
                                            onClick={() => {
                                                setSelectedTicketId("");
                                                setSelectedOrderId("");
                                            }}
                                        >
                                            Back to General Chat
                                        </button>
                                    )}

                                    {!adminConnected && (
                                        <button
                                            type="button"
                                            className="connect-admin-cta-btn"
                                            onClick={handleConnectAdmin}
                                        >
                                            Connect to Admin
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Context Order Selector */}
                            <div className="support-chat-context-bar">
                                <label htmlFor="support-chat-order-select">Inquiry Topic:</label>
                                <select
                                    id="support-chat-order-select"
                                    value={selectedOrderId}
                                    onChange={(e) => {
                                        setSelectedTicketId("");
                                        setSelectedOrderId(e.target.value);
                                    }}
                                    aria-label="Inquiry Topic and Order Selection"
                                >
                                    <option value="">General Inquiries &amp; Help</option>
                                    {orders.map((o) => {
                                        const id = o.orderId || o.id;
                                        return (
                                            <option key={id} value={id}>
                                                Order #{id} ({o.orderStatus || "Processing"})
                                            </option>
                                        );
                                    })}
                                </select>

                                {selectedOrderId && (
                                    <Link to={`/track-order/${selectedOrderId}`} className="support-order-quicklink">
                                        <ExternalLink size={12} /> View Shipment Tracking
                                    </Link>
                                )}
                            </div>

                            {chatError && (
                                <div className="support-chat-error-strip">
                                    <AlertCircle size={14} />
                                    <span>{chatError}</span>
                                    <button type="button" onClick={loadActiveChatHistory}>
                                        Refresh
                                    </button>
                                </div>
                            )}

                            {/* Chat Messages Timeline */}
                            <div className="support-chat-messages-container">
                                {hasMoreMessages && (
                                    <button
                                        type="button"
                                        className="support-load-older-btn"
                                        onClick={handleLoadOlder}
                                        disabled={loadingOlder}
                                    >
                                        {loadingOlder ? "Loading earlier messages..." : "Load earlier messages"}
                                    </button>
                                )}

                                {loadingChat && messages.length === 0 ? (
                                    <div className="support-chat-empty-msg">
                                        <RefreshCw size={28} className="spin-icon" />
                                        <p>Loading conversation history...</p>
                                    </div>
                                ) : messages.length === 0 ? (
                                    <div className="support-chat-empty-msg">
                                        <MessageCircle size={40} className="empty-chat-icon" />
                                        <h4>Start a Live Conversation</h4>
                                        <p>
                                            Ask about order tracking, cancellations, refunds, or click 'Connect to Admin' to speak with a store manager.
                                        </p>
                                    </div>
                                ) : (
                                    messages.map((m) => {
                                        const isCustomer = m.sender === "customer";
                                        const isAdmin = m.sender === "support" || m.sender === "admin";
                                        const isSystem = m.sender === "system";
                                        const deliveryStatus = m.deliveryStatus || "sent";

                                        return (
                                            <div
                                                key={m.id || m._id}
                                                className={`chat-bubble-row ${
                                                    isCustomer
                                                        ? "customer"
                                                        : isAdmin
                                                          ? "admin"
                                                          : isSystem
                                                            ? "system"
                                                            : "ai"
                                                }`}
                                            >
                                                {!isSystem && (
                                                    <div className="chat-bubble-sender-name">
                                                        {isCustomer ? (
                                                            <span>You</span>
                                                        ) : isAdmin ? (
                                                            <>
                                                                <ShieldCheck size={13} className="text-admin" />
                                                                <span className="admin-badge-pill">
                                                                    {m.senderName || m.adminName || "ShopKart Support Executive"}
                                                                </span>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <Bot size={13} className="text-ai" />
                                                                <span>ShopKart Assistant</span>
                                                            </>
                                                        )}
                                                    </div>
                                                )}

                                                <div className={`chat-bubble-content ${deliveryStatus === "failed" ? "msg-failed" : ""}`}>
                                                    {m.message}

                                                    {m.connectAdmin && !adminConnected && (
                                                        <div className="chat-bubble-action-wrap">
                                                            <button
                                                                type="button"
                                                                className="connect-admin-cta-btn"
                                                                onClick={handleConnectAdmin}
                                                            >
                                                                Connect to Admin Now
                                                            </button>
                                                        </div>
                                                    )}
                                                </div>

                                                {!isSystem && (
                                                    <div className="chat-bubble-meta-row">
                                                        {m.createdAt && (
                                                            <span className="chat-bubble-time">
                                                                {new Date(m.createdAt).toLocaleTimeString([], {
                                                                    hour: "2-digit",
                                                                    minute: "2-digit",
                                                                })}
                                                            </span>
                                                        )}
                                                        {isCustomer && deliveryStatus === "sending" && (
                                                            <span className="chat-delivery-state">
                                                                <Clock size={10} /> Sending
                                                            </span>
                                                        )}
                                                        {isCustomer && deliveryStatus === "sent" && (
                                                            <span className="chat-delivery-state sent">
                                                                <Check size={10} /> Delivered
                                                            </span>
                                                        )}
                                                        {isCustomer && deliveryStatus === "failed" && (
                                                            <button
                                                                type="button"
                                                                className="chat-delivery-retry-btn"
                                                                onClick={() => handleRetryMessage(m)}
                                                            >
                                                                <RotateCw size={10} /> Failed · Retry
                                                            </button>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                )}

                                {(isTyping || adminTyping) && (
                                    <div className="chat-typing-indicator">
                                        <span className="chat-typing-dot" />
                                        <span className="chat-typing-dot" />
                                        <span className="chat-typing-dot" />
                                    </div>
                                )}

                                <div ref={messagesEndRef} />
                            </div>

                            {/* Quick Prompts Bar */}
                            <div className="customer-service-quick-prompts">
                                <button
                                    type="button"
                                    className="quick-prompt-btn"
                                    disabled={isSendingChat}
                                    onClick={() => handleSendChatMessage("Where is my order?")}
                                >
                                    📦 Track Order
                                </button>
                                <button
                                    type="button"
                                    className="quick-prompt-btn"
                                    disabled={isSendingChat}
                                    onClick={() => handleSendChatMessage("When will my package be delivered?")}
                                >
                                    🚚 Delivery Date
                                </button>
                                <button
                                    type="button"
                                    className="quick-prompt-btn"
                                    disabled={isSendingChat}
                                    onClick={() => handleSendChatMessage("How do I return or replace an item?")}
                                >
                                    🔄 Return / Replace
                                </button>
                                <button
                                    type="button"
                                    className="quick-prompt-btn"
                                    onClick={handleConnectAdmin}
                                >
                                    👤 Talk with Admin
                                </button>
                            </div>

                            {/* Chat Input Bar */}
                            <form
                                className="support-chat-form"
                                onSubmit={(e) => {
                                    e.preventDefault();
                                    handleSendChatMessage();
                                }}
                            >
                                <input
                                    id="support-chat-input-field"
                                    type="text"
                                    value={chatInput}
                                    onChange={(e) => setChatInput(e.target.value)}
                                    placeholder="Type your question or message to customer support..."
                                    aria-label="Customer support message"
                                />
                                <button
                                    type="submit"
                                    disabled={!chatInput.trim() || isSendingChat}
                                    aria-label="Send message"
                                >
                                    <Send size={16} />
                                    <span>{isSendingChat ? "Sending..." : "Send"}</span>
                                </button>
                            </form>
                        </div>
                    </div>
                )}
            </main>

            <footer className="home-footer">
                <div className="home-footer-container">
                    <div className="home-footer-bottom">
                        <div className="home-footer-bottom-left">
                            <p className="home-footer-copyright">
                                &copy; 2026 ShopKart. All rights reserved.
                            </p>
                            <div className="home-footer-security-badges">
                                <span className="home-footer-badge">
                                    <ShieldCheck size={13} aria-hidden="true" />
                                    <span>100% Genuine Products</span>
                                </span>
                            </div>
                        </div>

                        <div className="home-footer-bottom-right">
                            <p className="home-footer-tagline">
                                Dedicated Customer Care &amp; Support
                            </p>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}

export default SupportPage;
