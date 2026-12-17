import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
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
    Search
} from "lucide-react";

import CustomerHeader from "./CustomerHeader";
import {
    getChatKey,
    getChatMessages,
    sendCustomerMessage,
    sendSystemOrAiMessage,
    subscribeToChat,
    createAdminSupportAlert,
    getCurrentCustomer,
    getCustomerRecentOrders,
    getShopKartAiReply,
    playChatChime,
    fetchBackendTickets,
    createBackendTicket,
    syncBackendChat,
    startChatPolling,
    stopChatPolling,
} from "../../services/customerServiceChat";

import "./SupportPage.css";
import "./HomeFooter.css";

function SupportPage() {
    const navigate = useNavigate();
    const customer = getCurrentCustomer();
    const token = localStorage.getItem("shopkartToken");

    // Active primary tab: "tickets" or "chat"
    const [activeTab, setActiveTab] = useState("tickets");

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
    const [selectedOrderId, setSelectedOrderId] = useState("");
    const [selectedTicketId, setSelectedTicketId] = useState("");
    const [messages, setMessages] = useState([]);
    const [chatInput, setChatInput] = useState("");
    const [adminConnected, setAdminConnected] = useState(false);
    const [isTyping, setIsTyping] = useState(false);

    const messagesEndRef = useRef(null);

    // Compute active chatKey
    const currentChatKey = selectedTicketId
        ? `shopkartSupportChats_${selectedTicketId}_${selectedOrderId || "general"}`
        : getChatKey({
              orderId: selectedOrderId,
              userEmail: customer.email,
          });

    // 1. Load Recent Orders & Support Tickets
    const loadTickets = async () => {
        setLoadingTickets(true);
        setTicketError("");
        try {
            const backendTickets = await fetchBackendTickets();
            if (backendTickets && backendTickets.length > 0) {
                setTickets(backendTickets);
            } else {
                // Fallback to local storage requests
                const local = JSON.parse(localStorage.getItem("shopkartSupportRequests") || "[]");
                setTickets(local);
            }
        } catch {
            setTicketError("Unable to retrieve support tickets.");
            const local = JSON.parse(localStorage.getItem("shopkartSupportRequests") || "[]");
            setTickets(local);
        } finally {
            setLoadingTickets(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            const recent = getCustomerRecentOrders();
            setOrders(recent);
            loadTickets();
        }, 0);

        const handleSync = () => loadTickets();
        window.addEventListener("shopkart-support-requests-updated", handleSync);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("shopkart-support-requests-updated", handleSync);
        };
    }, []);

    // 2. Load Messages & Subscribe to Active Chat Thread
    useEffect(() => {
        const timer = setTimeout(() => {
            const msgs = getChatMessages(currentChatKey);
            setMessages(msgs);

            const hasAdmin = msgs.some(
                (m) => m.sender === "support" || m.sender === "admin"
            );
            setAdminConnected(hasAdmin);
        }, 0);

        // Background sync with MongoDB
        syncBackendChat(currentChatKey).then((synced) => {
            if (synced && synced.length > 0) {
                setMessages(synced);
                const hasAdminNow = synced.some(
                    (m) => m.sender === "support" || m.sender === "admin"
                );
                setAdminConnected(hasAdminNow);
            }
        });

        // Real-time listener
        const unsubscribe = subscribeToChat(currentChatKey, (updatedMsgs, newMsg) => {
            setMessages(updatedMsgs);
            if (newMsg && (newMsg.sender === "support" || newMsg.sender === "admin")) {
                setAdminConnected(true);
                playChatChime("admin");
            }
        });

        // Background polling for cross-client / multi-device synchronization
        let stopPolling = () => {};
        if (activeTab === "chat") {
            stopPolling = startChatPolling(currentChatKey, (updatedMsgs, newMsg) => {
                setMessages(updatedMsgs);
                if (newMsg && (newMsg.sender === "support" || newMsg.sender === "admin")) {
                    setAdminConnected(true);
                    playChatChime("admin");
                }
            }, 2500);
        } else {
            stopChatPolling(currentChatKey);
        }

        return () => {
            clearTimeout(timer);
            unsubscribe();
            stopPolling();
            stopChatPolling(currentChatKey);
        };
    }, [currentChatKey, activeTab]);

    // 3. Scroll to bottom of chat
    useEffect(() => {
        if (activeTab === "chat" && messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages, isTyping, activeTab]);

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
            if (token) {
                const created = await createBackendTicket(ticketData);
                setTicketFormSuccess(`Support Ticket #${created.ticketId} created successfully! Our team will respond shortly.`);
                setTickets((prev) => [created, ...prev]);

                // Also update local storage for cross-client sync
                const localRequests = JSON.parse(localStorage.getItem("shopkartSupportRequests") || "[]");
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
                    status: created.status || "Open",
                    priority: created.priority || "Medium",
                    createdAt: created.createdAt || new Date().toISOString(),
                    adminRead: false,
                });
                localStorage.setItem("shopkartSupportRequests", JSON.stringify(localRequests));
                window.dispatchEvent(new Event("shopkart-support-requests-updated"));
            } else {
                // Unauthenticated fallback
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
                const localRequests = JSON.parse(localStorage.getItem("shopkartSupportRequests") || "[]");
                localRequests.unshift(newReq);
                localStorage.setItem("shopkartSupportRequests", JSON.stringify(localRequests));
                setTickets((prev) => [newReq, ...prev]);
                setTicketFormSuccess(`Support Ticket #${fallbackId} created!`);
            }

            // Reset form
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
        setSelectedTicketId(tId);
        setSelectedOrderId(ticket.orderId || "");
        setActiveTab("chat");
    };

    // 6. Send Chat Message
    const handleSendChatMessage = (textToSend = null) => {
        const text = (textToSend !== null ? textToSend : chatInput).trim();
        if (!text) return;

        setChatInput("");

        const newMsg = sendCustomerMessage({
            chatKey: currentChatKey,
            message: text,
            orderId: selectedOrderId,
            ticketId: selectedTicketId,
            customerName: customer.name,
            customerEmail: customer.email,
        });

        if (newMsg) {
            setMessages((prev) => {
                if (prev.some((m) => m.id === newMsg.id)) return prev;
                return [...prev, newMsg];
            });
        }

        const orderObj = orders.find((o) => String(o.orderId || o.id) === String(selectedOrderId));
        const aiEvaluation = getShopKartAiReply(text, {
            order: orderObj,
            orderId: selectedOrderId,
        });

        if (aiEvaluation.connectAdmin) {
            setIsTyping(true);
            window.setTimeout(() => {
                setIsTyping(false);
                const aiMsg = sendSystemOrAiMessage({
                    chatKey: currentChatKey,
                    message: aiEvaluation.message,
                    sender: "ai",
                    extra: { connectAdmin: true },
                });
                if (aiMsg) {
                    setMessages((prev) => {
                        if (prev.some((m) => m.id === aiMsg.id)) return prev;
                        return [...prev, aiMsg];
                    });
                }
            }, 600);
        } else if (!adminConnected) {
            setIsTyping(true);
            window.setTimeout(() => {
                setIsTyping(false);
                const aiMsg = sendSystemOrAiMessage({
                    chatKey: currentChatKey,
                    message: aiEvaluation.message,
                    sender: "ai",
                });
                if (aiMsg) {
                    setMessages((prev) => {
                        if (prev.some((m) => m.id === aiMsg.id)) return prev;
                        return [...prev, aiMsg];
                    });
                }
            }, 700);
        }
    };

    // 7. Connect to Human Admin
    const handleConnectAdmin = () => {
        setAdminConnected(true);
        const sysMsg = sendSystemOrAiMessage({
            chatKey: currentChatKey,
            message:
                "Connecting you with ShopKart Admin Support. An executive has been alerted and will respond right here.",
            sender: "system",
        });

        if (sysMsg) {
            setMessages((prev) => {
                if (prev.some((m) => m.id === sysMsg.id)) return prev;
                return [...prev, sysMsg];
            });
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
                        {/* LEFT COLUMN: Create Ticket Form */}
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

                        {/* RIGHT COLUMN: Ticket History List */}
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
                                        const dateStr = t.createdAt ? new Date(t.createdAt).toLocaleDateString("en-IN", { month: "short", day: "numeric", year: "numeric" }) : "Recent";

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
                                                <p className="ticket-snippet">{t.description || t.message || "No description provided."}</p>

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
                                            <span className="support-online-dot" />
                                            {adminConnected
                                                ? "ShopKart Support Executive is Active"
                                                : "AI Assistant & Live Queue Active"}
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
                                    onChange={(e) => setSelectedOrderId(e.target.value)}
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

                            {/* Chat Messages Timeline */}
                            <div className="support-chat-messages-container">
                                {messages.length === 0 ? (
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

                                                <div className="chat-bubble-content">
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

                                                {!isSystem && m.createdAt && (
                                                    <span className="chat-bubble-time">
                                                        {new Date(m.createdAt).toLocaleTimeString([], {
                                                            hour: "2-digit",
                                                            minute: "2-digit",
                                                        })}
                                                    </span>
                                                )}
                                            </div>
                                        );
                                    })
                                )}

                                {isTyping && (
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
                                    onClick={() => handleSendChatMessage("Where is my order?")}
                                >
                                    📦 Track Order
                                </button>
                                <button
                                    type="button"
                                    className="quick-prompt-btn"
                                    onClick={() => handleSendChatMessage("When will my package be delivered?")}
                                >
                                    🚚 Delivery Date
                                </button>
                                <button
                                    type="button"
                                    className="quick-prompt-btn"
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
                                    disabled={!chatInput.trim()}
                                    aria-label="Send message"
                                >
                                    <Send size={16} />
                                    <span>Send</span>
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
