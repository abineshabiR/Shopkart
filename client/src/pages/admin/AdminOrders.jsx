import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import API_BASE_URL from "../../config/api";
import {
    getCustomerEmail,
    getCustomerName,
    getCustomerPhone,
    getOrderAmount,
    getOrderId,
    getOrderProducts,
    getProductImage,
    getProductName,
    normalizeOrderStatus,
    normalizeSearch,
    ORDER_STATUS,
    ORDER_STATUS_FILTERS,
    readOrders,
    statusClass,
    writeOrders,
    nextStatusAllowed,
    syncOrdersWithServer,
    updateOrderOnServer,
    getAdminAuthHeader
} from "../../utils_admin";
import { getSupportSocket } from "../../services/socketClient";

function normalizePaymentMethod(order) {
    const val = String(order?.paymentMethod || order?.paymentMode || order?.payment?.method || "").trim().toLowerCase();
    if (val === "upi" || val.includes("upi")) return "UPI";
    if (val === "card" || val.includes("card")) return "Card";
    if (val === "cod" || val.includes("cash")) return "COD";
    return val ? String(order.paymentMethod) : "Other";
}

function normalizePaymentStatus(order) {
    const direct = order?.paymentStatus || order?.payment?.status || "";
    const val = String(direct).trim().toLowerCase();
    if (val.includes("refund") || order?.refundStatus === "Refunded") return "Refunded";
    if (["paid", "success", "successful", "completed"].includes(val)) return "Paid";
    if (["failed", "failure", "declined"].includes(val)) return "Failed";
    if (["pending", "unpaid", "not paid"].includes(val)) return "Pending";
    if (order?.paymentCompleted) return "Paid";
    return normalizePaymentMethod(order) === "COD" ? "Pending" : "Paid";
}

function AdminOrders() {
    const [orders, setOrders] = useState([]);
    const [filter, setFilter] = useState("All");
    const [paymentStatusFilter, setPaymentStatusFilter] = useState("All");
    const [paymentMethodFilter, setPaymentMethodFilter] = useState("All");
    const [sortBy, setSortBy] = useState("newest");
    const [search, setSearch] = useState("");
    const [error, setError] = useState("");
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: '' }
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(15);

    const loadOrdersFromCache = () => {
        try {
            const savedOrders = readOrders();
            setOrders(Array.isArray(savedOrders) ? savedOrders : []);
        } catch (err) {
            console.error("Admin Orders Load Error:", err);
            setOrders([]);
            setError("Unable to load cached orders. Please refresh.");
        }
    };

    const refreshOrdersFromServer = async () => {
        const res = await syncOrdersWithServer();
        if (res?.ok) {
            setOrders(Array.isArray(res.orders) ? res.orders : []);
            setError("");
        } else {
            loadOrdersFromCache();
            if (res?.error) {
                setError(res.error);
            }
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            loadOrdersFromCache();
            refreshOrdersFromServer();
        }, 0);

        const handleCacheSync = () => loadOrdersFromCache();
        const handleRealtimeOrder = () => refreshOrdersFromServer();
        const adminSocket = getSupportSocket("admin");
        adminSocket.on("orders:created", handleRealtimeOrder);
        adminSocket.on("orders:updated", handleRealtimeOrder);

        window.addEventListener("shopkart-orders-updated", handleCacheSync);
        window.addEventListener("shopkartOrdersUpdated", handleCacheSync);
        window.addEventListener("storage", handleCacheSync);
        window.addEventListener("focus", handleRealtimeOrder);

        return () => {
            clearTimeout(timer);
            adminSocket.off("orders:created", handleRealtimeOrder);
            adminSocket.off("orders:updated", handleRealtimeOrder);
            window.removeEventListener("shopkart-orders-updated", handleCacheSync);
            window.removeEventListener("shopkartOrdersUpdated", handleCacheSync);
            window.removeEventListener("storage", handleCacheSync);
            window.removeEventListener("focus", handleRealtimeOrder);
        };
    }, []);

    // Summary Statistics
    const stats = useMemo(() => {
        let revenue = 0;
        let pendingFulfillment = 0;
        let inTransit = 0;
        let delivered = 0;
        let cancelled = 0;

        orders.forEach((o) => {
            const st = normalizeOrderStatus(o.orderStatus || o.status);
            const amt = getOrderAmount(o);
            if (st !== ORDER_STATUS.CANCELLED) {
                revenue += amt;
            }
            if (st === ORDER_STATUS.PLACED || st === ORDER_STATUS.PROCESSING) {
                pendingFulfillment++;
            } else if (st === ORDER_STATUS.SHIPPED || st === ORDER_STATUS.OUT_FOR_DELIVERY) {
                inTransit++;
            } else if (st === ORDER_STATUS.DELIVERED) {
                delivered++;
            } else if (st === ORDER_STATUS.CANCELLED) {
                cancelled++;
            }
        });

        return {
            total: orders.length,
            revenue,
            pendingFulfillment,
            inTransit,
            delivered,
            cancelled
        };
    }, [orders]);

    // Filtering & Sorting
    const filteredOrders = useMemo(() => {
        const query = normalizeSearch(search);

        const filtered = orders.filter((order) => {
            const customer = order?.customer || order?.user || {};
            const products = getOrderProducts(order);

            const searchable = [
                getOrderId(order),
                getCustomerName(order),
                getCustomerEmail(order),
                getCustomerPhone(order),
                customer?.phone || order?.customerPhone || order?.phone || "",
                order?.trackingId || "",
                ...products.map((p) => getProductName(p))
            ].map(normalizeSearch);

            const matchesSearch = !query || searchable.some((val) => val.includes(query));

            const status = normalizeOrderStatus(order?.orderStatus || order?.status);
            const matchesStatus = filter === "All" || status === filter;

            const pStatus = normalizePaymentStatus(order);
            const matchesPaymentStatus = paymentStatusFilter === "All" || pStatus === paymentStatusFilter;

            const pMethod = normalizePaymentMethod(order);
            const matchesPaymentMethod = paymentMethodFilter === "All" || pMethod === paymentMethodFilter;

            return matchesSearch && matchesStatus && matchesPaymentStatus && matchesPaymentMethod;
        });

        return filtered.sort((a, b) => {
            const dateA = new Date(a?.createdAt || a?.orderDate || a?.date || 0).getTime();
            const dateB = new Date(b?.createdAt || b?.orderDate || b?.date || 0).getTime();
            const amtA = getOrderAmount(a);
            const amtB = getOrderAmount(b);

            switch (sortBy) {
                case "oldest":
                    return dateA - dateB;
                case "amount-desc":
                    return amtB - amtA;
                case "amount-asc":
                    return amtA - amtB;
                case "newest":
                default:
                    return dateB - dateA;
            }
        });
    }, [orders, filter, paymentStatusFilter, paymentMethodFilter, search, sortBy]);

    // Reset pagination to 1 on filter changes without cascading renders
    useEffect(() => {
        const timer = setTimeout(() => {
            setCurrentPage(1);
        }, 0);
        return () => clearTimeout(timer);
    }, [filter, paymentStatusFilter, paymentMethodFilter, search, sortBy]);

    // Pagination Slicing
    const totalItems = filteredOrders.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const startIndex = (safeCurrentPage - 1) * pageSize;
    const paginatedOrders = useMemo(() => {
        return filteredOrders.slice(startIndex, startIndex + pageSize);
    }, [filteredOrders, startIndex, pageSize]);

    const clearFilters = () => {
        setSearch("");
        setFilter("All");
        setPaymentStatusFilter("All");
        setPaymentMethodFilter("All");
        setSortBy("newest");
    };

    // Update Status with strict business flow and confirmation
    const updateStatus = async (order, nextStatus) => {
        if (isUpdatingStatus) return;

        const current = normalizeOrderStatus(order?.orderStatus || order?.status);
        const normalized = normalizeOrderStatus(nextStatus);

        if (current === normalized) return;

        if (!nextStatusAllowed(current, normalized)) {
            setFeedback({
                type: "error",
                message: `Invalid order status transition: "${current}" → "${normalized}". Workflow must proceed sequentially or be cancelled.`
            });
            return;
        }

        const orderId = getOrderId(order);
        const confirmed = window.confirm(
            `Confirm changing Order #${orderId} status from "${current}" to "${normalized}"?`
        );
        if (!confirmed) return;

        setIsUpdatingStatus(true);
        setFeedback(null);

        const now = new Date().toISOString();
        const history = Array.isArray(order?.trackingHistory) ? [...order.trackingHistory] : [];
        const last = history[history.length - 1];

        if (!last || normalizeOrderStatus(last?.status) !== normalized) {
            history.push({
                status: normalized,
                location: order?.currentLocation || order?.trackingLocation || order?.customer?.city || "Hub",
                date: now,
                completed: true
            });
        }

        const updates = {
            orderStatus: normalized,
            status: normalized,
            trackingHistory: history,
            statusUpdatedAt: now,
            ...(normalized === ORDER_STATUS.CANCELLED ? { cancellationDate: now } : {})
        };

        try {
            // 1. Update in MongoDB via backend API
            await updateOrderOnServer(orderId, updates);

            // 2. Update local state and localStorage
            const updatedOrders = orders.map((item) => {
                if (getOrderId(item) === orderId) {
                    return { ...item, ...updates };
                }
                return item;
            });

            writeOrders(updatedOrders);
            setOrders(updatedOrders);

            setFeedback({
                type: "success",
                message: `Order #${orderId} status updated to "${normalized}".`
            });

            // 3. Dispatch WhatsApp shipment update notification (fire-and-forget)
            const updatedOrder = updatedOrders.find((i) => getOrderId(i) === orderId);
            if (updatedOrder) {
                fetch(`${API_BASE_URL}/api/orders/shipment-update-whatsapp`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        ...getAdminAuthHeader()
                    },
                    body: JSON.stringify({
                        order: updatedOrder,
                        newStatus: normalized
                    })
                }).catch(() => {});
            }
        } catch (err) {
            console.error("Failed to update order status:", err);
            setFeedback({
                type: "error",
                message: `Failed to update status on server: ${err.message}`
            });
        } finally {
            setIsUpdatingStatus(false);
        }
    };

    return (
        <div className="admin-page">
            {/* Header */}
            <div className="admin-page-header">
                <div>
                    <h1>Order Management</h1>
                    <p>Track, fulfill and update live customer orders across all payment channels.</p>
                </div>
                <div style={{ display: "flex", gap: "10px" }}>
                    <button
                        type="button"
                        className="admin-secondary-button"
                        onClick={refreshOrdersFromServer}
                        style={{ fontSize: "12.5px" }}
                    >
                        ↻ Refresh Orders
                    </button>
                </div>
            </div>

            {/* Feedback Alert Banners */}
            {feedback && (
                <div className={`admin-alert-banner ${feedback.type}`}>
                    <span>{feedback.type === "success" ? "✓ " : "⚠ "} {feedback.message}</span>
                    <button type="button" onClick={() => setFeedback(null)} style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: "16px", fontWeight: "bold" }}>×</button>
                </div>
            )}
            {error && (
                <div className="admin-alert-banner error">
                    <span>⚠ {error}</span>
                    <button type="button" onClick={() => setError("")} style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: "16px", fontWeight: "bold" }}>×</button>
                </div>
            )}

            {/* KPI Summary Cards */}
            <div className="admin-stats-grid">
                <div className="admin-stat-card">
                    <div>
                        <p>Total Orders</p>
                        <h2>{stats.total}</h2>
                        <small style={{ color: "#64748b" }}>Lifetime order records</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Total Revenue (Active)</p>
                        <h2 style={{ color: "#059669" }}>₹{stats.revenue.toLocaleString("en-IN")}</h2>
                        <small style={{ color: "#059669" }}>Excludes cancelled orders</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Pending Fulfillment</p>
                        <h2 style={{ color: "#d97706" }}>{stats.pendingFulfillment}</h2>
                        <small style={{ color: "#d97706" }}>Placed & Processing</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>In Transit / Out for Delivery</p>
                        <h2 style={{ color: "#2563eb" }}>{stats.inTransit}</h2>
                        <small style={{ color: "#2563eb" }}>Active courier dispatches</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Completed Deliveries</p>
                        <h2 style={{ color: "#10b981" }}>{stats.delivered}</h2>
                        <small style={{ color: "#10b981" }}>Fulfilled orders</small>
                    </div>
                </div>
            </div>

            {/* Filters & Search Panel */}
            <div className="admin-panel">
                <div className="admin-product-filter-panel" style={{ marginBottom: "16px" }}>
                    <div className="admin-product-filter-heading">
                        <div>
                            <h3>Search & Filter Orders</h3>
                            <p>Locate orders by ID, buyer details, delivery status, or payment mode.</p>
                        </div>
                        <button type="button" className="admin-clear-filter-button" onClick={clearFilters}>
                            Reset Filters
                        </button>
                    </div>

                    <div className="admin-product-search-wrapper" style={{ marginBottom: "12px" }}>
                        <span className="admin-product-search-icon">🔎</span>
                        <input
                            type="text"
                            className="admin-product-search-input"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by Order ID (#123), Customer Name, Email, Phone, or Product..."
                        />
                    </div>

                    {/* Order Status Tabs */}
                    <div style={{ marginBottom: "14px" }}>
                        <label style={{ display: "block", fontSize: "12px", fontWeight: 700, color: "#64748b", marginBottom: "6px" }}>
                            ORDER STATUS:
                        </label>
                        <div className="admin-filter-bar" style={{ margin: 0, padding: "4px" }}>
                            {ORDER_STATUS_FILTERS.map((status) => (
                                <button
                                    type="button"
                                    key={status}
                                    className={filter === status ? "admin-filter-button active" : "admin-filter-button"}
                                    onClick={() => setFilter(status)}
                                    style={{ padding: "6px 12px", fontSize: "12px" }}
                                >
                                    {status}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Secondary Filters Grid */}
                    <div className="admin-product-filter-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
                        <div className="admin-filter-group">
                            <label>Payment Status</label>
                            <select
                                value={paymentStatusFilter}
                                onChange={(e) => setPaymentStatusFilter(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="All">All Payment Statuses</option>
                                <option value="Paid">Paid</option>
                                <option value="Pending">Pending (Unpaid / COD)</option>
                                <option value="Refunded">Refunded</option>
                                <option value="Failed">Failed</option>
                            </select>
                        </div>

                        <div className="admin-filter-group">
                            <label>Payment Method</label>
                            <select
                                value={paymentMethodFilter}
                                onChange={(e) => setPaymentMethodFilter(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="All">All Payment Methods</option>
                                <option value="UPI">UPI</option>
                                <option value="Card">Card</option>
                                <option value="COD">Cash on Delivery (COD)</option>
                            </select>
                        </div>

                        <div className="admin-filter-group">
                            <label>Sort Orders</label>
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="newest">Order Date: Newest First</option>
                                <option value="oldest">Order Date: Oldest First</option>
                                <option value="amount-desc">Amount: High to Low</option>
                                <option value="amount-asc">Amount: Low to High</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Orders Table */}
                <div className="admin-catalog-toolbar">
                    <div className="admin-catalog-meta">
                        Showing <strong>{totalItems > 0 ? startIndex + 1 : 0}–{Math.min(startIndex + pageSize, totalItems)}</strong> of <strong>{totalItems}</strong> matching orders
                    </div>
                </div>

                {filteredOrders.length === 0 ? (
                    <div className="admin-empty-state">
                        <div className="admin-empty-icon">🛒</div>
                        <h3>No orders found</h3>
                        <p>{orders.length ? "No records matched your search or status criteria." : "Customer orders will appear here once placed."}</p>
                        <button type="button" className="admin-secondary-button" onClick={clearFilters} style={{ marginTop: "12px" }}>
                            Clear Filters
                        </button>
                    </div>
                ) : (
                    <div className="admin-table-wrapper">
                        <table className="admin-product-table">
                            <thead>
                                <tr>
                                    <th>Order ID</th>
                                    <th>Items</th>
                                    <th>Customer</th>
                                    <th>Date Placed</th>
                                    <th>Payment</th>
                                    <th>Total Amount</th>
                                    <th>Order Status</th>
                                    <th>Progress Status</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedOrders.map((order, index) => {
                                    const orderId = getOrderId(order) || String(index + 1);
                                    const products = getOrderProducts(order);
                                    const firstProduct = products[0];
                                    const status = normalizeOrderStatus(order?.orderStatus || order?.status);
                                    const pStatus = normalizePaymentStatus(order);
                                    const pMethod = normalizePaymentMethod(order);
                                    const dateVal = order?.createdAt || order?.orderDate || order?.date;

                                    return (
                                        <tr key={orderId}>
                                            {/* Order ID */}
                                            <td>
                                                <Link
                                                    to={`/admin/orders/${encodeURIComponent(orderId)}`}
                                                    className="admin-order-id"
                                                    style={{ textDecoration: "none", fontWeight: 700 }}
                                                >
                                                    #{orderId}
                                                </Link>
                                            </td>

                                            {/* Product Summary */}
                                            <td>
                                                <div className="admin-prod-cell-main">
                                                    <div className="admin-prod-thumb-wrap">
                                                        {getProductImage(firstProduct) ? (
                                                            <img
                                                                src={getProductImage(firstProduct)}
                                                                alt={getProductName(firstProduct)}
                                                                className="admin-prod-thumb"
                                                            />
                                                        ) : (
                                                            <div className="admin-prod-no-thumb">📦</div>
                                                        )}
                                                    </div>
                                                    <div className="admin-prod-meta">
                                                        <span className="admin-prod-title">
                                                            {getProductName(firstProduct)}
                                                        </span>
                                                        {products.length > 1 && (
                                                            <span className="admin-prod-subtitle" style={{ color: "#2563eb", fontWeight: 600 }}>
                                                                +{products.length - 1} more item(s)
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Customer */}
                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>
                                                        {getCustomerName(order)}
                                                    </strong>
                                                    <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                                                        {getCustomerEmail(order) || getCustomerPhone(order) || "—"}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Date */}
                                            <td>
                                                <span style={{ whiteSpace: "nowrap", fontSize: "12px", color: "#475569" }}>
                                                    {dateVal
                                                        ? new Date(dateVal).toLocaleDateString("en-IN", {
                                                            day: "2-digit",
                                                            month: "short",
                                                            year: "numeric"
                                                        })
                                                        : "—"}
                                                </span>
                                            </td>

                                            {/* Payment */}
                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                                                    <span style={{
                                                        display: "inline-block",
                                                        padding: "2px 7px",
                                                        borderRadius: "4px",
                                                        fontSize: "11px",
                                                        fontWeight: 700,
                                                        background: pMethod === "UPI" ? "#eff6ff" : pMethod === "Card" ? "#f5f3ff" : "#fff7ed",
                                                        color: pMethod === "UPI" ? "#2563eb" : pMethod === "Card" ? "#7c3aed" : "#c2410c",
                                                        width: "fit-content"
                                                    }}>
                                                        {pMethod}
                                                    </span>
                                                    <span style={{
                                                        fontSize: "11px",
                                                        fontWeight: 600,
                                                        color: pStatus === "Paid" ? "#15803d" : pStatus === "Pending" ? "#b45309" : "#b91c1c"
                                                    }}>
                                                        ● {pStatus}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Amount */}
                                            <td>
                                                <strong style={{ fontSize: "14px", color: "#0f172a", whiteSpace: "nowrap" }}>
                                                    ₹{getOrderAmount(order).toLocaleString("en-IN")}
                                                </strong>
                                            </td>

                                            {/* Status Badge */}
                                            <td>
                                                <span className={`admin-status-badge ${statusClass(status)}`}>
                                                    {status}
                                                </span>
                                            </td>

                                            {/* Update Dropdown */}
                                            <td>
                                                <select
                                                    className="admin-filter-select"
                                                    value={status}
                                                    onChange={(e) => updateStatus(order, e.target.value)}
                                                    disabled={status === ORDER_STATUS.DELIVERED || status === ORDER_STATUS.CANCELLED || isUpdatingStatus}
                                                    style={{ height: "32px", padding: "0 6px", fontSize: "12px", minWidth: "135px" }}
                                                >
                                                    {ORDER_STATUS_FILTERS.slice(1).map((opt) => (
                                                        <option key={opt} value={opt}>
                                                            {opt}
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>

                                            {/* Action View */}
                                            <td>
                                                <Link
                                                    to={`/admin/orders/${encodeURIComponent(orderId)}`}
                                                    className="admin-edit-button"
                                                    style={{ textDecoration: "none", display: "inline-block", whiteSpace: "nowrap" }}
                                                >
                                                    View Details
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Pagination Controls */}
                {totalItems > 0 && (
                    <div className="admin-pagination-bar">
                        <div className="admin-pagination-info">
                            Showing page <strong>{safeCurrentPage}</strong> of <strong>{totalPages}</strong> ({totalItems} orders total)
                        </div>

                        <div className="admin-pagination-controls">
                            <label style={{ fontSize: "12px", color: "#64748b" }}>Rows per page:</label>
                            <select
                                value={pageSize}
                                onChange={(e) => {
                                    setPageSize(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="admin-page-size-select"
                            >
                                <option value={15}>15</option>
                                <option value={25}>25</option>
                                <option value={50}>50</option>
                            </select>

                            <button
                                type="button"
                                className="admin-page-btn"
                                onClick={() => setCurrentPage(1)}
                                disabled={safeCurrentPage <= 1}
                                title="First Page"
                            >
                                «
                            </button>
                            <button
                                type="button"
                                className="admin-page-btn"
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={safeCurrentPage <= 1}
                                title="Previous Page"
                            >
                                ‹
                            </button>

                            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let pageNum;
                                if (totalPages <= 5) {
                                    pageNum = i + 1;
                                } else if (safeCurrentPage <= 3) {
                                    pageNum = i + 1;
                                } else if (safeCurrentPage >= totalPages - 2) {
                                    pageNum = totalPages - 4 + i;
                                } else {
                                    pageNum = safeCurrentPage - 2 + i;
                                }
                                return (
                                    <button
                                        key={pageNum}
                                        type="button"
                                        className={`admin-page-btn ${safeCurrentPage === pageNum ? "active" : ""}`}
                                        onClick={() => setCurrentPage(pageNum)}
                                    >
                                        {pageNum}
                                    </button>
                                );
                            })}

                            <button
                                type="button"
                                className="admin-page-btn"
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                disabled={safeCurrentPage >= totalPages}
                                title="Next Page"
                            >
                                ›
                            </button>
                            <button
                                type="button"
                                className="admin-page-btn"
                                onClick={() => setCurrentPage(totalPages)}
                                disabled={safeCurrentPage >= totalPages}
                                title="Last Page"
                            >
                                »
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default AdminOrders;