import {
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    Link,
    useNavigate,
} from "react-router-dom";

import {
    getCustomerNotifications,
    saveCustomerNotifications,
    syncProductNotificationsFromServer,
} from "../../utils/customerNotifications";
import API_BASE_URL from "../../config/api";
import { getRoleAuthToken, getSupportSocket } from "../../services/socketClient";

import {
    getProductImage,
} from "../../utils/customerProductImages";
import {
    getCustomerCart,
    getCustomerWishlist,
} from "../../utils/userStorage";

import "./Notifications.css";


import CustomerHeader from "./CustomerHeader";

/* ============================================================
   HELPERS
============================================================ */

function getNotificationId(notification, index) {
    return (
        notification?.id ||
        notification?._id ||
        `notification-${index}`
    );
}


function getNotificationType(notification) {
    return String(
        notification?.type ||
        notification?.category ||
        "general"
    ).toLowerCase();
}


function getNotificationTitle(notification) {
    if (notification?.title) {
        return notification.title;
    }

    const type = getNotificationType(notification);

    if (type.includes("price")) {
        return "Price Drop Alert";
    }

    if (
        type.includes("stock") ||
        type.includes("inventory")
    ) {
        return "Stock Alert";
    }

    if (type.includes("back")) {
        return "Back in Stock";
    }

    if (type.includes("order") || type.includes("shipment")) {
        return "Order Update";
    }

    if (type.includes("payment")) {
        return "Payment Update";
    }

    if (type.includes("reward")) {
        return "Reward Points";
    }

    if (type.includes("support")) {
        return "Customer Support";
    }

    return "ShopKart Notification";
}


function getNotificationIcon(notification) {
    const type = getNotificationType(notification);

    if (type.includes("price")) {
        return "📉";
    }

    if (type.includes("back")) {
        return "📦";
    }

    if (type.includes("stock")) {
        return "⚠️";
    }

    if (type.includes("support")) {
        return "💬";
    }

    if (type.includes("payment")) {
        return "💳";
    }

    if (
        type.includes("order") ||
        type.includes("shipment") ||
        type.includes("shipped") ||
        type.includes("packed") ||
        type.includes("delivered")
    ) {
        return "🛍️";
    }

    if (type.includes("reward")) {
        return "⭐";
    }

    return "🔔";
}


function resolveCustomerDestination(notification) {
    const type = getNotificationType(notification);
    const meta = notification?.metadata && typeof notification.metadata === "object"
        ? notification.metadata
        : {};
    const orderId = String(notification?.orderId || meta.orderId || "").trim();
    const productId = String(
        notification?.productId ||
        notification?.product?._id ||
        notification?.product?.id ||
        notification?.product?.productId ||
        meta.productId ||
        ""
    ).trim();
    const chatKey = String(notification?.chatKey || meta.chatKey || "").trim();
    const ticketId = String(notification?.ticketId || meta.ticketId || "").trim();

    if (type.includes("support") || chatKey || ticketId) {
        const params = new URLSearchParams();
        params.set("tab", "chat");
        if (chatKey) params.set("chatKey", chatKey);
        if (ticketId) params.set("ticketId", ticketId);
        if (orderId) params.set("orderId", orderId);
        return { route: `/support?${params.toString()}`, label: "Open Support Chat" };
    }

    if (type.includes("price") || type.includes("stock") || type.includes("back")) {
        if (productId) {
            return { route: `/product/${encodeURIComponent(productId)}`, label: "View Product" };
        }
        return { route: "/wishlist", label: "View Wishlist" };
    }

    if (
        type.includes("order") ||
        type.includes("shipment") ||
        type.includes("shipped") ||
        type.includes("packed") ||
        type.includes("processing") ||
        type.includes("out for") ||
        type.includes("delivered") ||
        type.includes("cancel") ||
        type.includes("return") ||
        type.includes("payment")
    ) {
        if (orderId) {
            return { route: `/orders/${encodeURIComponent(orderId)}`, label: "View Order" };
        }
        return { route: "/orders", label: "View Orders" };
    }

    if (type.includes("reward")) {
        if (orderId) {
            return { route: `/orders/${encodeURIComponent(orderId)}`, label: "View Order" };
        }
        return { route: "/account", label: "View Rewards" };
    }

    if (orderId) {
        return { route: `/orders/${encodeURIComponent(orderId)}`, label: "View Order" };
    }
    if (productId) {
        return { route: `/product/${encodeURIComponent(productId)}`, label: "View Product" };
    }

    return { route: null, label: "View Details" };
}


function getNotificationMessage(notification) {
    return (
        notification?.message ||
        notification?.description ||
        "You have a new ShopKart notification."
    );
}


function getNotificationDate(notification) {
    const value =
        notification?.createdAt ||
        notification?.updatedAt ||
        notification?.date ||
        notification?.timestamp;

    if (!value) {
        return "Just now";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Just now";
    }

    return date.toLocaleString(
        "en-IN",
        {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        }
    );
}


function getProductName(notification) {
    return (
        notification?.productName ||
        notification?.product?.name ||
        notification?.product?.productName ||
        notification?.product?.title ||
        ""
    );
}


function getNotificationProductImage(notification) {
    const directImage =
        notification?.productImage ||
        notification?.image ||
        notification?.product?.image ||
        notification?.product?.imageUrls?.[0] ||
        notification?.product?.images?.[0];

    if (directImage) {
        return directImage;
    }

    const productId =
        notification?.productId ||
        notification?.product?._id ||
        notification?.product?.id ||
        notification?.product?.productId;

    if (productId) {
        try {
            const wishlist = getCustomerWishlist();

            if (Array.isArray(wishlist)) {
                const wishlistProduct =
                    wishlist.find((item) => {
                        const ids = [
                            item?.id,
                            item?.productId,
                            item?._id,
                            item?.sku,
                        ]
                            .filter(
                                (value) =>
                                    value !== undefined &&
                                    value !== null &&
                                    value !== ""
                            )
                            .map(String);

                        return ids.includes(
                            String(productId)
                        );
                    });

                if (wishlistProduct) {
                    return getProductImage(
                        wishlistProduct
                    );
                }
            }
        } catch (error) {
            console.error(
                "Unable to load notification product image:",
                error
            );
        }
    }

    return getProductImage(
        notification?.product || notification
    );
}


function getProductId(notification) {
    return (
        notification?.productId ||
        notification?.product?._id ||
        notification?.product?.id ||
        notification?.product?.productId ||
        ""
    );
}


function getOldPrice(notification) {
    const value =
        notification?.oldPrice ??
        notification?.previousPrice ??
        notification?.originalPrice;

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : null;
}


function getNewPrice(notification) {
    const value =
        notification?.newPrice ??
        notification?.currentPrice ??
        notification?.price ??
        notification?.product?.price;

    if (
        value === undefined ||
        value === null ||
        value === ""
    ) {
        return null;
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : null;
}


function getStock(notification) {
    const value =
        notification?.stock ??
        notification?.quantity ??
        notification?.product?.stock;

    if (
        typeof value === "object" &&
        value !== null
    ) {
        return Number(
            value.quantity || 0
        );
    }

    const number = Number(value);

    return Number.isFinite(number)
        ? number
        : null;
}


/* ============================================================
   COMPONENT
============================================================ */

function Notifications() {
    const navigate = useNavigate();

    const [
        notifications,
        setNotifications,
    ] = useState([]);

    const [
        unreadNotifications,
        setUnreadNotifications,
    ] = useState(0);

    const [
        wishlist,
        setWishlist,
    ] = useState([]);

    const [
        cart,
        setCart,
    ] = useState([]);

    const [
        search,
        setSearch,
    ] = useState("");

    const [isLoading, setIsLoading] = useState(Boolean(getRoleAuthToken("customer")));
    const [apiError, setApiError] = useState(null);
    const [selectedNotification, setSelectedNotification] = useState(null);


    /* ========================================================
       LOAD NOTIFICATIONS
    ======================================================== */

    const loadNotifications = async () => {
        const token = getRoleAuthToken("customer");
        if (token) {
            setApiError(null);
            try {
                const response = await fetch(`${API_BASE_URL}/api/notifications`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (!response.ok) {
                    throw new Error(`Failed to load notifications from server (Status ${response.status})`);
                }
                const data = await response.json();
                if (Array.isArray(data?.notifications)) {
                    const serverItems = data.notifications.map((item) => ({
                        id: item._id || item.id,
                        _id: item._id,
                        type: item.type || "general",
                        title: item.title,
                        message: item.message,
                        orderId: item.orderId || item.metadata?.orderId || "",
                        read: Boolean(item.read || item.isRead),
                        isRead: Boolean(item.read || item.isRead),
                        createdAt: item.createdAt,
                        productId: item.productId || item.metadata?.productId || "",
                        productName: item.productName,
                        productImage: item.productImage,
                        oldPrice: item.oldPrice,
                        newPrice: item.newPrice,
                        stock: item.newStock ?? item.stock,
                        metadata: item.metadata && typeof item.metadata === "object" ? item.metadata : {},
                    }));
                    const existingLocal = getCustomerNotifications();
                    const serverIds = new Set(serverItems.map((s) => String(s._id || s.id)));
                    const extraLocal = Array.isArray(existingLocal)
                        ? existingLocal.filter((item) => {
                            const idStr = String(item?.id || "");
                            return !item?._id && idStr.startsWith("customer-notification-") && !serverIds.has(idStr);
                        })
                        : [];
                    const combinedItems = [...serverItems, ...extraLocal];
                    setNotifications(combinedItems);
                    setUnreadNotifications(
                        combinedItems.filter((item) => !item.read && !item.isRead).length
                    );
                    saveCustomerNotifications(combinedItems);
                }
            } catch (err) {
                console.error("Failed to load notifications from server:", err);
                setApiError(err.message || "Failed to load notifications");
                const local = getCustomerNotifications();
                if (local.length > 0) {
                    setNotifications(local);
                    setUnreadNotifications(local.filter((item) => !item.read && !item.isRead).length);
                }
            } finally {
                setIsLoading(false);
            }
        } else {
            const items = getCustomerNotifications();
            setNotifications(Array.isArray(items) ? items : []);
            setUnreadNotifications(
                Array.isArray(items)
                    ? items.filter((item) => !item.read && !item.isRead).length
                    : 0
            );
            setIsLoading(false);
        }
    };


    /* ========================================================
       LOAD WISHLIST + CART
    ======================================================== */

    const loadCustomerCounts = () => {
        try {
            const savedWishlist = getCustomerWishlist();
            const savedCart = getCustomerCart();

            setWishlist(
                Array.isArray(savedWishlist)
                    ? savedWishlist
                    : []
            );

            setCart(
                Array.isArray(savedCart)
                    ? savedCart
                    : []
            );
        } catch {
            setWishlist([]);
            setCart([]);
        }
    };


    useEffect(() => {
        let active = true;

        const initializeNotifications = async () => {
            /*
             * Pull product price/stock events from MongoDB first.
             * This is important when the customer opens /notifications
             * directly instead of visiting /wishlist first.
             */
            await syncProductNotificationsFromServer();

            if (!active) {
                return;
            }

            loadNotifications();
            loadCustomerCounts();
        };

        initializeNotifications();

        const events = [
            "shopkart-customer-notifications-updated",
            "shopkartWishlistChanged",
            "shopkartCartChanged",
            "shopkartAuthChanged",
            "storage",
        ];

        const handleUpdate = () => {
            loadNotifications();
            loadCustomerCounts();
        };

        events.forEach(
            (eventName) => {
                window.addEventListener(
                    eventName,
                    handleUpdate
                );
            }
        );

        const custSocket = getSupportSocket("customer");
        custSocket.on("notification:created", handleUpdate);
        custSocket.on("notification:updated", handleUpdate);

        return () => {
            active = false;
            custSocket.off("notification:created", handleUpdate);
            custSocket.off("notification:updated", handleUpdate);

            events.forEach(
                (eventName) => {
                    window.removeEventListener(
                        eventName,
                        handleUpdate
                    );
                }
            );
        };
    }, []);


    /* ========================================================
       NORMALIZED NOTIFICATIONS
    ======================================================== */

    const normalizedNotifications =
        useMemo(() => {
            return notifications
                .map(
                    (
                        notification,
                        index
                    ) => {
                        return {
                            ...notification,

                            id:
                                getNotificationId(
                                    notification,
                                    index
                                ),

                            type:
                                getNotificationType(
                                    notification
                                ),

                            title:
                                getNotificationTitle(
                                    notification
                                ),

                            message:
                                getNotificationMessage(
                                    notification
                                ),

                            icon:
                                getNotificationIcon(
                                    notification
                                ),

                            date:
                                getNotificationDate(
                                    notification
                                ),

                            productName:
                                getProductName(
                                    notification
                                ),

                            productImage:
                                getNotificationProductImage(
                                    notification
                                ),

                            productId:
                                getProductId(
                                    notification
                                ),

                            oldPrice:
                                getOldPrice(
                                    notification
                                ),

                            newPrice:
                                getNewPrice(
                                    notification
                                ),

                            stock:
                                getStock(
                                    notification
                                ),

                            read: Boolean(notification?.read || notification?.isRead),
                        };
                    }
                )
                .sort(
                    (
                        first,
                        second
                    ) => {
                        const firstDate =
                            new Date(
                                first.createdAt ||
                                first.updatedAt ||
                                0
                            );

                        const secondDate =
                            new Date(
                                second.createdAt ||
                                second.updatedAt ||
                                0
                            );

                        return (
                            secondDate -
                            firstDate
                        );
                    }
                );
        }, [notifications]);


    /* ========================================================
       MARK SINGLE NOTIFICATION READ
    ======================================================== */

    const markAsRead = async (notification) => {
        if (!notification) return;

        const targetId = notification._id || notification.id;

        const updatedNotifications = notifications.map((item, index) => {
            const itemId = getNotificationId(item, index);
            if (
                String(itemId) === String(targetId) ||
                (item._id && String(item._id) === String(targetId))
            ) {
                return {
                    ...item,
                    read: true,
                    isRead: true,
                };
            }
            return item;
        });

        saveCustomerNotifications(updatedNotifications);
        setNotifications(updatedNotifications);
        setUnreadNotifications(
            updatedNotifications.filter((item) => !item.read && !item.isRead).length
        );

        const token = getRoleAuthToken("customer");
        const backendId = notification._id || notification.id;
        if (token && backendId && /^[0-9a-fA-F]{24}$/.test(String(backendId))) {
            try {
                await fetch(`${API_BASE_URL}/api/notifications/${backendId}/read`, {
                    method: "PATCH",
                    headers: { Authorization: `Bearer ${token}` }
                });
            } catch (err) {
                console.error("Error updating notification status on server:", err);
            }
        }
    };

    const handleNotificationClick = async (notification) => {
        if (!notification) return;
        if (!notification.read) {
            await markAsRead(notification);
        }
        const dest = resolveCustomerDestination(notification);
        if (dest.route) {
            navigate(dest.route);
        } else {
            setSelectedNotification(notification);
        }
    };


    /* ========================================================
       MARK ALL READ
    ======================================================== */

    const markAllAsRead = async () => {
        const updatedNotifications = notifications.map((notification) => ({
            ...notification,
            read: true,
            isRead: true,
        }));

        saveCustomerNotifications(updatedNotifications);
        setNotifications(updatedNotifications);
        setUnreadNotifications(0);

        const token = getRoleAuthToken("customer");
        if (token) {
            try {
                await fetch(`${API_BASE_URL}/api/notifications/read-all`, {
                    method: "PATCH",
                    headers: { Authorization: `Bearer ${token}` }
                });
            } catch (err) {
                console.error("Error marking all read on server:", err);
            }
        }
    };


    /* ========================================================
       CLEAR ALL
    ======================================================== */

    const clearAll = async () => {
        saveCustomerNotifications([]);
        setNotifications([]);
        setUnreadNotifications(0);

        const token = getRoleAuthToken("customer");
        if (token) {
            try {
                await fetch(`${API_BASE_URL}/api/notifications/clear`, {
                    method: "DELETE",
                    headers: { Authorization: `Bearer ${token}` }
                });
            } catch (err) {
                console.error("Error clearing notifications on server:", err);
            }
        }
    };


    /* ========================================================
       LOADING & ERROR & EMPTY STATES
    ======================================================== */

    if (isLoading && normalizedNotifications.length === 0) {
        return (
            <div className="shopping-page">
                <CustomerHeader active="notifications" />
                <main className="notifications-page">
                    <div className="notifications-header">
                        <div>
                            <h1>Notifications</h1>
                            <p>Stay updated with your ShopKart activity.</p>
                        </div>
                    </div>
                    <div className="notifications-empty">
                        <div className="empty-icon">⏳</div>
                        <h2>Loading notifications...</h2>
                        <p>Please wait while we fetch your latest updates.</p>
                    </div>
                </main>
            </div>
        );
    }

    if (apiError && normalizedNotifications.length === 0) {
        return (
            <div className="shopping-page">
                <CustomerHeader active="notifications" />
                <main className="notifications-page">
                    <div className="notifications-header">
                        <div>
                            <h1>Notifications</h1>
                            <p>Stay updated with your ShopKart activity.</p>
                        </div>
                    </div>
                    <div className="notifications-empty">
                        <div className="empty-icon">⚠️</div>
                        <h2>Unable to load notifications</h2>
                        <p>{apiError}</p>
                        <button
                            type="button"
                            onClick={() => {
                                setIsLoading(true);
                                loadNotifications();
                            }}
                            className="continue-shopping-button"
                            style={{ cursor: "pointer", border: "none" }}
                        >
                            Retry
                        </button>
                    </div>
                </main>
            </div>
        );
    }

    if (
        normalizedNotifications.length ===
        0
    ) {
        return (
            <div className="shopping-page">

                <CustomerHeader active="notifications" />

                <main className="notifications-page">

                    <div className="notifications-header">

                        <div>
                            <h1>
                                Notifications
                            </h1>

                            <p>
                                Stay updated with your ShopKart activity.
                            </p>
                        </div>

                    </div>

                    <div className="notifications-empty">

                        <div className="empty-icon">
                            🔔
                        </div>

                        <h2>
                            No notifications
                        </h2>

                        <p>
                            You are all caught up!
                        </p>

                        <Link
                            to="/home"
                            className="continue-shopping-button"
                        >
                            Continue Shopping
                        </Link>

                    </div>

                </main>

            </div>
        );
    }


/* ========================================================
       MAIN RENDER
    ======================================================== */

    return (
        <div className="shopping-page">

            <CustomerHeader active="notifications" />


                        <main className="notifications-page">
                {apiError && (
                    <div style={{ background: "#fff5f5", border: "1px solid #f1bcbc", borderRadius: "10px", padding: "12px 18px", color: "#d32f2f", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <span>⚠️ {apiError}</span>
                        <button type="button" onClick={() => loadNotifications()} className="notification-action-button" style={{ padding: "6px 12px", fontSize: "12px" }}>Retry</button>
                    </div>
                )}

                <div className="notifications-header">

                    <div>

                        <h1>
                            Notifications
                        </h1>

                        <p>
                            Stay updated with your ShopKart activity.
                        </p>

                    </div>

                    <div className="notification-actions">

                        {unreadNotifications > 0 && (
                            <button
                                type="button"
                                onClick={
                                    markAllAsRead
                                }
                                className="notification-action-button"
                            >
                                Mark all as read
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={
                                clearAll
                            }
                            className="notification-clear-button"
                        >
                            Clear all
                        </button>

                    </div>

                </div>


                <div className="notification-list">

                    {normalizedNotifications.map(
                        (notification) => {
                            const destination = resolveCustomerDestination(notification);
                            return (

                            <article
                                key={
                                    notification.id
                                }
                                role="button"
                                tabIndex={0}
                                onClick={() => handleNotificationClick(notification)}
                                onKeyDown={(e) => {
                                    if (e.key === "Enter" || e.key === " ") {
                                        e.preventDefault();
                                        handleNotificationClick(notification);
                                    }
                                }}
                                style={{ cursor: "pointer" }}
                                className={`notification-card ${
                                    notification.read
                                        ? "read"
                                        : "unread"
                                }`}
                            >

                                <div className="notification-icon">

                                    {notification.icon}

                                </div>


                                <div className="notification-content">

                                    <div className="notification-top-row">

                                        <div>

                                            <h3>
                                                {
                                                    notification.title
                                                }
                                            </h3>

                                            <span className="notification-date">
                                                {
                                                    notification.date
                                                }
                                            </span>

                                        </div>

                                        {!notification.read && (
                                            <span className="notification-unread-dot">
                                                New
                                            </span>
                                        )}

                                    </div>


                                    <p className="notification-message">
                                        {
                                            notification.message
                                        }
                                    </p>


                                    {notification.productName && (
                                        <div className="notification-product">

                                            {notification.productImage ? (
                                                <img
                                                    src={
                                                        notification.productImage
                                                    }
                                                    alt={
                                                        notification.productName
                                                    }
                                                    className="notification-product-image"
                                                    onError={(
                                                        event
                                                    ) => {
                                                        event.currentTarget.style.display =
                                                            "none";
                                                    }}
                                                />
                                            ) : (
                                                <div className="notification-product-placeholder">
                                                    🛍️
                                                </div>
                                            )}

                                            <div className="notification-product-info">

                                                <strong>
                                                    {
                                                        notification.productName
                                                    }
                                                </strong>

                                                {notification.type.includes(
                                                    "price"
                                                ) && (
                                                    <div className="notification-price">

                                                        {notification.oldPrice !==
                                                            null && (
                                                            <span className="old-price">
                                                                ₹
                                                                {notification.oldPrice.toLocaleString(
                                                                    "en-IN"
                                                                )}
                                                            </span>
                                                        )}

                                                        {notification.newPrice !==
                                                            null && (
                                                            <span className="new-price">
                                                                ₹
                                                                {notification.newPrice.toLocaleString(
                                                                    "en-IN"
                                                                )}
                                                            </span>
                                                        )}

                                                    </div>
                                                )}

                                                {notification.type.includes(
                                                    "stock"
                                                ) &&
                                                    notification.stock !==
                                                        null && (
                                                        <div className="notification-stock">

                                                            Stock:
                                                            {" "}
                                                            {
                                                                notification.stock
                                                            }

                                                        </div>
                                                    )}

                                            </div>

                                            {notification.productId && (
                                                <button
                                                    type="button"
                                                    onClick={(event) => {
                                                        event.stopPropagation();
                                                        handleNotificationClick(notification);
                                                    }}
                                                    className="notification-view-product"
                                                >
                                                    View Product
                                                </button>
                                            )}

                                        </div>
                                    )}


                                    <div className="notification-bottom-row">

                                        <button
                                            type="button"
                                            onClick={(event) => {
                                                event.stopPropagation();
                                                handleNotificationClick(notification);
                                            }}
                                            className="notification-view-product"
                                        >
                                            {destination.label} →
                                        </button>

                                        {!notification.read && (
                                            <button
                                                type="button"
                                                onClick={(event) => {
                                                    event.stopPropagation();
                                                    markAsRead(notification);
                                                }}
                                                className="notification-read-button"
                                            >
                                                Mark as read
                                            </button>
                                        )}

                                        {notification.read && (
                                            <span className="notification-read-label">
                                                ✓ Read
                                            </span>
                                        )}

                                    </div>

                                </div>

                            </article>

                            );
                        }
                    )}

                </div>

                {selectedNotification && (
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
                        onClick={() => setSelectedNotification(null)}
                    >
                        <div
                            style={{
                                width: "min(520px, 100%)",
                                background: "#ffffff",
                                borderRadius: "16px",
                                padding: "24px",
                                boxShadow: "0 20px 60px rgba(15, 23, 42, 0.25)",
                            }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                                <h2 style={{ margin: 0, fontSize: "18px", color: "#0f172a" }}>
                                    {selectedNotification.icon} {selectedNotification.title}
                                </h2>
                                <button
                                    type="button"
                                    onClick={() => setSelectedNotification(null)}
                                    style={{ background: "transparent", border: "none", fontSize: "18px", cursor: "pointer", color: "#64748b" }}
                                    aria-label="Close notification details"
                                >
                                    ✕
                                </button>
                            </div>
                            <p style={{ margin: "0 0 12px", fontSize: "12px", color: "#64748b" }}>
                                {selectedNotification.date}
                            </p>
                            <p style={{ margin: "0 0 18px", fontSize: "14px", color: "#334155", lineHeight: 1.6 }}>
                                {selectedNotification.message}
                            </p>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                                <button
                                    type="button"
                                    className="notification-action-button"
                                    onClick={() => setSelectedNotification(null)}
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                )}

            </main>

        </div>
    );
}


export default Notifications;
