import { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "react-router-dom";
import {
    MessageCircle,
    X,
    Minus,
    Send,
    Bot,
    ShieldCheck,
    Headphones,
    Sparkles,
    AlertCircle,
    RotateCw,
    Check,
    Clock,
} from "lucide-react";

import {
    getChatKey,
    getChatMessages,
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
} from "../../services/customerServiceChat";
import {
    getSocketStatus,
    refreshSupportSocketAuth,
    subscribeToSocketStatus,
} from "../../services/socketClient";

import "./CustomerServiceWidget.css";

function CustomerServiceWidget() {
    const location = useLocation();

    const [isOpen, setIsOpen] = useState(false);
    const [customer, setCustomer] = useState(() => getCurrentCustomer());
    const [orders, setOrders] = useState(() => getCustomerRecentOrders());
    const [selectedOrderId, setSelectedOrderId] = useState("");
    const currentChatKey = getChatKey({
        orderId: selectedOrderId,
        userEmail: customer.email,
    });
    const [messages, setMessages] = useState(() => getChatMessages(currentChatKey));
    const [loadingHistory, setLoadingHistory] = useState(false);
    const [loadingOlder, setLoadingOlder] = useState(false);
    const [hasMoreMessages, setHasMoreMessages] = useState(false);
    const [chatError, setChatError] = useState("");
    const [inputText, setInputText] = useState("");
    const [isSending, setIsSending] = useState(false);
    const [isTyping, setIsTyping] = useState(false);
    const [adminTyping, setAdminTyping] = useState(false);
    const [adminConnected, setAdminConnected] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [connectionStatus, setConnectionStatus] = useState(() => getSocketStatus("customer"));

    const messagesEndRef = useRef(null);
    const inputRef = useRef(null);
    const inFlightSendRef = useRef(false);
    const isMountedRef = useRef(true);
    const lastChimeIdRef = useRef("");

    useEffect(() => {
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
        };
    }, []);

    // Refresh customer identity & real orders on mount and auth changes (login / logout / account switch)
    const syncCustomerContext = useCallback(async () => {
        const nextCustomer = getCurrentCustomer();
        if (isMountedRef.current) {
            setCustomer(nextCustomer);
            setSelectedOrderId("");
        }
        refreshSupportSocketAuth("customer");
        const liveOrders = await fetchCustomerOrders();
        if (isMountedRef.current) {
            setOrders(liveOrders);
        }
    }, []);

    useEffect(() => {
        syncCustomerContext();

        const handleAuthChange = () => {
            syncCustomerContext();
        };

        window.addEventListener("shopkartAuthChanged", handleAuthChange);
        window.addEventListener("shopkartUserUpdated", handleAuthChange);
        window.addEventListener("shopkart-orders-updated", handleAuthChange);

        return () => {
            window.removeEventListener("shopkartAuthChanged", handleAuthChange);
            window.removeEventListener("shopkartUserUpdated", handleAuthChange);
            window.removeEventListener("shopkart-orders-updated", handleAuthChange);
        };
    }, [syncCustomerContext]);

    // Track real-time Socket.IO & browser online status (4 states: connected, connecting, reconnecting, disconnected)
    useEffect(() => {
        const unsubStatus = subscribeToSocketStatus(({ role, status }) => {
            if (role === "customer" && isMountedRef.current) {
                const nextStatus = typeof navigator !== "undefined" && !navigator.onLine ? "disconnected" : status;
                setConnectionStatus(nextStatus);
                if (nextStatus === "connected") {
                    setChatError("");
                }
            }
        }, "customer");
        const handleOnline = () => {
            if (isMountedRef.current) {
                setConnectionStatus(getSocketStatus("customer"));
                setChatError("");
            }
        };
        const handleOffline = () => {
            if (isMountedRef.current) {
                setConnectionStatus("disconnected");
            }
        };
        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);
        return () => {
            unsubStatus();
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, []);

    // Load history from MongoDB + subscribe to Socket.IO real-time updates
    const loadInitialHistory = useCallback(async () => {
        setChatError("");
        const cached = getChatMessages(currentChatKey);
        setMessages(cached);
        setAdminConnected(cached.some((m) => m.sender === "support" || m.sender === "admin"));

        if (cached.length === 0) {
            setLoadingHistory(true);
        }

        const res = await fetchChatHistory(currentChatKey, { role: "customer", limit: 50 });
        if (!isMountedRef.current) return;
        setLoadingHistory(false);

        if (res.ok) {
            setMessages(res.messages);
            setHasMoreMessages(res.hasMore);
            setUnreadCount(isOpen ? 0 : res.unreadCountCustomer || 0);
            const hasAdminReply = res.messages.some(
                (m) => m.sender === "support" || m.sender === "admin" || m.connectAdmin === true
            );
            setAdminConnected(hasAdminReply || res.status === "Waiting for Admin" || res.status === "In Progress");
            if (isOpen && res.unreadCountCustomer > 0) {
                markChatAsRead({ chatKey: currentChatKey, role: "customer" });
            }
        } else if (res.status === 401) {
            setChatError("Session expired. Please log in again for live support.");
        } else if (res.error) {
            setChatError(res.error);
        }
    }, [currentChatKey, isOpen]);

    useEffect(() => {
        const initTimer = setTimeout(() => {
            loadInitialHistory();
        }, 0);

        const unsubscribeLocal = subscribeToChat(currentChatKey, (updatedMessages) => {
            if (isMountedRef.current) {
                setMessages(updatedMessages);
            }
        });

        const unsubscribeRealtime = subscribeToRealtimeChat(currentChatKey, {
            role: "customer",
            onMessagesUpdated: (syncedMessages, newMsg) => {
                if (!isMountedRef.current) return;
                setMessages(syncedMessages);
                setChatError("");

                if (newMsg && (newMsg.sender === "support" || newMsg.sender === "admin")) {
                    setAdminConnected(true);
                    setAdminTyping(false);
                    if (newMsg.id !== lastChimeIdRef.current) {
                        lastChimeIdRef.current = newMsg.id;
                        playChatChime("admin");
                    }
                    if (isOpen) {
                        markChatAsRead({ chatKey: currentChatKey, role: "customer" });
                    } else {
                        setUnreadCount((prev) => prev + 1);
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
            clearTimeout(initTimer);
            unsubscribeLocal();
            unsubscribeRealtime();
        };
    }, [currentChatKey, isOpen, loadInitialHistory]);

    // Scroll to bottom when messages change
    useEffect(() => {
        if (isOpen && !loadingOlder && messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages.length, isOpen, isTyping, adminTyping, loadingOlder]);

    // Focus input and clear unread badge on open
    useEffect(() => {
        if (isOpen) {
            const timer = setTimeout(() => {
                setUnreadCount(0);
                markChatAsRead({ chatKey: currentChatKey, role: "customer" });
                inputRef.current?.focus();
            }, 80);
            return () => clearTimeout(timer);
        }
    }, [isOpen, currentChatKey]);

    // Handle Escape key to close chat window
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === "Escape" && isOpen) {
                setIsOpen(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [isOpen]);

    const handleLoadOlder = async () => {
        if (loadingOlder || !hasMoreMessages || messages.length === 0) return;
        setLoadingOlder(true);
        const oldestTime = messages[0]?.createdAt;
        const res = await fetchChatHistory(currentChatKey, {
            role: "customer",
            limit: 40,
            before: oldestTime,
        });
        if (isMountedRef.current) {
            setLoadingOlder(false);
            if (res.ok) {
                setMessages(res.messages);
                setHasMoreMessages(res.hasMore);
            }
        }
    };

    const handleSendMessage = async (textToSend = null) => {
        const text = (textToSend !== null ? textToSend : inputText).trim();
        if (!text || inFlightSendRef.current) return;

        inFlightSendRef.current = true;
        setIsSending(true);
        setChatError("");
        if (textToSend === null) setInputText("");

        const newCustomerMsg = sendCustomerMessage({
            chatKey: currentChatKey,
            message: text,
            orderId: selectedOrderId,
            customerName: customer.name,
            customerEmail: customer.email,
            needAdmin: false,
        });

        if (newCustomerMsg && isMountedRef.current) {
            setMessages((prev) => {
                if (prev.some((m) => m.id === newCustomerMsg.id)) return prev;
                return [...prev, newCustomerMsg];
            });
        }

        let messageDelivered = true;
        if (newCustomerMsg?.deliveryPromise) {
            const deliveryRes = await newCustomerMsg.deliveryPromise;
            messageDelivered = Boolean(deliveryRes?.ok);
            if (!deliveryRes?.ok && isMountedRef.current) {
                setChatError(deliveryRes?.error || "Message failed to send. You can retry below.");
            }
            if (isMountedRef.current) {
                setMessages(getChatMessages(currentChatKey));
            }
        }

        inFlightSendRef.current = false;
        if (isMountedRef.current) {
            setIsSending(false);
        }

        // Only trigger AI Assistant when backend delivery succeeded (so AI never masks offline delivery errors)
        const asksForAdmin = /\b(admin|human|agent|person|representative|executive|manager)\b/i.test(text);
        if (messageDelivered && (!adminConnected || asksForAdmin)) {
            const orderObj = orders.find((o) => String(o.orderId || o.id) === String(selectedOrderId));
            if (isMountedRef.current) setIsTyping(true);
            const aiResult = await requestShopKartAiReply({
                chatKey: currentChatKey,
                message: text,
                orderId: selectedOrderId,
                order: orderObj,
                requestMsgId: newCustomerMsg?.id || "",
            });
            if (isMountedRef.current) {
                setIsTyping(false);
                if (aiResult?.chatMessage) {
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
                setChatError(res.error || "Retry failed. Please check your connection.");
            }
        }
    };

    const handleConnectAdmin = async () => {
        setChatError("");
        const sysMsg = sendSystemOrAiMessage({
            chatKey: currentChatKey,
            message:
                "Connecting you with a ShopKart Admin. A customer support representative has been alerted and will join shortly.",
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
                setChatError(res?.error || "Unable to reach Admin Support right now. Please retry once connected.");
                return;
            }
        }

        if (isMountedRef.current) {
            setAdminConnected(true);
        }

        createAdminSupportAlert({
            chatKey: currentChatKey,
            orderId: selectedOrderId,
            customerName: customer.name,
            customerEmail: customer.email,
            message: `Customer ${customer.name} connected to live support from chat widget.`,
        });

        playChatChime("message");
    };

    const handleKeyDown = (event) => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            handleSendMessage();
        }
    };

    if (location.pathname.startsWith("/admin")) {
        return null;
    }

    return (
        <div className="customer-service-widget-container">
            {!isOpen ? (
                <button
                    type="button"
                    className="customer-service-launcher-btn"
                    onClick={() => setIsOpen(true)}
                    aria-label="Open Customer Service Chat"
                >
                    <div className="launcher-icon-wrap">
                        <MessageCircle size={22} />
                        {unreadCount > 0 && (
                            <span className="launcher-unread-badge">
                                {unreadCount > 9 ? "9+" : unreadCount}
                            </span>
                        )}
                    </div>
                    <span>Need Help? Chat</span>
                </button>
            ) : (
                <div className="customer-service-window">
                    {/* Header */}
                    <div className="customer-service-header">
                        <div className="customer-service-header-left">
                            <div className="customer-service-avatar">
                                <Headphones size={22} />
                            </div>
                            <div className="customer-service-header-titles">
                                <h3>Customer Support</h3>
                                <div className="customer-service-status">
                                    <span
                                        className="status-dot-active"
                                        style={{
                                            background:
                                                connectionStatus === "connected"
                                                    ? "#22c55e"
                                                    : connectionStatus === "disconnected"
                                                        ? "#ef4444"
                                                        : "#f59e0b",
                                        }}
                                    />
                                    <span>
                                        {connectionStatus === "connected"
                                            ? adminConnected
                                                ? "Connected · Admin Live"
                                                : "Connected"
                                            : connectionStatus === "disconnected"
                                                ? "Disconnected"
                                                : connectionStatus === "connecting"
                                                    ? "Connecting..."
                                                    : "Reconnecting..."}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="customer-service-header-actions">
                            <button
                                type="button"
                                className="header-icon-btn"
                                title="Minimize chat"
                                aria-label="Minimize chat"
                                onClick={() => setIsOpen(false)}
                            >
                                <Minus size={16} />
                            </button>
                            <button
                                type="button"
                                className="header-icon-btn"
                                title="Close chat"
                                aria-label="Close chat"
                                onClick={() => setIsOpen(false)}
                            >
                                <X size={16} />
                            </button>
                        </div>
                    </div>

                    {/* Order / Topic Selector */}
                    <div className="customer-service-context-bar">
                        <label htmlFor="customer-service-order-select" className="context-selector-label">Inquiry:</label>
                        <select
                            id="customer-service-order-select"
                            className="context-order-select"
                            value={selectedOrderId}
                            onChange={(e) => setSelectedOrderId(e.target.value)}
                            aria-label="Select order for chat assistance"
                        >
                            <option value="">General Support</option>
                            {orders.map((o) => {
                                const id = o.orderId || o.id;
                                return (
                                    <option key={id} value={id}>
                                        Order #{id}
                                    </option>
                                );
                            })}
                        </select>
                    </div>

                    {/* Admin Connect Ribbon */}
                    <div className="customer-service-admin-ribbon">
                        <span>
                            {adminConnected
                                ? "💬 Live dialogue with Admin"
                                : "Need a human agent?"}
                        </span>
                        {!adminConnected ? (
                            <button
                                type="button"
                                className="connect-admin-cta-btn"
                                onClick={handleConnectAdmin}
                            >
                                Connect to Admin
                            </button>
                        ) : (
                            <span
                                style={{
                                    fontSize: "11px",
                                    fontWeight: 600,
                                    color:
                                        connectionStatus === "connected"
                                            ? "#15803d"
                                            : connectionStatus === "disconnected"
                                                ? "#dc2626"
                                                : "#d97706",
                                }}
                            >
                                {connectionStatus === "connected"
                                    ? "● Active"
                                    : connectionStatus === "disconnected"
                                        ? "● Disconnected"
                                        : connectionStatus === "connecting"
                                            ? "● Connecting..."
                                            : "● Reconnecting..."}
                            </span>
                        )}
                    </div>

                    {/* Error Banner */}
                    {chatError && (
                        <div className="chat-widget-error-banner">
                            <AlertCircle size={14} />
                            <span>{chatError}</span>
                            <button
                                type="button"
                                className="chat-error-retry-btn"
                                onClick={loadInitialHistory}
                            >
                                Refresh
                            </button>
                        </div>
                    )}

                    {/* Chat Messages */}
                    <div className="customer-service-messages">
                        {hasMoreMessages && (
                            <button
                                type="button"
                                className="chat-load-older-btn"
                                onClick={handleLoadOlder}
                                disabled={loadingOlder}
                            >
                                {loadingOlder ? "Loading older messages..." : "Load older messages"}
                            </button>
                        )}

                        {loadingHistory && messages.length === 0 ? (
                            <div className="customer-service-empty-state">
                                <div className="chat-loading-spinner" />
                                <p>Loading conversation...</p>
                            </div>
                        ) : messages.length === 0 ? (
                            <div className="customer-service-empty-state">
                                <div className="empty-state-icon">
                                    <Sparkles size={36} color="#3b82f6" />
                                </div>
                                <h4>How can we help you?</h4>
                                <p>
                                    Ask any questions about orders, deliveries, returns, or click
                                    'Connect to Admin' to chat directly with our store team.
                                </p>
                            </div>
                        ) : (
                            messages.map((item) => {
                                const isCustomer = item.sender === "customer";
                                const isAdmin =
                                    item.sender === "support" || item.sender === "admin";
                                const isSystem = item.sender === "system";
                                const deliveryStatus = item.deliveryStatus || "sent";

                                return (
                                    <div
                                        key={item.id || item._id}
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
                                                        <ShieldCheck size={12} color="#2563eb" />
                                                        <span className="admin-badge-pill">
                                                            {item.senderName || item.adminName || "ShopKart Admin"}
                                                        </span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Bot size={12} color="#6366f1" />
                                                        <span>ShopKart Assistant</span>
                                                    </>
                                                )}
                                            </div>
                                        )}

                                        <div className={`chat-bubble-content ${deliveryStatus === "failed" ? "msg-failed" : ""}`}>
                                            {item.message}

                                            {item.connectAdmin && !adminConnected && (
                                                <div style={{ marginTop: "8px" }}>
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
                                                {item.createdAt && (
                                                    <span className="chat-bubble-time">
                                                        {new Date(item.createdAt).toLocaleTimeString(
                                                            "en-IN",
                                                            {
                                                                hour: "2-digit",
                                                                minute: "2-digit",
                                                            }
                                                        )}
                                                    </span>
                                                )}
                                                {isCustomer && deliveryStatus === "sending" && (
                                                    <span className="chat-delivery-state sending">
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
                                                        onClick={() => handleRetryMessage(item)}
                                                        title={item.errorMessage || "Retry sending"}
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

                    {/* Quick Prompts */}
                    <div className="customer-service-quick-prompts">
                        <button
                            type="button"
                            className="quick-prompt-btn"
                            disabled={isSending}
                            onClick={() => handleSendMessage("Where is my order?")}
                        >
                            📦 Track Order
                        </button>
                        <button
                            type="button"
                            className="quick-prompt-btn"
                            disabled={isSending}
                            onClick={() => handleSendMessage("When will my order arrive?")}
                        >
                            🚚 Delivery Date
                        </button>
                        <button
                            type="button"
                            className="quick-prompt-btn"
                            disabled={isSending}
                            onClick={() => handleSendMessage("How do I return an item?")}
                        >
                            🔄 Return & Refund
                        </button>
                        <button
                            type="button"
                            className="quick-prompt-btn"
                            onClick={handleConnectAdmin}
                        >
                            👤 Talk to Admin
                        </button>
                    </div>

                    {/* Input Form */}
                    <form
                        className="customer-service-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleSendMessage();
                        }}
                    >
                        <input
                            ref={inputRef}
                            type="text"
                            className="customer-service-input"
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Type your message..."
                            aria-label="Customer service message input"
                        />
                        <button
                            type="submit"
                            className="customer-service-send-btn"
                            disabled={!inputText.trim() || isSending}
                            aria-label="Send message"
                        >
                            <Send size={18} />
                        </button>
                    </form>
                </div>
            )}
        </div>
    );
}

export default CustomerServiceWidget;
