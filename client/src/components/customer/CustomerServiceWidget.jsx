import { useState, useEffect, useRef } from "react";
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
} from "lucide-react";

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
    startChatPolling,
    stopChatPolling,
} from "../../services/customerServiceChat";

import "./CustomerServiceWidget.css";

function CustomerServiceWidget() {
    const location = useLocation();

    const [isOpen, setIsOpen] = useState(false);
    const [orders, setOrders] = useState(() => getCustomerRecentOrders());
    const [selectedOrderId, setSelectedOrderId] = useState("");
    const customer = getCurrentCustomer();
    const currentChatKey = getChatKey({
        orderId: selectedOrderId,
        userEmail: customer.email,
    });
    const [messages, setMessages] = useState(() => getChatMessages(currentChatKey));
    const [inputText, setInputText] = useState("");
    const [isTyping, setIsTyping] = useState(false);
    const [adminConnected, setAdminConnected] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);

    const messagesEndRef = useRef(null);
    const inputRef = useRef(null);

    // Load recent orders
    useEffect(() => {
        const timer = setTimeout(() => {
            const recentOrders = getCustomerRecentOrders();
            setOrders(recentOrders);
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    // Load messages, subscribe to real-time chat updates and start active polling
    useEffect(() => {
        const timer = setTimeout(() => {
            const initialMessages = getChatMessages(currentChatKey);
            setMessages(initialMessages);

            // Check if admin has replied in this thread
            const hasAdminReply = initialMessages.some(
                (m) => m.sender === "support" || m.sender === "admin"
            );
            setAdminConnected(hasAdminReply);
        }, 0);

        // Subscribe to live cross-tab/window updates
        const unsubscribe = subscribeToChat(currentChatKey, (updatedMessages, newMsg) => {
            setMessages(updatedMessages);

            if (newMsg && (newMsg.sender === "support" || newMsg.sender === "admin")) {
                setAdminConnected(true);
                playChatChime("admin");

                if (!isOpen) {
                    setUnreadCount((prev) => prev + 1);
                }
            }
        });

        // If widget is open, start polling backend every 2.5s for instant sync
        let stopPolling = () => {};
        if (isOpen) {
            stopPolling = startChatPolling(currentChatKey, (syncedMessages, newMsg) => {
                setMessages(syncedMessages);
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
    }, [currentChatKey, isOpen]);

    // Scroll to bottom when messages change
    useEffect(() => {
        if (isOpen && messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [messages, isOpen, isTyping]);

    // Focus input on open
    useEffect(() => {
        if (isOpen) {
            const timer = setTimeout(() => {
                setUnreadCount(0);
                inputRef.current?.focus();
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [isOpen]);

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

    const handleSendMessage = (textToSend = null) => {
        const text = (textToSend !== null ? textToSend : inputText).trim();
        if (!text) return;

        setInputText("");

        const newCustomerMsg = sendCustomerMessage({
            chatKey: currentChatKey,
            message: text,
            orderId: selectedOrderId,
            customerName: customer.name,
            customerEmail: customer.email,
            needAdmin: false,
        });

        if (newCustomerMsg) {
            setMessages((prev) => {
                if (prev.some((m) => m.id === newCustomerMsg.id)) return prev;
                return [...prev, newCustomerMsg];
            });
        }

        // Selected order object
        const orderObj = orders.find((o) => String(o.orderId || o.id) === String(selectedOrderId));

        // If admin has not joined or user is asking for assistance, evaluate AI response
        const aiEvaluation = getShopKartAiReply(text, {
            order: orderObj,
            orderId: selectedOrderId,
        });

        if (aiEvaluation.connectAdmin) {
            // Customer requested or inquiry needs admin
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
                    setMessages((prev) => [...prev, aiMsg]);
                }
            }, 600);
        } else if (!adminConnected) {
            // Provide instant AI answer
            setIsTyping(true);
            window.setTimeout(() => {
                setIsTyping(false);
                const aiMsg = sendSystemOrAiMessage({
                    chatKey: currentChatKey,
                    message: aiEvaluation.message,
                    sender: "ai",
                });
                if (aiMsg) {
                    setMessages((prev) => [...prev, aiMsg]);
                }
            }, 700);
        }
    };

    const handleConnectAdmin = () => {
        setAdminConnected(true);

        // Send system notice
        const systemMsg = sendSystemOrAiMessage({
            chatKey: currentChatKey,
            message:
                "Connecting you with a ShopKart Admin. A customer support representative has been alerted and will join shortly.",
            sender: "system",
        });

        if (systemMsg) {
            setMessages((prev) => [...prev, systemMsg]);
        }

        // Alert Admin Support queue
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
                                    <span className="status-dot-active" />
                                    <span>
                                        {adminConnected
                                            ? "ShopKart Admin Connected"
                                            : "AI & Live Support Online"}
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
                            <span style={{ fontSize: "11px", color: "#15803d" }}>
                                ● Active
                            </span>
                        )}
                    </div>

                    {/* Chat Messages */}
                    <div className="customer-service-messages">
                        {messages.length === 0 ? (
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

                                return (
                                    <div
                                        key={item.id}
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
                                                            {item.adminName || "ShopKart Admin"}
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

                                        <div className="chat-bubble-content">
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

                                        {!isSystem && item.createdAt && (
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

                    {/* Quick Prompts */}
                    <div className="customer-service-quick-prompts">
                        <button
                            type="button"
                            className="quick-prompt-btn"
                            onClick={() => handleSendMessage("Where is my order?")}
                        >
                            📦 Track Order
                        </button>
                        <button
                            type="button"
                            className="quick-prompt-btn"
                            onClick={() => handleSendMessage("When will my order arrive?")}
                        >
                            🚚 Delivery Date
                        </button>
                        <button
                            type="button"
                            className="quick-prompt-btn"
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
                            disabled={!inputText.trim()}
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
