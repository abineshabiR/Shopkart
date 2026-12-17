import API_BASE_URL from "../config/api";
import { getCustomerWishlist, getNotificationCursorKey } from "./userStorage";

export const getCurrentUserId = () => {
    try {
        const user = JSON.parse(localStorage.getItem("shopkartUser") || "null");
        return user?._id || user?.id || user?.userId || (user?.email ? user.email.toLowerCase().replace(/[^a-z0-9]/g, "_") : "guest");
    } catch {
        return "guest";
    }
};

export const getUserStorageKey = () => {
    const uid = getCurrentUserId();
    return `shopkartCustomerNotifications_${uid}`;
};

const STORAGE_KEY = "shopkartCustomerNotifications";

export const getCustomerNotifications = () => {
    try {
        const userKey = getUserStorageKey();
        let saved = localStorage.getItem(userKey);
        if (!saved && userKey === "shopkartCustomerNotifications_guest") {
            saved = localStorage.getItem(STORAGE_KEY);
        }
        const parsed = saved ? JSON.parse(saved) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

export const saveCustomerNotifications = (notifications) => {
    const userKey = getUserStorageKey();
    localStorage.setItem(
        userKey,
        JSON.stringify(notifications)
    );

    window.dispatchEvent(
        new Event("shopkart-customer-notifications-updated")
    );
};

export const addCustomerNotification = (notification) => {
    const current = getCustomerNotifications();

    const item = {
        id:
            notification.id ||
            `customer-notification-${Date.now()}-${Math.random()
                .toString(36)
                .slice(2, 8)}`,
        type: notification.type || "general",
        title: notification.title || "ShopKart Notification",
        message:
            notification.message ||
            "You have a new ShopKart notification.",
        productId: notification.productId ?? null,
        productName: notification.productName || "",
        productImage:
            notification.productImage ||
            notification.image ||
            "",
        productCategory:
            notification.productCategory ||
            notification.category ||
            "",
        oldPrice:
            notification.oldPrice ?? null,
        newPrice:
            notification.newPrice ?? null,
        stock:
            notification.stock ??
            notification.newStock ??
            null,
        createdAt:
            notification.createdAt ||
            new Date().toISOString(),
        read: false,
    };

    saveCustomerNotifications([
        item,
        ...current,
    ].slice(0, 100));

    return item;
};

export { STORAGE_KEY };

const PRODUCT_NOTIFICATION_API =
    `${API_BASE_URL}/api/notifications/product-events`;


export async function syncProductNotificationsFromServer() {

    try {

        const wishlist = getCustomerWishlist();


        if (
            !Array.isArray(wishlist) ||
            wishlist.length === 0
        ) {

            /*
             * Still advance the server cursor so
             * old events are not repeatedly processed.
             */

            const latestResponse =
                await fetch(
                    `${PRODUCT_NOTIFICATION_API}/latest`,
                    {
                        cache: "no-store",
                    }
                );


            if (
                latestResponse.ok
            ) {

                const latestData =
                    await latestResponse.json();


                if (
                    latestData?.notification?.createdAt
                ) {

                    localStorage.setItem(
                        getNotificationCursorKey(),
                        latestData.notification.createdAt
                    );

                }

            }


            return [];

        }


        const cursor =
            localStorage.getItem(
                getNotificationCursorKey()
            );


        let url =
            PRODUCT_NOTIFICATION_API;


        if (cursor) {

            url +=
                `?since=${encodeURIComponent(
                    cursor
                )}`;

        }


        const response =
            await fetch(
                url,
                {
                    cache: "no-store",
                }
            );


        if (!response.ok) {

            throw new Error(
                "Unable to load backend product notifications"
            );

        }


        const data =
            await response.json();


        const serverNotifications =
            Array.isArray(
                data?.notifications
            )
                ? data.notifications
                : [];


        if (
            serverNotifications.length === 0
        ) {

            return [];

        }


        const wishlistIds =
            new Set();

        wishlist.forEach((item) => {
            [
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
                .forEach((value) => {
                    wishlistIds.add(
                        String(value)
                    );
                });
        });


        const matchingNotifications =
            serverNotifications.filter(
                (notification) => {
                    const productId =
                        String(
                            notification?.productId ??
                            ""
                        );

                    return (
                        productId &&
                        wishlistIds.has(
                            productId
                        )
                    );
                }
            );


        let existingNotifications =
            getCustomerNotifications();


        if (
            !Array.isArray(
                existingNotifications
            )
        ) {

            existingNotifications = [];

        }


        const existingEventKeys =
            new Set(
                existingNotifications
                    .map(
                        (item) =>
                            item?.serverEventKey
                    )
                    .filter(Boolean)
            );


        const newNotifications = [];


        matchingNotifications.forEach(
            (serverNotification) => {

                const eventKey =
                    serverNotification.eventKey;


                if (
                    !eventKey ||
                    existingEventKeys.has(
                        eventKey
                    )
                ) {

                    return;

                }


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
                            String(
                                serverNotification.productId
                            )
                        );
                    });


                const notification = {

                    id:
                        `server-${eventKey}`,

                    serverEventKey:
                        eventKey,

                    type:
                        serverNotification.type,

                    title:
                        serverNotification.title,

                    message:
                        serverNotification.message,

                    productId:
                        serverNotification.productId,

                    productName:
                        serverNotification.productName,

                    productImage:
                        serverNotification.productImage ||
                        wishlistProduct?.image ||
                        wishlistProduct?.imageUrls?.[0] ||
                        wishlistProduct?.images?.[0] ||
                        "",

                    productCategory:
                        serverNotification.productCategory ||
                        wishlistProduct?.category ||
                        "",

                    oldPrice:
                        serverNotification.oldPrice,

                    newPrice:
                        serverNotification.newPrice,

                    currentPrice:
                        serverNotification.newPrice,

                    stock:
                        serverNotification.newStock,

                    quantity:
                        serverNotification.newStock,

                    createdAt:
                        serverNotification.createdAt,

                    read:
                        false,

                    isRead:
                        false,

                    source:
                        "backend",

                };


                newNotifications.push(
                    notification
                );

                existingEventKeys.add(
                    eventKey
                );

            }
        );


        if (
            newNotifications.length > 0
        ) {

            const combined =
                [
                    ...newNotifications,
                    ...existingNotifications,
                ];


            const sorted =
                combined.sort(
                    (
                        first,
                        second
                    ) => {

                        return (
                            new Date(
                                second.createdAt ||
                                0
                            ) -
                            new Date(
                                first.createdAt ||
                                0
                            )
                        );

                    }
                );


            saveCustomerNotifications(sorted);
        }


        /*
         * Store newest server event as cursor.
         */

        const newestEvent =
            serverNotifications.reduce(
                (
                    newest,
                    current
                ) => {

                    if (
                        !newest
                    ) {

                        return current;

                    }


                    return new Date(
                        current.createdAt
                    ) >
                        new Date(
                            newest.createdAt
                        )
                        ? current
                        : newest;

                },
                null
            );


        if (
            newestEvent?.createdAt
        ) {

            localStorage.setItem(
                getNotificationCursorKey(),
                newestEvent.createdAt
            );

        }


        return newNotifications;

    } catch (error) {

        console.error(
            "Backend notification sync failed:",
            error
        );


        /*
         * Backend notification failure must
         * never break the customer page.
         */

        return [];

    }

}

export async function fetchCustomerNotificationsFromServer() {
    try {
        const token = localStorage.getItem("shopkartToken");
        if (!token) return getCustomerNotifications();

        const response = await fetch(`${API_BASE_URL}/api/notifications`, {
            headers: {
                Authorization: `Bearer ${token}`
            }
        });

        if (!response.ok) return getCustomerNotifications();

        const data = await response.json();
        const serverItems = Array.isArray(data?.notifications) ? data.notifications : [];
        const mapped = serverItems.map((item) => ({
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
        }));

        saveCustomerNotifications(mapped);
        return mapped;
    } catch (err) {
        console.error("fetchCustomerNotificationsFromServer error:", err);
        return getCustomerNotifications();
    }
}