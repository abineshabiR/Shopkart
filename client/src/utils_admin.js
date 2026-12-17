import API_BASE_URL from "./config/api";

export const ORDER_STATUS = {
    PLACED: "Order Placed",
    PROCESSING: "Processing",
    SHIPPED: "Shipped",
    OUT_FOR_DELIVERY: "Out for Delivery",
    DELIVERED: "Delivered",
    CANCELLED: "Cancelled"
};

export const ORDER_STATUS_FILTERS = [
    "All",
    ORDER_STATUS.PLACED,
    ORDER_STATUS.PROCESSING,
    ORDER_STATUS.SHIPPED,
    ORDER_STATUS.OUT_FOR_DELIVERY,
    ORDER_STATUS.DELIVERED,
    ORDER_STATUS.CANCELLED
];

export function normalizeOrderStatus(value) {
    const status = String(value || "").trim().toLowerCase();

    if (["pending", "created", "order placed", "orderplaced", "placed"].includes(status)) {
        return ORDER_STATUS.PLACED;
    }
    if (status === "processing") return ORDER_STATUS.PROCESSING;
    if (["in transit", "in-transit", "shipped", "dispatched", "dispatch"].includes(status)) {
        return ORDER_STATUS.SHIPPED;
    }
    if (["out for delivery", "out_for_delivery", "out-for-delivery"].includes(status)) {
        return ORDER_STATUS.OUT_FOR_DELIVERY;
    }
    if (["delivered", "complete", "completed"].includes(status)) return ORDER_STATUS.DELIVERED;
    if (["cancelled", "canceled", "cancel"].includes(status)) return ORDER_STATUS.CANCELLED;

    return ORDER_STATUS.PLACED;
}

export function getOrderId(order) {
    return String(order?.orderId || order?.id || order?._id || "").trim();
}

export function getCustomer(order) {
    return order?.customer || order?.user || {};
}

export function getCustomerName(order) {
    const customer = getCustomer(order);
    return customer.name || order?.customerName || "Customer";
}

export function getCustomerEmail(order) {
    const customer = getCustomer(order);
    return customer.email || order?.customerEmail || "";
}

export function getCustomerPhone(order) {
    const customer = getCustomer(order);
    return customer.phone || order?.customerPhone || "";
}

export function getOrderProducts(order) {
    if (Array.isArray(order?.products)) return order.products;
    if (Array.isArray(order?.items)) return order.items;
    if (Array.isArray(order?.orderItems)) return order.orderItems;
    return [];
}

export function getProductName(product) {
    return product?.name || product?.title || product?.productName || product?.product?.name || product?.product?.title || "Product";
}

export function getProductImage(product) {
    if (Array.isArray(product?.images) && product.images.length) return product.images[0];
    return product?.image || product?.productImage || product?.thumbnail || product?.product?.image || "";
}

export function getOrderAmount(order) {
    return Number(order?.totalAmount ?? order?.total ?? order?.grandTotal ?? order?.amount ?? 0) || 0;
}

export function normalizeSearch(value) {
    return String(value || "").trim().replace(/^#/, "").toLowerCase();
}

const API_SERVER = API_BASE_URL;
let lastOrdersSyncTime = 0;
let isSyncingOrders = false;

export function getAdminAuthHeader() {
    const token = localStorage.getItem("shopkartAdminToken") || localStorage.getItem("shopkartToken") || "";
    return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function syncOrdersWithServer() {
    if (isSyncingOrders) return;
    isSyncingOrders = true;
    try {
        const response = await fetch(`${API_SERVER}/api/orders`, {
            headers: {
                ...getAdminAuthHeader()
            }
        });
        if (!response.ok) return;
        const data = await response.json();
        const serverOrders = Array.isArray(data.orders) ? data.orders : [];

        let localOrders = [];
        try {
            localOrders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
            if (!Array.isArray(localOrders)) localOrders = [];
        } catch {
            localOrders = [];
        }

        const map = new Map();
        // Server orders take initial priority
        serverOrders.forEach((o) => {
            const id = getOrderId(o);
            if (id) map.set(id, o);
        });

        // Any local order not yet on server or newer is preserved
        localOrders.forEach((o) => {
            const id = getOrderId(o);
            if (!id) return;
            if (!map.has(id)) {
                map.set(id, o);
                // Also asynchronously save to server
                saveOrderToServer(o).catch(() => {});
            } else {
                // If local order has more recent tracking or status, merge cleanly
                const serverOrd = map.get(id);
                map.set(id, { ...serverOrd, ...o });
            }
        });

        const merged = Array.from(map.values());
        localStorage.setItem("shopkartOrders", JSON.stringify(merged));
        lastOrdersSyncTime = Date.now();
        window.dispatchEvent(new Event("shopkart-orders-updated"));
    } catch {
        // Offline / server unreachable — continue with local cached orders
    } finally {
        isSyncingOrders = false;
    }
}

export async function fetchAdminCustomers() {
    try {
        const response = await fetch(`${API_SERVER}/api/auth/customers`, {
            headers: { ...getAdminAuthHeader() }
        });
        if (response.ok) {
            const data = await response.json();
            const customers = Array.isArray(data?.customers)
                ? data.customers
                : Array.isArray(data?.users)
                ? data.users
                : [];
            if (customers.length > 0) {
                localStorage.setItem("shopkartCustomers", JSON.stringify(customers));
                window.dispatchEvent(new Event("shopkart-customers-updated"));
                return customers;
            }
        }
    } catch (err) {
        console.warn("Could not fetch customers from server:", err.message);
    }
    try {
        const saved = JSON.parse(localStorage.getItem("shopkartCustomers") || "[]");
        return Array.isArray(saved) ? saved : [];
    } catch {
        return [];
    }
}

export async function saveOrderToServer(order) {
    if (!order) return null;
    try {
        const response = await fetch(`${API_SERVER}/api/orders`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                ...getAdminAuthHeader()
            },
            body: JSON.stringify({ order }),
        });
        if (!response.ok) return null;
        return await response.json();
    } catch (err) {
        console.warn("Could not save order to server:", err.message);
        return null;
    }
}

export async function updateOrderOnServer(orderId, updates) {
    if (!orderId || !updates) return null;
    try {
        const response = await fetch(`${API_SERVER}/api/orders/${encodeURIComponent(orderId)}`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                ...getAdminAuthHeader()
            },
            body: JSON.stringify(updates),
        });
        if (!response.ok) return null;
        return await response.json();
    } catch (err) {
        console.warn("Could not update order on server:", err.message);
        return null;
    }
}

export function readOrders() {
    // Throttled background sync (every 6 seconds)
    if (Date.now() - lastOrdersSyncTime > 6000) {
        syncOrdersWithServer().catch(() => {});
    }

    try {
        const orders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
        return Array.isArray(orders) ? orders : [];
    } catch {
        return [];
    }
}

export function writeOrders(orders) {
    localStorage.setItem("shopkartOrders", JSON.stringify(orders));
    window.dispatchEvent(new Event("shopkart-orders-updated"));

    // Async sync updated orders to server
    if (Array.isArray(orders)) {
        orders.forEach((ord) => {
            const id = getOrderId(ord);
            if (id) {
                updateOrderOnServer(id, {
                    orderStatus: ord.orderStatus || ord.status,
                    trackingHistory: ord.trackingHistory,
                    trackingLocation: ord.trackingLocation || ord.currentLocation,
                    trackingId: ord.trackingId,
                    paymentStatus: ord.paymentStatus,
                }).catch(() => {});
            }
        });
    }
}

export async function fetchAdminProducts() {
    try {
        const response = await fetch(`${API_SERVER}/api/products`);
        if (response.ok) {
            const data = await response.json();
            if (Array.isArray(data.products)) {
                localStorage.setItem("shopkartAdminProducts", JSON.stringify(data.products));
                localStorage.setItem("shopkartProducts", JSON.stringify(data.products));
                return data.products;
            }
        }
    } catch (err) {
        console.warn("Could not fetch products from server, using local fallback:", err.message);
    }
    return readProducts();
}

export async function updateProductOnServer(productId, updates) {
    if (!productId || !updates) return null;
    try {
        const response = await fetch(`${API_SERVER}/api/products/${encodeURIComponent(productId)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(updates),
        });
        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.message || "Failed to update product on server");
        }
        const data = await response.json();
        window.dispatchEvent(new Event("shopkart-products-updated"));
        return data.product;
    } catch (err) {
        console.error("updateProductOnServer error:", err);
        throw err;
    }
}

export async function updateProductStockOnServer(productId, newStock, variantId = null) {
    const payload = {
        stock: Math.max(0, Math.floor(Number(newStock) || 0))
    };
    if (variantId) {
        payload.variantId = variantId;
        payload.variantStock = payload.stock;
    }
    return await updateProductOnServer(productId, payload);
}

export async function deleteProductOnServer(productId) {
    if (!productId) return false;
    try {
        const response = await fetch(`${API_SERVER}/api/products/${encodeURIComponent(productId)}`, {
            method: "DELETE"
        });
        if (response.ok) {
            window.dispatchEvent(new Event("shopkart-products-updated"));
            return true;
        }
    } catch (err) {
        console.warn("Could not delete product on server:", err.message);
    }
    return false;
}

export function readProducts() {
    try {
        const adminProducts = JSON.parse(localStorage.getItem("shopkartAdminProducts") || "[]");
        if (Array.isArray(adminProducts) && adminProducts.length) return adminProducts;
    } catch {
        // Fall through to the customer product source.
    }

    try {
        const products = JSON.parse(localStorage.getItem("shopkartProducts") || "[]");
        return Array.isArray(products) ? products : [];
    } catch {
        return [];
    }
}

export function writeProducts(products) {
    localStorage.setItem("shopkartAdminProducts", JSON.stringify(products));
    localStorage.setItem("shopkartProducts", JSON.stringify(products));
    window.dispatchEvent(new Event("shopkart-products-updated"));
}

export function statusClass(status) {
    return normalizeOrderStatus(status).toLowerCase().replace(/\s+/g, "-");
}

export function canCancelOrder(status) {
    const normalized = normalizeOrderStatus(status);
    return normalized !== ORDER_STATUS.DELIVERED && normalized !== ORDER_STATUS.CANCELLED;
}

export function nextStatusAllowed(current, next) {
    const from = normalizeOrderStatus(current);
    const to = normalizeOrderStatus(next);
    const flow = [
        ORDER_STATUS.PLACED,
        ORDER_STATUS.PROCESSING,
        ORDER_STATUS.SHIPPED,
        ORDER_STATUS.OUT_FOR_DELIVERY,
        ORDER_STATUS.DELIVERED
    ];

    if (to === ORDER_STATUS.CANCELLED) return canCancelOrder(from);
    const fromIndex = flow.indexOf(from);
    const toIndex = flow.indexOf(to);
    return fromIndex >= 0 && toIndex === fromIndex + 1;
}
