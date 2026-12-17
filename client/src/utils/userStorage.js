import API_BASE_URL from "../config/api";

/**
 * userStorage.js
 * 
 * Centralized, account-isolated storage manager for ShopKart.
 * Ensures Cart, Wishlist, and Notifications are strictly isolated by authenticated user ID.
 * Supports guest accounts independently and performs one-time backward-compatible
 * migration of legacy un-scoped data.
 */

export function getActiveUserId() {
    try {
        const user = JSON.parse(localStorage.getItem("shopkartUser") || "null");
        if (!user) return "guest";
        const uid = user._id || user.id || user.userId || (user.email ? user.email.toLowerCase().replace(/[^a-z0-9]/g, "_") : "guest");
        return String(uid).trim() || "guest";
    } catch {
        return "guest";
    }
}

export function getCartStorageKey(targetUserId) {
    const uid = targetUserId || getActiveUserId();
    return `shopkartCart_${uid}`;
}

export function getWishlistStorageKey(targetUserId) {
    const uid = targetUserId || getActiveUserId();
    return `shopkartWishlist_${uid}`;
}

export function getNotificationCursorKey(targetUserId) {
    const uid = targetUserId || getActiveUserId();
    return `shopkartProductNotificationCursor_${uid}`;
}

/**
 * Generate a unique, deterministic item key for cart and wishlist items,
 * taking into account variants (color, storage, options).
 */
export function getItemKey(item) {
    if (!item) return "";
    if (item.cartItemKey) return item.cartItemKey;
    const pid = String(item.id || item.productId || item._id || "").trim();
    const vid = String(item.variantId || item.selectedVariantId || item.selectedVariantSku || item.sku || "").trim();
    const color = String(item.selectedColor || item.color || "").trim().toLowerCase();
    const storage = String(item.selectedStorage || item.storage || "").trim().toLowerCase();
    return `${pid}__${vid}__${color}__${storage}`;
}

/**
 * Retrieve account-specific cart items with automatic legacy migration.
 */
export function getCustomerCart(targetUserId) {
    const key = getCartStorageKey(targetUserId);
    try {
        const raw = localStorage.getItem(key);
        if (raw !== null) {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        }

        // 1-time backward-compatible migration:
        // If account-specific key is not set yet, check if legacy "shopkartCart" has data
        const legacy = localStorage.getItem("shopkartCart");
        if (legacy !== null) {
            const parsedLegacy = JSON.parse(legacy);
            if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
                localStorage.setItem(key, JSON.stringify(parsedLegacy));
                // Clear un-scoped legacy key once migrated
                localStorage.removeItem("shopkartCart");
                return parsedLegacy;
            }
        }
    } catch (err) {
        console.error("Error reading customer cart:", err);
    }
    return [];
}

/**
 * Save account-specific cart items and notify listeners.
 */
export function saveCustomerCart(cartItems, targetUserId) {
    const key = getCartStorageKey(targetUserId);
    const safeCart = Array.isArray(cartItems) ? cartItems : [];
    try {
        localStorage.setItem(key, JSON.stringify(safeCart));
    } catch (err) {
        console.error("Error saving customer cart:", err);
    }
    window.dispatchEvent(new Event("shopkartCartChanged"));
    return safeCart;
}

/**
 * Retrieve account-specific wishlist items with automatic legacy migration.
 */
export function getCustomerWishlist(targetUserId) {
    const key = getWishlistStorageKey(targetUserId);
    try {
        const raw = localStorage.getItem(key);
        if (raw !== null) {
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        }

        // 1-time backward-compatible migration for legacy "shopkartWishlist"
        const legacy = localStorage.getItem("shopkartWishlist");
        if (legacy !== null) {
            const parsedLegacy = JSON.parse(legacy);
            if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
                localStorage.setItem(key, JSON.stringify(parsedLegacy));
                localStorage.removeItem("shopkartWishlist");
                return parsedLegacy;
            }
        }
    } catch (err) {
        console.error("Error reading customer wishlist:", err);
    }
    return [];
}

/**
 * Save account-specific wishlist items and notify listeners.
 */
export function saveCustomerWishlist(wishlistItems, targetUserId) {
    const key = getWishlistStorageKey(targetUserId);
    const safeWishlist = Array.isArray(wishlistItems) ? wishlistItems : [];
    try {
        localStorage.setItem(key, JSON.stringify(safeWishlist));
    } catch (err) {
        console.error("Error saving customer wishlist:", err);
    }
    window.dispatchEvent(new Event("shopkartWishlistChanged"));

    // Async sync with MongoDB if authenticated
    try {
        const token = localStorage.getItem("shopkartToken");
        if (token) {
            const productIds = safeWishlist
                .map((item) => item?.id || item?.productId || item?._id || item?.sku)
                .filter(Boolean);
            fetch(`${API_BASE_URL}/api/users/wishlist/sync`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ productIds })
            }).catch(() => {});
        }
    } catch {}

    return safeWishlist;
}

/**
 * Synchronize local wishlist with MongoDB for the authenticated user.
 * If local storage is empty, attempts to hydrate from MongoDB first to prevent data loss.
 */
export async function syncUserWishlistWithServer() {
    try {
        const token = localStorage.getItem("shopkartToken");
        if (!token) return;

        let currentLocalWishlist = getCustomerWishlist();

        // If local storage is empty, check if MongoDB has saved wishlist items to hydrate
        if (!Array.isArray(currentLocalWishlist) || currentLocalWishlist.length === 0) {
            try {
                const res = await fetch(`${API_BASE_URL}/api/users/wishlist`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data?.wishlist) && data.wishlist.length > 0) {
                        saveCustomerWishlist(data.wishlist);
                        return data.wishlist;
                    }
                }
            } catch (fetchErr) {
                console.warn("Could not fetch remote wishlist for hydration:", fetchErr.message);
            }
        }

        const productIds = currentLocalWishlist
            .map((item) => item?.id || item?.productId || item?._id || item?.sku)
            .filter(Boolean);

        if (productIds.length > 0) {
            await fetch(`${API_BASE_URL}/api/users/wishlist/sync`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ productIds })
            });
        }
    } catch (err) {
        console.warn("Could not sync wishlist with server:", err.message);
    }
}
