import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import API_BASE_URL from "../../config/api";
import { getRoleAuthToken, getSupportSocket } from "../../services/socketClient";
import {
    sendAdminMessage,
    subscribeToAllChats,
} from "../../services/customerServiceChat";

function readArray(key) {
    try {
        const value = JSON.parse(
            localStorage.getItem(key) || "[]"
        );

        return Array.isArray(value) ? value : [];
    } catch (error) {
        console.error(`Unable to read ${key}:`, error);
        return [];
    }
}

function formatDate(value) {
    if (!value) return "Just now";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "Just now";

    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
}

function getCustomerName(request) {
    return (
        request?.customerName ||
        request?.customer?.name ||
        request?.user?.name ||
        "Customer"
    );
}

function getCustomerEmail(request) {
    return (
        request?.customerEmail ||
        request?.customer?.email ||
        request?.user?.email ||
        ""
    );
}

function getRequestMessage(request) {
    return (
        request?.message ||
        request?.lastMessage ||
        request?.text ||
        "Customer has requested support through chat."
    );
}

function getRequestSubject(request) {
    return (
        request?.subject ||
        request?.category ||
        request?.topic ||
        "Customer Support Request"
    );
}

function getRequestId(request, index) {
    return (
        request?.id ||
        request?._id ||
        request?.requestId ||
        `support-${index}`
    );
}


function readOrdersForChatLookup() {
    try {
        const saved = JSON.parse(
            localStorage.getItem("shopkartOrders") || "[]"
        );

        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

function getOrderIdFromOrder(order) {
    return String(
        order?.orderId ||
        order?.id ||
        order?._id ||
        ""
    );
}

function getOrderCustomerName(order) {
    return (
        order?.customerName ||
        order?.customer?.name ||
        order?.name ||
        order?.fullName ||
        order?.customer?.fullName ||
        "Customer"
    );
}

function getChatCustomerName(orderId, orders, messages = []) {
    const msgWithCustomer = messages.find(
        (m) => m && m.customerName && m.customerName !== "Customer"
    );
    if (msgWithCustomer) {
        return msgWithCustomer.customerName;
    }

    if (!orderId || orderId === "general") {
        try {
            const user = JSON.parse(
                localStorage.getItem("shopkartUser") || "null"
            );
            if (user?.name || user?.fullName) {
                return user.name || user.fullName;
            }
        } catch {
            // ignore
        }
        return "Customer";
    }

    const order = orders.find(
        (item) =>
            getOrderIdFromOrder(item) === String(orderId)
    );

    return getOrderCustomerName(order);
}

function readChatMessages(key) {
    try {
        const saved = JSON.parse(
            localStorage.getItem(key) || "[]"
        );

        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

function collectCustomerChats() {
    const orders = readOrdersForChatLookup();
    const chats = [];

    for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);

        if (!key) {
            continue;
        }

        if (key.startsWith("shopkartSupportChats_")) {
            const remainder = key.replace(
                "shopkartSupportChats_",
                ""
            );

            const separatorIndex = remainder.lastIndexOf("_");
            const ticketId =
                separatorIndex >= 0
                    ? remainder.slice(0, separatorIndex)
                    : remainder;
            const orderId =
                separatorIndex >= 0
                    ? remainder.slice(separatorIndex + 1)
                    : "";
            const messages = readChatMessages(key);

            if (messages.length > 0) {
                chats.push({
                    key,
                    source: "Support Ticket",
                    ticketId,
                    orderId: orderId === "general" ? "" : orderId,
                    customerName: getChatCustomerName(
                        orderId,
                        orders,
                        messages
                    ),
                    customerEmail:
                        messages.find((m) => m.customerEmail)
                            ?.customerEmail || "",
                    messages,
                    updatedAt:
                        messages[messages.length - 1]?.createdAt || "",
                });
            }
        }

        if (key.startsWith("shopkartCustomerChats_")) {
            const remainder = key.replace(
                "shopkartCustomerChats_",
                ""
            );
            const messages = readChatMessages(key);
            const isGeneral = remainder.startsWith("general");
            const orderId = isGeneral ? "" : remainder;
            const source = isGeneral
                ? "Customer Service Live Chat"
                : "Order Tracking Support";

            if (messages.length > 0) {
                chats.push({
                    key,
                    source,
                    ticketId: "",
                    orderId,
                    customerName: getChatCustomerName(
                        orderId,
                        orders,
                        messages
                    ),
                    customerEmail:
                        messages.find((m) => m.customerEmail)
                            ?.customerEmail || "",
                    messages,
                    updatedAt:
                        messages[messages.length - 1]?.createdAt || "",
                });
            }
        }
    }

    return chats.sort(
        (a, b) =>
            new Date(b.updatedAt || 0) -
            new Date(a.updatedAt || 0)
    );
}

function AdminNotifications() {
    const navigate = useNavigate();
    const [notifications, setNotifications] = useState([]);
    const [supportRequests, setSupportRequests] = useState([]);
    const [filter, setFilter] = useState("All");
    const [search, setSearch] = useState("");
    const [selectedSupportRequest, setSelectedSupportRequest] =
        useState(null);
    const [selectedGeneralNotification, setSelectedGeneralNotification] =
        useState(null);
    const [customerChats, setCustomerChats] = useState([]);
    const [selectedCustomerChat, setSelectedCustomerChat] =
        useState(null);
    const [chatSearch, setChatSearch] = useState("");
    const [adminChatReply, setAdminChatReply] = useState("");

    const loadNotifications = async () => {
        const token = getRoleAuthToken("admin");
        let serverNotifications = null;

        if (token) {
            try {
                const response = await fetch(`${API_BASE_URL}/api/notifications`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (response.ok) {
                    const data = await response.json();
                    if (Array.isArray(data?.notifications)) {
                        serverNotifications = data.notifications;
                    }
                }
            } catch (err) {
                console.error("Admin fetch notifications error:", err);
            }
        }

        const savedNotifications = serverNotifications !== null
            ? serverNotifications
            : readArray("shopkartNotifications");

        const savedSupportRequests = readArray(
            "shopkartSupportRequests"
        );

        const legacyAdminRequests = readArray(
            "shopkartAdminSupportRequests"
        );

        const mergedSupportRequests = [...savedSupportRequests];
        legacyAdminRequests.forEach((req) => {
            const hasDuplicate = mergedSupportRequests.some(
                (r) =>
                    String(r.id) === String(req.id) ||
                    (req.orderId && String(r.orderId) === String(req.orderId))
            );
            if (!hasDuplicate) {
                mergedSupportRequests.push(req);
            }
        });

        setNotifications(savedNotifications);
        setSupportRequests(mergedSupportRequests);
        setCustomerChats(collectCustomerChats());
    };

    const refreshCustomerChats = () => {
        const updatedChats = collectCustomerChats();
        setCustomerChats(updatedChats);

        setSelectedCustomerChat((current) => {
            if (!current) {
                return current;
            }

            return (
                updatedChats.find(
                    (chat) => chat.key === current.key
                ) || null
            );
        });
    };

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            loadNotifications();
        }, 0);

        const events = [
            "shopkart-notifications-updated",
            "shopkart-support-request-created",
            "shopkart-support-requests-updated",
            "shopkartSupportChatUpdated",
            "storage",
        ];

        events.forEach((eventName) => {
            window.addEventListener(
                eventName,
                loadNotifications
            );
        });

        const unsubscribeAll = subscribeToAllChats(() => {
            loadNotifications();
            refreshCustomerChats();
        });

        const adminSocket = getSupportSocket("admin");
        adminSocket.on("notification:created", loadNotifications);
        adminSocket.on("notification:updated", loadNotifications);

        return () => {
            clearTimeout(initialTimer);
            adminSocket.off("notification:created", loadNotifications);
            adminSocket.off("notification:updated", loadNotifications);
            events.forEach((eventName) => {
                window.removeEventListener(
                    eventName,
                    loadNotifications
                );
            });
            unsubscribeAll();
        };
    }, []);

    const supportNotifications = useMemo(() => {
        return supportRequests.map((request, index) => ({
            id: `support-notification-${getRequestId(
                request,
                index
            )}`,
            type: "support",
            title: "New Customer Support Request",
            message: getRequestMessage(request),
            customerName: getCustomerName(request),
            customerEmail: getCustomerEmail(request),
            subject: getRequestSubject(request),
            requestId: getRequestId(request, index),
            createdAt:
                request?.createdAt ||
                request?.updatedAt ||
                request?.date ||
                "",
            read: Boolean(request?.adminRead),
            request,
        }));
    }, [supportRequests]);

    const normalNotifications = useMemo(() => {
        return notifications.map((notification, index) => ({
            ...notification,
            id:
                notification?.id ||
                notification?._id ||
                `notification-${index}`,
            type:
                notification?.type ||
                notification?.category ||
                "general",
            title:
                notification?.title ||
                "ShopKart Notification",
            message:
                notification?.message ||
                "You have a new notification.",
            customerName:
                notification?.metadata?.customerName ||
                notification?.customerName ||
                "",
            customerEmail:
                notification?.metadata?.customerEmail ||
                notification?.customerEmail ||
                "",
            subject:
                notification?.metadata?.subject ||
                notification?.subject ||
                (notification?.type === "support" ? "Customer Support Message" : ""),
            createdAt:
                notification?.createdAt ||
                notification?.date ||
                "",
            read: Boolean(
                notification?.read ||
                    notification?.isRead
            ),
        }));
    }, [notifications]);

    const allNotifications = useMemo(() => {
        return [
            ...supportNotifications,
            ...normalNotifications,
        ].sort(
            (a, b) =>
                new Date(b.createdAt || 0) -
                new Date(a.createdAt || 0)
        );
    }, [
        supportNotifications,
        normalNotifications,
    ]);

    const unreadCount = allNotifications.filter(
        (item) => !item.read
    ).length;

    const supportCount = supportNotifications.length;

    const filteredNotifications = useMemo(() => {
        const query = search.trim().toLowerCase();

        return allNotifications.filter((item) => {
            const typeLower = String(item.type || "").toLowerCase();
            const matchesFilter =
                filter === "All" ||
                (filter === "Unread" && !item.read) ||
                (filter === "Support" &&
                    typeLower === "support") ||
                (filter === "Orders" &&
                    (typeLower.includes("order") ||
                        typeLower.includes("shipment") ||
                        ["shipped", "packed", "processing", "delivered"].includes(typeLower))) ||
                (filter === "Payments" &&
                    typeLower.includes("payment"));

            const matchesSearch =
                !query ||
                [
                    item.title,
                    item.message,
                    item.customerName,
                    item.customerEmail,
                    item.subject,
                    item.orderId,
                ].some((value) =>
                    String(value || "")
                        .toLowerCase()
                        .includes(query)
                );

            return matchesFilter && matchesSearch;
        });
    }, [
        allNotifications,
        filter,
        search,
    ]);

    const markNotificationRead = (notification) => {
        if (!notification) return;

        const notifId = notification._id || notification.id;
        const token = getRoleAuthToken("admin");

        // 1. Mark read on backend if this has a MongoDB ID
        if (token && notifId && /^[0-9a-fA-F]{24}$/.test(String(notifId))) {
            fetch(`${API_BASE_URL}/api/notifications/${notifId}/read`, {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            }).catch((err) => {
                console.warn("Backend mark notification read error:", err);
            });
        }

        // 2. Mark in local supportRequests
        if (notification.type === "support" || notification.requestId) {
            const reqId = notification.requestId || notification.metadata?.ticketId || notifId;
            const updatedRequests = supportRequests.map((request, index) => {
                const id = getRequestId(request, index);
                if (
                    String(id) === String(reqId) ||
                    (notification.metadata?.ticketId && String(request.ticketId) === String(notification.metadata.ticketId))
                ) {
                    return {
                        ...request,
                        adminRead: true,
                    };
                }
                return request;
            });

            setSupportRequests(updatedRequests);
            localStorage.setItem("shopkartSupportRequests", JSON.stringify(updatedRequests));
            window.dispatchEvent(new Event("shopkart-support-requests-updated"));
        }

        // 3. Mark in notifications array
        const updatedNotifications = notifications.map((item, index) => {
            const id = item?.id || item?._id || `notification-${index}`;
            if (
                String(id) === String(notifId) ||
                (notification._id && String(item._id) === String(notification._id))
            ) {
                return {
                    ...item,
                    read: true,
                    isRead: true,
                };
            }
            return item;
        });

        setNotifications(updatedNotifications);
        localStorage.setItem("shopkartNotifications", JSON.stringify(updatedNotifications));
        window.dispatchEvent(new Event("shopkart-notifications-updated"));
    };

    const handleViewChat = (notification) => {
        if (!notification) return;

        // Mark this notification as read
        markNotificationRead(notification);

        const chatKey =
            notification.metadata?.chatKey ||
            notification.chatKey ||
            notification.request?.chatKey;

        const ticketId =
            notification.metadata?.ticketId ||
            notification.ticketId ||
            notification.request?.ticketId ||
            notification.requestId;

        const orderId =
            notification.orderId ||
            notification.metadata?.orderId ||
            notification.request?.orderId;

        if (chatKey) {
            navigate(`/admin/support?chatKey=${encodeURIComponent(chatKey)}`);
        } else if (ticketId) {
            navigate(`/admin/support?ticketId=${encodeURIComponent(ticketId)}`);
        } else if (orderId && orderId !== "general") {
            navigate(`/admin/support?chatKey=${encodeURIComponent(`shopkartCustomerChats_${orderId}`)}`);
        } else {
            navigate("/admin/support");
        }
    };

    const resolveAdminDestination = (notification) => {
        const typeLower = String(notification?.type || "").toLowerCase();
        const meta = notification?.metadata && typeof notification.metadata === "object"
            ? notification.metadata
            : {};
        const orderId = String(notification?.orderId || meta.orderId || "").trim();
        const chatKey = String(notification?.chatKey || meta.chatKey || notification?.request?.chatKey || "").trim();
        const ticketId = String(notification?.ticketId || meta.ticketId || notification?.request?.ticketId || notification?.requestId || "").trim();

        if (typeLower === "support" || chatKey || ticketId) {
            return { kind: "support", label: "View Chat", route: "/admin/support" };
        }
        if (typeLower.includes("payment")) {
            if (orderId) {
                return { kind: "route", label: "View Payment", route: `/admin/payments?search=${encodeURIComponent(orderId)}` };
            }
            return { kind: "route", label: "View Payments", route: "/admin/payments" };
        }
        if (
            typeLower.includes("order") ||
            typeLower.includes("shipment") ||
            ["shipped", "packed", "processing", "delivered"].includes(typeLower)
        ) {
            if (orderId) {
                return { kind: "route", label: "View Order", route: `/admin/orders/${encodeURIComponent(orderId)}` };
            }
            return { kind: "route", label: "View Orders", route: "/admin/orders" };
        }
        if (typeLower.includes("stock") || typeLower.includes("inventory") || typeLower.includes("product")) {
            return { kind: "route", label: "View Inventory", route: "/admin/inventory" };
        }
        if (typeLower.includes("customer")) {
            return { kind: "route", label: "View Customers", route: "/admin/customers" };
        }
        if (orderId) {
            return { kind: "route", label: "View Order", route: `/admin/orders/${encodeURIComponent(orderId)}` };
        }
        return { kind: "details", label: "View Details", route: null };
    };

    const handleAdminNotificationClick = (notification) => {
        if (!notification) return;
        const dest = resolveAdminDestination(notification);
        if (dest.kind === "support") {
            handleViewChat(notification);
            return;
        }
        if (!notification.read) {
            markNotificationRead(notification);
        }
        if (dest.route) {
            navigate(dest.route);
        } else {
            setSelectedGeneralNotification(notification);
        }
    };

    const markAllAsRead = () => {
        const token = getRoleAuthToken("admin");
        if (token) {
            fetch(`${API_BASE_URL}/api/notifications/read-all`, {
                method: "PATCH",
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            }).catch((err) => {
                console.warn("Backend mark all read error:", err);
            });
        }

        const updatedNotifications = notifications.map((notification) => ({
            ...notification,
            read: true,
            isRead: true,
        }));

        const updatedSupportRequests = supportRequests.map((request) => ({
            ...request,
            adminRead: true,
        }));

        setNotifications(updatedNotifications);
        setSupportRequests(updatedSupportRequests);

        localStorage.setItem("shopkartNotifications", JSON.stringify(updatedNotifications));
        localStorage.setItem("shopkartSupportRequests", JSON.stringify(updatedSupportRequests));

        window.dispatchEvent(new Event("shopkart-notifications-updated"));
        window.dispatchEvent(new Event("shopkart-support-requests-updated"));
    };

    const clearAll = () => {
        const token = getRoleAuthToken("admin");
        if (token) {
            fetch(`${API_BASE_URL}/api/notifications/clear`, {
                method: "DELETE",
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            }).catch((err) => {
                console.warn("Backend clear notifications error:", err);
            });
        }

        localStorage.setItem(
            "shopkartNotifications",
            JSON.stringify([])
        );

        localStorage.setItem(
            "shopkartSupportRequests",
            JSON.stringify([])
        );

        setNotifications([]);
        setSupportRequests([]);
        setSelectedSupportRequest(null);

        window.dispatchEvent(
            new Event(
                "shopkart-notifications-updated"
            )
        );

        window.dispatchEvent(
            new Event(
                "shopkart-support-requests-updated"
            )
        );
    };


    const filteredCustomerChats = useMemo(() => {
        const query = chatSearch.trim().toLowerCase();

        if (!query) {
            return customerChats;
        }

        return customerChats.filter((chat) => {
            return [
                chat.customerName,
                chat.orderId,
                chat.ticketId,
                chat.source,
                ...chat.messages.map(
                    (message) => message.message
                ),
            ]
                .join(" ")
                .toLowerCase()
                .includes(query);
        });
    }, [customerChats, chatSearch]);

    const openCustomerChat = (chat) => {
        setSelectedCustomerChat(chat);
        setAdminChatReply("");
    };

    const handleOpenChatFromRequest = (request) => {
        if (!request) return;

        const targetChat = customerChats.find(
            (c) =>
                (request.chatKey && c.key === request.chatKey) ||
                (request.orderId && String(c.orderId) === String(request.orderId)) ||
                (request.requestId && c.ticketId === request.requestId) ||
                (request.id && c.ticketId === request.id)
        );

        if (targetChat) {
            setSelectedCustomerChat(targetChat);
        } else {
            const key =
                request.chatKey ||
                (request.orderId && request.orderId !== "general"
                    ? `shopkartCustomerChats_${request.orderId}`
                    : `shopkartCustomerChats_general`);

            const existingMessages = readChatMessages(key);
            const fallbackMessages =
                existingMessages.length > 0
                    ? existingMessages
                    : [
                          {
                              id: `req-${Date.now()}`,
                              sender: "customer",
                              message:
                                  request.message ||
                                  "Customer requested live support.",
                              createdAt:
                                  request.createdAt ||
                                  new Date().toISOString(),
                              customerName:
                                  request.customerName || "Customer",
                              customerEmail:
                                  request.customerEmail || "",
                          },
                      ];

            const fallbackChat = {
                key,
                source: "Customer Support Request",
                ticketId: request.requestId || request.id || "",
                orderId:
                    request.orderId === "general"
                        ? ""
                        : request.orderId || "",
                customerName: request.customerName || "Customer",
                customerEmail: request.customerEmail || "",
                messages: fallbackMessages,
                updatedAt:
                    request.createdAt || new Date().toISOString(),
            };

            setSelectedCustomerChat(fallbackChat);
        }

        markNotificationRead(request);
        setSelectedSupportRequest(null);
    };

    const sendAdminChatReply = (event, customText = null) => {
        if (event && event.preventDefault) {
            event.preventDefault();
        }

        const messageText = (customText !== null ? customText : adminChatReply).trim();

        if (!messageText || !selectedCustomerChat) {
            return;
        }

        const newMessage = sendAdminMessage({
            chatKey: selectedCustomerChat.key,
            message: messageText,
            adminName: "ShopKart Admin",
        });

        if (!newMessage) return;

        const updatedMessages = [
            ...selectedCustomerChat.messages,
            newMessage,
        ];

        const updatedChat = {
            ...selectedCustomerChat,
            messages: updatedMessages,
            updatedAt: newMessage.createdAt,
        };

        setSelectedCustomerChat(updatedChat);
        setCustomerChats((current) =>
            current
                .map((chat) =>
                    chat.key === updatedChat.key
                        ? updatedChat
                        : chat
                )
                .sort(
                    (a, b) =>
                        new Date(b.updatedAt || 0) -
                        new Date(a.updatedAt || 0)
                )
        );
        setAdminChatReply("");
    };

    const getIcon = (notification) => {
        if (notification.type === "support") return "💬";

        const type = String(
            notification.type || ""
        ).toLowerCase();

        if (type.includes("payment")) return "💳";
        if (type.includes("shipment")) return "🚚";
        if (type.includes("order")) return "🛍️";
        if (type.includes("customer")) return "👤";

        return "🔔";
    };

    return (
        <div className="admin-page">
            <div className="admin-page-header">
                <div>
                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            flexWrap: "wrap",
                        }}
                    >
                        <h1 style={{ margin: 0 }}>
                            Notifications
                        </h1>

                        {unreadCount > 0 && (
                            <span
                                style={{
                                    padding: "5px 9px",
                                    borderRadius: "999px",
                                    background: "#fee2e2",
                                    color: "#b91c1c",
                                    fontSize: "12px",
                                    fontWeight: 800,
                                }}
                            >
                                {unreadCount} Unread
                            </span>
                        )}
                    </div>

                    <p>
                        Manage store alerts and customer
                        service requests.
                    </p>
                </div>

                <div
                    style={{
                        display: "flex",
                        gap: "10px",
                        flexWrap: "wrap",
                    }}
                >
                    <button
                        type="button"
                        className="admin-filter-button"
                        onClick={markAllAsRead}
                        disabled={unreadCount === 0}
                    >
                        Mark All Read
                    </button>

                    <button
                        type="button"
                        className="admin-secondary-button"
                        onClick={clearAll}
                        disabled={
                            allNotifications.length === 0
                        }
                    >
                        Clear All
                    </button>
                </div>
            </div>

            <div
                style={{
                    display: "grid",
                    gridTemplateColumns:
                        "repeat(auto-fit, minmax(210px, 1fr))",
                    gap: "16px",
                    marginBottom: "20px",
                }}
            >
                <div className="admin-stat-card">
                    <div>
                        <p>Total Notifications</p>
                        <h2>{allNotifications.length}</h2>
                    </div>

                    <span
                        style={{
                            width: "42px",
                            height: "42px",
                            borderRadius: "12px",
                            background: "#eff6ff",
                            color: "#2563eb",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "18px",
                        }}
                    >
                        🔔
                    </span>
                </div>

                <div className="admin-stat-card">
                    <div>
                        <p>Unread</p>
                        <h2>{unreadCount}</h2>
                    </div>

                    <span
                        style={{
                            width: "42px",
                            height: "42px",
                            borderRadius: "12px",
                            background: "#fff1f2",
                            color: "#e11d48",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "18px",
                        }}
                    >
                        ●
                    </span>
                </div>

                <div className="admin-stat-card">
                    <div>
                        <p>Support Requests</p>
                        <h2>{supportCount}</h2>
                        <span
                            style={{
                                color: "#64748b",
                                fontSize: "12px",
                            }}
                        >
                            Customer chat requests
                        </span>
                    </div>

                    <span
                        style={{
                            width: "42px",
                            height: "42px",
                            borderRadius: "12px",
                            background: "#ede9fe",
                            color: "#7c3aed",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "18px",
                        }}
                    >
                        💬
                    </span>
                </div>
            </div>

            <div
                className="admin-panel"
                style={{ marginBottom: "18px" }}
            >
                <div
                    style={{
                        display: "grid",
                        gridTemplateColumns:
                            "minmax(240px, 1fr) auto",
                        gap: "12px",
                        marginBottom: "12px",
                    }}
                >
                    <input
                        className="admin-input"
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                        placeholder="Search notifications, customer or message..."
                    />

                    <select
                        className="admin-select"
                        value={filter}
                        onChange={(event) =>
                            setFilter(event.target.value)
                        }
                    >
                        <option value="All">
                            All Notifications
                        </option>
                        <option value="Unread">
                            Unread
                        </option>
                        <option value="Support">
                            Customer Support
                        </option>
                        <option value="Orders">
                            Orders
                        </option>
                        <option value="Payments">
                            Payments
                        </option>
                    </select>
                </div>
            </div>

            <div className="admin-panel">
                {filteredNotifications.length === 0 ? (
                    <div className="admin-empty-state">
                        <div
                            style={{
                                fontSize: "42px",
                                marginBottom: "10px",
                            }}
                        >
                            {filter === "Support"
                                ? "💬"
                                : "🔔"}
                        </div>

                        <h3>
                            {allNotifications.length === 0
                                ? "No notifications"
                                : "No matching notifications"}
                        </h3>

                        <p>
                            {allNotifications.length === 0
                                ? "New customer support chat requests and store notifications will appear here."
                                : "Try changing the search or notification filter."}
                        </p>
                    </div>
                ) : (
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: "12px",
                        }}
                    >
                        {filteredNotifications.map(
                            (notification) => {
                                const destination = resolveAdminDestination(notification);
                                return (
                                <div
                                    key={notification.id}
                                    role="button"
                                    tabIndex={0}
                                    onClick={() => handleAdminNotificationClick(notification)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter" || e.key === " ") {
                                            e.preventDefault();
                                            handleAdminNotificationClick(notification);
                                        }
                                    }}
                                    style={{
                                        cursor: "pointer",
                                        border:
                                            notification.read
                                                ? "1px solid #e2e8f0"
                                                : "1px solid #bfdbfe",
                                        background:
                                            notification.read
                                                ? "#ffffff"
                                                : "#f8fbff",
                                        borderRadius: "14px",
                                        padding: "17px",
                                        boxShadow:
                                            notification.read
                                                ? "none"
                                                : "0 5px 18px rgba(37, 99, 235, 0.07)",
                                    }}
                                >
                                    <div
                                        style={{
                                            display: "flex",
                                            alignItems:
                                                "flex-start",
                                            justifyContent:
                                                "space-between",
                                            gap: "15px",
                                        }}
                                    >
                                        <div
                                            style={{
                                                display: "flex",
                                                gap: "13px",
                                                minWidth: 0,
                                            }}
                                        >
                                            <div
                                                style={{
                                                    width: "42px",
                                                    height: "42px",
                                                    borderRadius:
                                                        "12px",
                                                    background:
                                                        notification.type ===
                                                        "support"
                                                            ? "#ede9fe"
                                                            : "#eff6ff",
                                                    display:
                                                        "flex",
                                                    alignItems:
                                                        "center",
                                                    justifyContent:
                                                        "center",
                                                    flexShrink: 0,
                                                    fontSize:
                                                        "18px",
                                                }}
                                            >
                                                {getIcon(
                                                    notification
                                                )}
                                            </div>

                                            <div
                                                style={{
                                                    minWidth: 0,
                                                }}
                                            >
                                                <div
                                                    style={{
                                                        display:
                                                            "flex",
                                                        alignItems:
                                                            "center",
                                                        gap: "8px",
                                                        flexWrap:
                                                            "wrap",
                                                    }}
                                                >
                                                    <h3
                                                        style={{
                                                            margin: 0,
                                                            color: "#0f172a",
                                                            fontSize:
                                                                "15px",
                                                        }}
                                                    >
                                                        {
                                                            notification.title
                                                        }
                                                    </h3>

                                                    {!notification.read && (
                                                        <span
                                                            style={{
                                                                width: "7px",
                                                                height: "7px",
                                                                borderRadius:
                                                                    "50%",
                                                                background:
                                                                    "#2563eb",
                                                            }}
                                                        />
                                                    )}
                                                </div>

                                                {notification.type ===
                                                    "support" && (
                                                    <div
                                                        style={{
                                                            marginTop:
                                                                "6px",
                                                            display:
                                                                "flex",
                                                            gap: "8px",
                                                            flexWrap:
                                                                "wrap",
                                                        }}
                                                    >
                                                        <span
                                                            style={{
                                                                padding:
                                                                    "4px 8px",
                                                                borderRadius:
                                                                    "999px",
                                                                background:
                                                                    "#f3e8ff",
                                                                color:
                                                                    "#7e22ce",
                                                                fontSize:
                                                                    "11px",
                                                                fontWeight:
                                                                    800,
                                                            }}
                                                        >
                                                            Customer Support
                                                        </span>

                                                        <span
                                                            style={{
                                                                color:
                                                                    "#64748b",
                                                                fontSize:
                                                                    "12px",
                                                            }}
                                                        >
                                                            {
                                                                notification.subject
                                                            }
                                                        </span>
                                                    </div>
                                                )}

                                                <p
                                                    style={{
                                                        margin:
                                                            "8px 0 0",
                                                        color:
                                                            "#475569",
                                                        lineHeight:
                                                            1.5,
                                                        fontSize:
                                                            "13px",
                                                    }}
                                                >
                                                    {
                                                        notification.message
                                                    }
                                                </p>

                                                {notification.type ===
                                                    "support" && (
                                                    <div
                                                        style={{
                                                            marginTop:
                                                                "9px",
                                                            color:
                                                                "#64748b",
                                                            fontSize:
                                                                "12px",
                                                        }}
                                                    >
                                                        <strong>
                                                            {
                                                                notification.customerName
                                                            }
                                                        </strong>

                                                        {notification.customerEmail
                                                            ? ` • ${notification.customerEmail}`
                                                            : ""}

                                                        {" • "}

                                                        {formatDate(
                                                            notification.createdAt
                                                        )}
                                                    </div>
                                                )}

                                                {notification.type !==
                                                    "support" && (
                                                    <div
                                                        style={{
                                                            marginTop:
                                                                "8px",
                                                            color:
                                                                "#94a3b8",
                                                            fontSize:
                                                                "12px",
                                                        }}
                                                    >
                                                        {formatDate(
                                                            notification.createdAt
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div
                                            style={{
                                                display:
                                                    "flex",
                                                gap: "8px",
                                                flexWrap:
                                                    "wrap",
                                                justifyContent:
                                                    "flex-end",
                                                flexShrink: 0,
                                            }}
                                        >
                                            <button
                                                type="button"
                                                className="admin-filter-button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleAdminNotificationClick(notification);
                                                }}
                                            >
                                                {destination.label} →
                                            </button>

                                            {!notification.read && (
                                                <button
                                                    type="button"
                                                    className="admin-filter-button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        markNotificationRead(
                                                            notification
                                                        );
                                                    }}
                                                >
                                                    Mark Read
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                );
                            }
                        )}
                    </div>
                )}
            </div>


            <section
                style={{
                    marginTop: "24px",
                    background: "#ffffff",
                    border: "1px solid #e2e8f0",
                    borderRadius: "16px",
                    padding: "22px",
                    boxShadow: "0 8px 24px rgba(15, 23, 42, 0.05)",
                }}
            >
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "14px",
                        flexWrap: "wrap",
                        marginBottom: "18px",
                    }}
                >
                    <div>
                        <h2
                            style={{
                                margin: 0,
                                color: "#172033",
                                fontSize: "20px",
                            }}
                        >
                            Customer Support Chats
                        </h2>
                        <p
                            style={{
                                margin: "6px 0 0",
                                color: "#64748b",
                                fontSize: "13px",
                            }}
                        >
                            View the complete customer and ShopKart Assistant conversation and reply as Admin.
                        </p>
                    </div>

                    <div
                        style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "10px",
                            flexWrap: "wrap",
                        }}
                    >
                        <span
                            style={{
                                padding: "7px 11px",
                                borderRadius: "999px",
                                background: "#eff6ff",
                                color: "#1d4ed8",
                                fontSize: "12px",
                                fontWeight: 800,
                            }}
                        >
                            {customerChats.length} Chats
                        </span>

                        <button
                            type="button"
                            className="admin-filter-button"
                            onClick={refreshCustomerChats}
                        >
                            Refresh Chats
                        </button>
                    </div>
                </div>

                <input
                    type="search"
                    value={chatSearch}
                    onChange={(event) =>
                        setChatSearch(event.target.value)
                    }
                    placeholder="Search Order ID, Ticket ID, customer or message..."
                    style={{
                        width: "100%",
                        minHeight: "44px",
                        border: "1px solid #dbe2ea",
                        borderRadius: "10px",
                        padding: "0 13px",
                        marginBottom: "16px",
                        outline: "none",
                        fontSize: "14px",
                        boxSizing: "border-box",
                    }}
                />

                {filteredCustomerChats.length === 0 ? (
                    <div
                        style={{
                            padding: "42px 20px",
                            textAlign: "center",
                            border: "1px dashed #cbd5e1",
                            borderRadius: "12px",
                            color: "#64748b",
                        }}
                    >
                        <div style={{ fontSize: "30px", marginBottom: "8px" }}>
                            💬
                        </div>
                        <strong>No customer chats found</strong>
                        <p style={{ margin: "6px 0 0", fontSize: "13px" }}>
                            Chats will appear here after a customer sends a support message.
                        </p>
                    </div>
                ) : (
                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns:
                                "repeat(auto-fill, minmax(290px, 1fr))",
                            gap: "14px",
                        }}
                    >
                        {filteredCustomerChats.map((chat) => {
                            const lastMessage =
                                chat.messages[chat.messages.length - 1];
                            const waitingForAdmin =
                                lastMessage &&
                                ["customer", "system"].includes(
                                    lastMessage.sender
                                );

                            return (
                                <button
                                    type="button"
                                    key={chat.key}
                                    onClick={() =>
                                        openCustomerChat(chat)
                                    }
                                    style={{
                                        textAlign: "left",
                                        border: "1px solid #e2e8f0",
                                        borderRadius: "13px",
                                        background: "#ffffff",
                                        padding: "16px",
                                        cursor: "pointer",
                                    }}
                                >
                                    <div
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            gap: "10px",
                                            alignItems: "flex-start",
                                        }}
                                    >
                                        <div>
                                            <strong
                                                style={{
                                                    color: "#172033",
                                                    fontSize: "15px",
                                                }}
                                            >
                                                {chat.customerName}
                                            </strong>
                                            <div
                                                style={{
                                                    marginTop: "5px",
                                                    color: "#64748b",
                                                    fontSize: "12px",
                                                }}
                                            >
                                                {chat.orderId
                                                    ? `Order #${chat.orderId}`
                                                    : "General Support"}
                                                {chat.ticketId
                                                    ? ` • ${chat.ticketId}`
                                                    : ""}
                                            </div>
                                        </div>

                                        {waitingForAdmin && (
                                            <span
                                                style={{
                                                    padding: "5px 8px",
                                                    borderRadius: "999px",
                                                    background: "#fff7ed",
                                                    color: "#c2410c",
                                                    fontSize: "10px",
                                                    fontWeight: 800,
                                                    whiteSpace: "nowrap",
                                                }}
                                            >
                                                Needs Reply
                                            </span>
                                        )}
                                    </div>

                                    <div
                                        style={{
                                            marginTop: "13px",
                                            padding: "11px",
                                            background: "#f8fafc",
                                            borderRadius: "9px",
                                            color: "#334155",
                                            fontSize: "13px",
                                            lineHeight: 1.5,
                                            minHeight: "42px",
                                        }}
                                    >
                                        {lastMessage?.message ||
                                            "No message"}
                                    </div>

                                    <div
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            marginTop: "11px",
                                            color: "#94a3b8",
                                            fontSize: "11px",
                                        }}
                                    >
                                        <span>
                                            {chat.source}
                                        </span>
                                        <span>
                                            {chat.messages.length} messages
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
            </section>

            {selectedCustomerChat && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(15, 23, 42, 0.52)",
                        zIndex: 1000,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "20px",
                    }}
                >
                    <div
                        style={{
                            width: "min(820px, 100%)",
                            maxHeight: "90vh",
                            background: "#ffffff",
                            borderRadius: "16px",
                            overflow: "hidden",
                            display: "flex",
                            flexDirection: "column",
                            boxShadow: "0 24px 70px rgba(15, 23, 42, 0.25)",
                        }}
                    >
                        <div
                            style={{
                                padding: "18px 20px",
                                borderBottom: "1px solid #e2e8f0",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: "12px",
                            }}
                        >
                            <div>
                                <h3
                                    style={{
                                        margin: 0,
                                        color: "#172033",
                                    }}
                                >
                                    {selectedCustomerChat.customerName}
                                </h3>
                                <p
                                    style={{
                                        margin: "5px 0 0",
                                        color: "#64748b",
                                        fontSize: "12px",
                                    }}
                                >
                                    {selectedCustomerChat.orderId
                                        ? `Order #${selectedCustomerChat.orderId}`
                                        : "General Support"}
                                    {selectedCustomerChat.ticketId
                                        ? ` • Ticket ${selectedCustomerChat.ticketId}`
                                        : ""}
                                </p>
                            </div>

                            <button
                                type="button"
                                className="admin-secondary-button"
                                onClick={() => {
                                    setSelectedCustomerChat(null);
                                    setAdminChatReply("");
                                }}
                            >
                                Close
                            </button>
                        </div>

                        <div
                            style={{
                                padding: "18px",
                                overflowY: "auto",
                                background: "#f8fafc",
                                minHeight: "320px",
                                maxHeight: "55vh",
                            }}
                        >
                            {selectedCustomerChat.messages.map(
                                (message) => {
                                    const isAdmin =
                                        ["support", "admin"].includes(
                                            message.sender
                                        );
                                    const isSystem =
                                        message.sender === "system";

                                    return (
                                        <div
                                            key={message.id}
                                            style={{
                                                display: "flex",
                                                justifyContent: isAdmin
                                                    ? "flex-end"
                                                    : "flex-start",
                                                marginBottom: "12px",
                                            }}
                                        >
                                            <div
                                                style={{
                                                    maxWidth: "75%",
                                                    padding: "11px 13px",
                                                    borderRadius: isAdmin
                                                        ? "13px 13px 4px 13px"
                                                        : "13px 13px 13px 4px",
                                                    background: isSystem
                                                        ? "#eef2ff"
                                                        : isAdmin
                                                            ? "#2563eb"
                                                            : "#ffffff",
                                                    color: isAdmin
                                                        ? "#ffffff"
                                                        : "#334155",
                                                    border: isAdmin
                                                        ? "none"
                                                        : "1px solid #e2e8f0",
                                                }}
                                            >
                                                <strong
                                                    style={{
                                                        display: "block",
                                                        fontSize: "11px",
                                                        marginBottom: "4px",
                                                        opacity: 0.85,
                                                    }}
                                                >
                                                    {isAdmin
                                                        ? "ShopKart Admin"
                                                        : isSystem
                                                            ? "ShopKart Assistant"
                                                            : "Customer"}
                                                </strong>
                                                <div
                                                    style={{
                                                        fontSize: "13px",
                                                        lineHeight: 1.55,
                                                        whiteSpace: "pre-wrap",
                                                    }}
                                                >
                                                    {message.message}
                                                </div>
                                                <span
                                                    style={{
                                                        display: "block",
                                                        marginTop: "5px",
                                                        fontSize: "10px",
                                                        opacity: 0.7,
                                                    }}
                                                >
                                                    {message.createdAt
                                                        ? new Date(
                                                            message.createdAt
                                                        ).toLocaleString(
                                                            "en-IN",
                                                            {
                                                                day: "2-digit",
                                                                month: "short",
                                                                hour: "2-digit",
                                                                minute: "2-digit",
                                                            }
                                                        )
                                                        : ""}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                }
                            )}
                        </div>

                        <div
                            style={{
                                padding: "8px 15px",
                                background: "#f8fafc",
                                borderTop: "1px solid #e2e8f0",
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                overflowX: "auto",
                                whiteSpace: "nowrap",
                            }}
                        >
                            <span style={{ fontSize: "11px", fontWeight: 700, color: "#64748b" }}>
                                Quick:
                            </span>
                            {[
                                "Hello! How can I assist you today?",
                                "Your order is dispatched and on track.",
                                "We are checking with the warehouse now.",
                                "Refund has been processed.",
                                "Thank you for shopping with ShopKart!",
                            ].map((qr, idx) => (
                                <button
                                    key={idx}
                                    type="button"
                                    style={{
                                        padding: "4px 10px",
                                        borderRadius: "999px",
                                        border: "1px solid #cbd5e1",
                                        background: "#ffffff",
                                        fontSize: "12px",
                                        color: "#334155",
                                        cursor: "pointer",
                                        flexShrink: 0,
                                    }}
                                    onClick={() => setAdminChatReply(qr)}
                                >
                                    {qr}
                                </button>
                            ))}
                        </div>

                        <form
                            onSubmit={sendAdminChatReply}
                            style={{
                                display: "flex",
                                gap: "10px",
                                padding: "15px",
                                borderTop: "1px solid #e2e8f0",
                                background: "#ffffff",
                            }}
                        >
                            <input
                                type="text"
                                value={adminChatReply}
                                onChange={(event) =>
                                    setAdminChatReply(
                                        event.target.value
                                    )
                                }
                                placeholder="Reply to customer..."
                                style={{
                                    flex: 1,
                                    minHeight: "44px",
                                    border: "1px solid #dbe2ea",
                                    borderRadius: "10px",
                                    padding: "0 12px",
                                    outline: "none",
                                    fontSize: "14px",
                                }}
                            />
                            <button
                                type="submit"
                                className="admin-filter-button"
                                disabled={!adminChatReply.trim()}
                            >
                                Send Reply
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {selectedGeneralNotification && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(15, 23, 42, 0.48)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "20px",
                        zIndex: 1000,
                    }}
                    onClick={() => setSelectedGeneralNotification(null)}
                >
                    <div
                        style={{
                            width: "min(560px, 100%)",
                            background: "#ffffff",
                            borderRadius: "16px",
                            padding: "24px",
                            boxShadow: "0 24px 70px rgba(15, 23, 42, 0.25)",
                        }}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                            <h2 style={{ margin: 0, fontSize: "18px", color: "#0f172a" }}>
                                {getIcon(selectedGeneralNotification)} {selectedGeneralNotification.title}
                            </h2>
                            <button
                                type="button"
                                className="admin-filter-button"
                                onClick={() => setSelectedGeneralNotification(null)}
                            >
                                ✕
                            </button>
                        </div>
                        <p style={{ margin: "0 0 12px", color: "#64748b", fontSize: "12px" }}>
                            {formatDate(selectedGeneralNotification.createdAt)}
                        </p>
                        <p style={{ margin: "0 0 20px", color: "#334155", lineHeight: 1.6, fontSize: "14px" }}>
                            {selectedGeneralNotification.message}
                        </p>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                            <button
                                type="button"
                                className="admin-secondary-button"
                                onClick={() => setSelectedGeneralNotification(null)}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {selectedSupportRequest && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        background:
                            "rgba(15, 23, 42, 0.48)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        padding: "20px",
                        zIndex: 1000,
                    }}
                    onClick={() =>
                        setSelectedSupportRequest(null)
                    }
                >
                    <div
                        style={{
                            width: "min(620px, 100%)",
                            maxHeight: "90vh",
                            overflowY: "auto",
                            background: "#ffffff",
                            borderRadius: "18px",
                            boxShadow:
                                "0 25px 70px rgba(15, 23, 42, 0.25)",
                            padding: "24px",
                        }}
                        onClick={(event) =>
                            event.stopPropagation()
                        }
                    >
                        <div
                            style={{
                                display: "flex",
                                alignItems: "flex-start",
                                justifyContent: "space-between",
                                gap: "15px",
                                marginBottom: "20px",
                            }}
                        >
                            <div>
                                <div
                                    style={{
                                        display: "inline-flex",
                                        padding: "6px 10px",
                                        borderRadius: "999px",
                                        background: "#f3e8ff",
                                        color: "#7e22ce",
                                        fontSize: "11px",
                                        fontWeight: 800,
                                        marginBottom: "8px",
                                    }}
                                >
                                    CUSTOMER SUPPORT
                                </div>

                                <h2 style={{ margin: 0 }}>
                                    {
                                        selectedSupportRequest.customerName
                                    }
                                </h2>

                                <p
                                    style={{
                                        margin: "5px 0 0",
                                        color: "#64748b",
                                        fontSize: "13px",
                                    }}
                                >
                                    {
                                        selectedSupportRequest.subject
                                    }
                                </p>
                            </div>

                            <button
                                type="button"
                                className="admin-filter-button"
                                onClick={() =>
                                    setSelectedSupportRequest(
                                        null
                                    )
                                }
                            >
                                ✕
                            </button>
                        </div>

                        <div
                            style={{
                                display: "grid",
                                gridTemplateColumns:
                                    "repeat(2, minmax(0, 1fr))",
                                gap: "12px",
                                marginBottom: "18px",
                            }}
                        >
                            <div
                                style={{
                                    padding: "13px",
                                    background: "#f8fafc",
                                    borderRadius: "10px",
                                }}
                            >
                                <span
                                    style={{
                                        display: "block",
                                        color: "#64748b",
                                        fontSize: "11px",
                                        fontWeight: 700,
                                        marginBottom: "5px",
                                    }}
                                >
                                    Customer
                                </span>

                                <strong>
                                    {
                                        selectedSupportRequest.customerName
                                    }
                                </strong>
                            </div>

                            <div
                                style={{
                                    padding: "13px",
                                    background: "#f8fafc",
                                    borderRadius: "10px",
                                }}
                            >
                                <span
                                    style={{
                                        display: "block",
                                        color: "#64748b",
                                        fontSize: "11px",
                                        fontWeight: 700,
                                        marginBottom: "5px",
                                    }}
                                >
                                    Email
                                </span>

                                <strong
                                    style={{
                                        wordBreak:
                                            "break-word",
                                    }}
                                >
                                    {selectedSupportRequest.customerEmail ||
                                        "Not provided"}
                                </strong>
                            </div>
                        </div>

                        <div
                            style={{
                                padding: "18px",
                                background: "#f8fafc",
                                border:
                                    "1px solid #e2e8f0",
                                borderRadius: "12px",
                            }}
                        >
                            <span
                                style={{
                                    display: "block",
                                    color: "#64748b",
                                    fontSize: "12px",
                                    fontWeight: 800,
                                    marginBottom: "8px",
                                }}
                            >
                                CUSTOMER MESSAGE
                            </span>

                            <p
                                style={{
                                    margin: 0,
                                    color: "#334155",
                                    lineHeight: 1.7,
                                }}
                            >
                                {
                                    selectedSupportRequest.message
                                }
                            </p>
                        </div>

                        <div
                            style={{
                                display: "flex",
                                justifyContent:
                                    "flex-end",
                                gap: "10px",
                                marginTop: "20px",
                            }}
                        >
                            <button
                                type="button"
                                style={{
                                    background: "#2563eb",
                                    color: "#ffffff",
                                    border: "none",
                                    borderRadius: "10px",
                                    padding: "8px 16px",
                                    fontWeight: 700,
                                    fontSize: "13px",
                                    cursor: "pointer",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "6px",
                                }}
                                onClick={() =>
                                    handleOpenChatFromRequest(
                                        selectedSupportRequest
                                    )
                                }
                            >
                                💬 Open Live Chat & Reply
                            </button>

                            <button
                                type="button"
                                className="admin-filter-button"
                                onClick={() => {
                                    markNotificationRead(
                                        selectedSupportRequest
                                    );
                                    setSelectedSupportRequest(
                                        null
                                    );
                                }}
                            >
                                Mark as Read
                            </button>

                            <button
                                type="button"
                                className="admin-secondary-button"
                                onClick={() =>
                                    setSelectedSupportRequest(
                                        null
                                    )
                                }
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminNotifications;
