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

    if (type.includes("order")) {
        return "Order Update";
    }

    if (type.includes("payment")) {
        return "Payment Update";
    }

    if (type.includes("reward")) {
        return "Reward Points";
    }

    return (
        notification?.title ||
        "ShopKart Notification"
    );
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

    if (type.includes("order")) {
        return "🛍️";
    }

    if (type.includes("payment")) {
        return "💳";
    }

    if (type.includes("reward")) {
        return "⭐";
    }

    return "🔔";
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

    const [isLoading, setIsLoading] = useState(Boolean(localStorage.getItem("shopkartToken")));
    const [apiError, setApiError] = useState(null);


    /* ========================================================
       LOAD NOTIFICATIONS
    ======================================================== */

    const loadNotifications = async () => {
        const token = localStorage.getItem("shopkartToken");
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
                        orderId: item.orderId || "",
                        read: Boolean(item.read || item.isRead),
                        isRead: Boolean(item.read || item.isRead),
                        createdAt: item.createdAt,
                        productId: item.productId,
                        productName: item.productName,
                        productImage: item.productImage,
                        oldPrice: item.oldPrice,
                        newPrice: item.newPrice,
                        stock: item.newStock ?? item.stock,
                    }));
                    setNotifications(serverItems);
                    setUnreadNotifications(
                        serverItems.filter((item) => !item.read && !item.isRead).length
                    );
                    saveCustomerNotifications(serverItems);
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

        return () => {
            active = false;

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

        const token = localStorage.getItem("shopkartToken");
        if (token && (notification._id || notification.id)) {
            const backendId = notification._id || notification.id;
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

        const token = localStorage.getItem("shopkartToken");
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

        const token = localStorage.getItem("shopkartToken");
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
       BUY / VIEW PRODUCT
    ======================================================== */

    const openProduct = (notification) => {
        const productId =
            notification?.productId ||
            notification?.product?._id ||
            notification?.product?.id ||
            notification?.product?.productId;

        if (productId) {
            navigate(
                `/product/${encodeURIComponent(
                    productId
                )}`
            );

            return;
        }

        navigate("/home");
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
                        (notification) => (

                            <article
                                key={
                                    notification.id
                                }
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
                                                    onClick={() =>
                                                        openProduct(
                                                            notification
                                                        )
                                                    }
                                                    className="notification-view-product"
                                                >
                                                    View Product
                                                </button>
                                            )}

                                        </div>
                                    )}


                                    <div className="notification-bottom-row">

                                        {!notification.read && (
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    markAsRead(
                                                        notification
                                                    )
                                                }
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

                        )
                    )}

                </div>

            </main>

        </div>
    );
}


export default Notifications;
