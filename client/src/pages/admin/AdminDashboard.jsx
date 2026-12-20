import { useEffect, useState, useMemo, useCallback } from "react";
import { Link } from "react-router-dom";
import {
    DollarSign,
    ShoppingCart,
    Package,
    Users,
    Boxes,
    Headphones,
    AlertTriangle,
    CheckCircle2,
    Clock,
    ArrowRight,
    RefreshCw,
    Eye,
    TrendingUp,
    CreditCard,
    ExternalLink,
    BarChart3,
    Calendar,
    Layers
} from "lucide-react";
import API_BASE_URL from "../../config/api";
import {
    getAdminAuthHeader,
    getOrderId,
    getOrderAmount,
    normalizeOrderStatus,
    ORDER_STATUS
} from "../../utils_admin";
import { getSupportSocket } from "../../services/socketClient";

// Safe initial cache retrieval to prevent UI flicker
const getInitialCache = (key) => {
    try {
        const val = localStorage.getItem(key);
        if (val) {
            const parsed = JSON.parse(val);
            if (Array.isArray(parsed)) return parsed;
        }
    } catch {
        // ignore JSON parse error
    }
    return [];
};

function AdminDashboard() {
    const [orders, setOrders] = useState(() => getInitialCache("shopkartAdminOrders"));
    const [products, setProducts] = useState(() => getInitialCache("shopkartProducts"));
    const [customers, setCustomers] = useState(() => getInitialCache("shopkartCustomers"));
    const [tickets, setTickets] = useState(() => getInitialCache("shopkartSupportRequests"));
    const [loading, setLoading] = useState(() => {
        // If we already have cached data, don't show full-page skeleton
        const hasCache = getInitialCache("shopkartAdminOrders").length > 0 || getInitialCache("shopkartProducts").length > 0;
        return !hasCache;
    });
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [lastRefreshed, setLastRefreshed] = useState(() => {
        return new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
    });
    const [activeChartPoint, setActiveChartPoint] = useState(null);

    const fetchAllData = useCallback(async (isManual = false) => {
        if (isManual) setRefreshing(true);
        setError("");

        try {
            const authHeaders = getAdminAuthHeader();

            // 1. Fetch Orders from backend
            let fetchedOrders = [];
            try {
                const ordersRes = await fetch(`${API_BASE_URL}/api/orders`, {
                    headers: authHeaders,
                });
                if (ordersRes.ok) {
                    const data = await ordersRes.json();
                    fetchedOrders = Array.isArray(data.orders) ? data.orders : [];
                    localStorage.setItem("shopkartAdminOrders", JSON.stringify(fetchedOrders));
                } else {
                    const errBody = await ordersRes.json().catch(() => ({}));
                    setError(
                        ordersRes.status === 401 || ordersRes.status === 403
                            ? "Admin session expired or missing. Please sign in again to load live orders."
                            : (errBody.message || `Unable to load orders (HTTP ${ordersRes.status}).`)
                    );
                    fetchedOrders = getInitialCache("shopkartAdminOrders");
                }
            } catch {
                setError("Unable to reach server for live orders. Showing cached records if available.");
                fetchedOrders = getInitialCache("shopkartAdminOrders");
            }
            setOrders(fetchedOrders);

            // 2. Fetch Products from backend
            let fetchedProducts = [];
            try {
                const productsRes = await fetch(`${API_BASE_URL}/api/products`);
                if (productsRes.ok) {
                    const data = await productsRes.json();
                    fetchedProducts = Array.isArray(data.products) ? data.products : [];
                    localStorage.setItem("shopkartProducts", JSON.stringify(fetchedProducts));
                    localStorage.setItem("shopkartAdminProducts", JSON.stringify(fetchedProducts));
                } else {
                    fetchedProducts = getInitialCache("shopkartProducts");
                }
            } catch {
                fetchedProducts = getInitialCache("shopkartProducts");
            }
            setProducts(fetchedProducts);

            // 3. Fetch Customers from backend
            let fetchedCustomers = [];
            try {
                const customersRes = await fetch(`${API_BASE_URL}/api/auth/customers`, {
                    headers: authHeaders,
                });
                if (customersRes.ok) {
                    const data = await customersRes.json();
                    fetchedCustomers = Array.isArray(data.customers)
                        ? data.customers
                        : Array.isArray(data.users)
                        ? data.users
                        : [];
                    localStorage.setItem("shopkartCustomers", JSON.stringify(fetchedCustomers));
                } else {
                    fetchedCustomers = getInitialCache("shopkartCustomers");
                }
            } catch {
                fetchedCustomers = getInitialCache("shopkartCustomers");
            }
            setCustomers(fetchedCustomers);

            // 4. Fetch Support Tickets from backend
            let fetchedTickets = [];
            try {
                const ticketsRes = await fetch(`${API_BASE_URL}/api/support/tickets`, {
                    headers: authHeaders,
                });
                if (ticketsRes.ok) {
                    const data = await ticketsRes.json();
                    fetchedTickets = Array.isArray(data.tickets) ? data.tickets : [];
                    localStorage.setItem("shopkartSupportRequests", JSON.stringify(fetchedTickets));
                } else {
                    fetchedTickets = getInitialCache("shopkartSupportRequests");
                }
            } catch {
                fetchedTickets = getInitialCache("shopkartSupportRequests");
            }
            setTickets(fetchedTickets);

            setLastRefreshed(new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }));
        } catch (err) {
            console.error("Dashboard data load error:", err);
            setError("Unable to retrieve some operational data. Displaying cached records.");
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchAllData();
        }, 0);

        const handleUpdate = () => fetchAllData();
        window.addEventListener("shopkart-orders-updated", handleUpdate);
        window.addEventListener("shopkart-products-updated", handleUpdate);
        window.addEventListener("shopkart-customers-updated", handleUpdate);
        window.addEventListener("shopkart-support-requests-updated", handleUpdate);

        const adminSocket = getSupportSocket("admin");
        adminSocket.on("orders:created", handleUpdate);
        adminSocket.on("orders:updated", handleUpdate);

        return () => {
            clearTimeout(timer);
            window.removeEventListener("shopkart-orders-updated", handleUpdate);
            window.removeEventListener("shopkart-products-updated", handleUpdate);
            window.removeEventListener("shopkart-customers-updated", handleUpdate);
            window.removeEventListener("shopkart-support-requests-updated", handleUpdate);
            adminSocket.off("orders:created", handleUpdate);
            adminSocket.off("orders:updated", handleUpdate);
        };
    }, [fetchAllData]);

    // Metric Calculations using genuine records
    const metrics = useMemo(() => {
        const validOrders = orders.filter((order) => {
            const status = normalizeOrderStatus(order.orderStatus || order.status);
            return status !== ORDER_STATUS.CANCELLED;
        });
        const totalRevenue = validOrders.reduce((sum, order) => sum + getOrderAmount(order), 0);
        const validOrdersCount = validOrders.length;

        const pendingOrders = orders.filter((order) => {
            const status = normalizeOrderStatus(order.orderStatus || order.status);
            return status === ORDER_STATUS.PLACED || status === ORDER_STATUS.PROCESSING;
        }).length;

        const deliveredOrders = orders.filter((order) => {
            const status = normalizeOrderStatus(order.orderStatus || order.status);
            return status === ORDER_STATUS.DELIVERED;
        }).length;

        const getNumericStock = (p) => {
            if (typeof p?.stock === "object" && p.stock !== null) {
                return Number(p.stock.quantity ?? p.stock.count ?? p.stock.stock ?? 0) || 0;
            }
            return Number(p?.stock ?? 0) || 0;
        };

        const lowStockProducts = products.filter((product) => {
            const stock = getNumericStock(product);
            return stock <= 5;
        });

        const outOfStockProducts = products.filter((product) => {
            const stock = getNumericStock(product);
            return stock <= 0;
        });

        const pendingSupport = tickets.filter((t) => {
            return t.status === "Open" || t.status === "Waiting for Admin" || (Number(t.unreadCountAdmin) || 0) > 0;
        }).length;

        const avgOrderValue = validOrdersCount > 0 ? Math.round(totalRevenue / validOrdersCount) : 0;

        return {
            totalRevenue,
            totalOrders: orders.length,
            validOrdersCount,
            pendingOrders,
            deliveredOrders,
            totalProducts: products.length,
            lowStockCount: lowStockProducts.length,
            outOfStockCount: outOfStockProducts.length,
            lowStockProducts,
            customerCount: customers.length,
            pendingSupport,
            avgOrderValue,
        };
    }, [orders, products, customers, tickets]);

    // Order status breakdown analytics
    const statusAnalytics = useMemo(() => {
        const counts = {
            [ORDER_STATUS.PLACED]: 0,
            [ORDER_STATUS.PROCESSING]: 0,
            [ORDER_STATUS.SHIPPED]: 0,
            [ORDER_STATUS.OUT_FOR_DELIVERY]: 0,
            [ORDER_STATUS.DELIVERED]: 0,
            [ORDER_STATUS.CANCELLED]: 0,
        };

        orders.forEach((o) => {
            const s = normalizeOrderStatus(o.orderStatus || o.status);
            if (counts[s] !== undefined) {
                counts[s] += 1;
            } else {
                counts[ORDER_STATUS.PLACED] += 1;
            }
        });

        const total = orders.length || 1;

        return [
            { key: "placed", name: "Placed", count: counts[ORDER_STATUS.PLACED], color: "#2563eb", pct: Math.round((counts[ORDER_STATUS.PLACED] / total) * 100) },
            { key: "processing", name: "Processing", count: counts[ORDER_STATUS.PROCESSING], color: "#d97706", pct: Math.round((counts[ORDER_STATUS.PROCESSING] / total) * 100) },
            { key: "shipped", name: "Shipped", count: counts[ORDER_STATUS.SHIPPED], color: "#7c3aed", pct: Math.round((counts[ORDER_STATUS.SHIPPED] / total) * 100) },
            { key: "out-for-delivery", name: "Out for Delivery", count: counts[ORDER_STATUS.OUT_FOR_DELIVERY], color: "#c026d3", pct: Math.round((counts[ORDER_STATUS.OUT_FOR_DELIVERY] / total) * 100) },
            { key: "delivered", name: "Delivered", count: counts[ORDER_STATUS.DELIVERED], color: "#16a34a", pct: Math.round((counts[ORDER_STATUS.DELIVERED] / total) * 100) },
            { key: "cancelled", name: "Cancelled", count: counts[ORDER_STATUS.CANCELLED], color: "#dc2626", pct: Math.round((counts[ORDER_STATUS.CANCELLED] / total) * 100) },
        ];
    }, [orders]);

    // Throughput by date for timeline chart
    const throughputChartData = useMemo(() => {
        const dateMap = {};

        // Sort orders chronologically
        const sorted = [...orders].sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));

        sorted.forEach((order) => {
            const rawDate = order.createdAt ? new Date(order.createdAt) : null;
            if (!rawDate || isNaN(rawDate.getTime())) return;

            const dateKey = rawDate.toLocaleDateString("en-US", { month: "short", day: "numeric" });
            if (!dateMap[dateKey]) {
                dateMap[dateKey] = {
                    date: dateKey,
                    rawDate,
                    count: 0,
                    revenue: 0,
                };
            }
            dateMap[dateKey].count += 1;
            const status = normalizeOrderStatus(order.orderStatus || order.status);
            if (status !== ORDER_STATUS.CANCELLED) {
                dateMap[dateKey].revenue += getOrderAmount(order);
            }
        });

        const points = Object.values(dateMap);
        if (points.length === 0) {
            return [];
        }

        // Return up to 7 most recent date groups
        return points.slice(-7);
    }, [orders]);

    // Maximum count for scaling SVG chart bars
    const maxChartCount = useMemo(() => {
        if (!throughputChartData.length) return 1;
        return Math.max(...throughputChartData.map((p) => p.count), 1);
    }, [throughputChartData]);

    // Recent orders slice (up to 6)
    const recentOrders = useMemo(() => {
        return [...orders]
            .sort((a, b) => new Date(b.createdAt || b.date || 0) - new Date(a.createdAt || a.date || 0))
            .slice(0, 6);
    }, [orders]);

    // Loading State Skeleton
    if (loading) {
        return (
            <div className="admin-page">
                <div className="admin-dashboard-header">
                    <div className="admin-dashboard-title-group">
                        <h1 className="admin-dashboard-title">Store Operations Dashboard</h1>
                        <p className="admin-dashboard-subtitle">Loading real-time operational data from MongoDB...</p>
                    </div>
                </div>
                <div className="admin-stats-grid">
                    {[1, 2, 3, 4, 5, 6].map((i) => (
                        <div key={i} className="admin-stat-card" style={{ minHeight: "115px", opacity: 0.6 }}>
                            <div style={{ height: "14px", width: "50%", background: "#e2e8f0", borderRadius: "4px", marginBottom: "12px" }}></div>
                            <div style={{ height: "26px", width: "40%", background: "#cbd5e1", borderRadius: "6px", marginBottom: "8px" }}></div>
                            <div style={{ height: "12px", width: "70%", background: "#f1f5f9", borderRadius: "4px" }}></div>
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div className="admin-page">
            {/* Header Section */}
            <div className="admin-dashboard-header">
                <div className="admin-dashboard-title-group">
                    <h1 className="admin-dashboard-title">Store Operations Dashboard</h1>
                    <p className="admin-dashboard-subtitle">
                        Real-time overview of sales throughput, customer orders, and catalog inventory health.
                    </p>
                    <div className="admin-dashboard-meta">
                        <span className="admin-live-badge">
                            <span className="admin-live-pulse" />
                            Live MongoDB Sync
                        </span>
                        <span>
                            Last refreshed: <strong>{lastRefreshed}</strong>
                        </span>
                    </div>
                </div>

                <div className="admin-dashboard-actions">
                    <button
                        type="button"
                        className="admin-dashboard-btn secondary"
                        onClick={() => fetchAllData(true)}
                        disabled={refreshing}
                        title="Reload latest orders, catalog, and customers from server"
                        aria-label="Refresh Dashboard Data"
                    >
                        <RefreshCw size={15} className={refreshing ? "spin" : ""} />
                        <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
                    </button>

                    <Link to="/admin/products" className="admin-dashboard-btn primary">
                        <Package size={15} />
                        <span>+ Add Product</span>
                    </Link>

                    <a
                        href="/home"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="admin-dashboard-btn secondary"
                        title="Open customer storefront in new tab"
                    >
                        <span>Storefront</span>
                        <ExternalLink size={14} />
                    </a>
                </div>
            </div>

            {/* Error Notification Banner with Retry */}
            {error && (
                <div
                    style={{
                        padding: "12px 16px",
                        marginBottom: "20px",
                        borderRadius: "10px",
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#991b1b",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        fontSize: "13.5px"
                    }}
                >
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <AlertTriangle size={18} color="#dc2626" />
                        <span>{error}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => fetchAllData(true)}
                        style={{
                            background: "#ffffff",
                            border: "1px solid #f87171",
                            padding: "4px 10px",
                            borderRadius: "6px",
                            fontSize: "12px",
                            fontWeight: 700,
                            color: "#b91c1c",
                            cursor: "pointer"
                        }}
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* Summary KPI Cards Grid (6 Cards) */}
            <div className="admin-stats-grid">
                {/* 1. Total Revenue */}
                <div className="admin-stat-card">
                    <div className="admin-stat-top">
                        <span className="admin-stat-label">Total Revenue</span>
                        <div className="admin-stat-icon revenue">
                            <DollarSign size={18} />
                        </div>
                    </div>
                    <h2 className="admin-stat-value">
                        ₹{metrics.totalRevenue.toLocaleString("en-IN")}
                    </h2>
                    <div className="admin-stat-footer success">
                        <TrendingUp size={13} />
                        <span>{metrics.validOrdersCount} active/fulfilled orders</span>
                    </div>
                </div>

                {/* 2. Total Orders */}
                <div className="admin-stat-card">
                    <div className="admin-stat-top">
                        <span className="admin-stat-label">Total Orders</span>
                        <div className="admin-stat-icon orders">
                            <ShoppingCart size={18} />
                        </div>
                    </div>
                    <h2 className="admin-stat-value">
                        {metrics.totalOrders}
                    </h2>
                    <div className={`admin-stat-footer ${metrics.pendingOrders > 0 ? "warning" : ""}`}>
                        <Clock size={13} />
                        <span>{metrics.pendingOrders} awaiting fulfillment</span>
                    </div>
                </div>

                {/* 3. Catalog Products */}
                <div className="admin-stat-card">
                    <div className="admin-stat-top">
                        <span className="admin-stat-label">Catalog SKUs</span>
                        <div className="admin-stat-icon products">
                            <Package size={18} />
                        </div>
                    </div>
                    <h2 className="admin-stat-value">
                        {metrics.totalProducts}
                    </h2>
                    <div className="admin-stat-footer">
                        <Layers size={13} />
                        <span>Active store products</span>
                    </div>
                </div>

                {/* 4. Registered Customers */}
                <div className="admin-stat-card">
                    <div className="admin-stat-top">
                        <span className="admin-stat-label">Customers</span>
                        <div className="admin-stat-icon customers">
                            <Users size={18} />
                        </div>
                    </div>
                    <h2 className="admin-stat-value">
                        {metrics.customerCount}
                    </h2>
                    <div className="admin-stat-footer">
                        <span>Verified buyer accounts</span>
                    </div>
                </div>

                {/* 5. Average Order Value */}
                <div className="admin-stat-card">
                    <div className="admin-stat-top">
                        <span className="admin-stat-label">Avg Order Value</span>
                        <div className="admin-stat-icon pending">
                            <CreditCard size={18} />
                        </div>
                    </div>
                    <h2 className="admin-stat-value">
                        ₹{metrics.avgOrderValue.toLocaleString("en-IN")}
                    </h2>
                    <div className="admin-stat-footer">
                        <span>Average per successful order</span>
                    </div>
                </div>

                {/* 6. Stock Health Alert */}
                <div className="admin-stat-card">
                    <div className="admin-stat-top">
                        <span className="admin-stat-label">Low Stock (≤ 5)</span>
                        <div className={`admin-stat-icon ${metrics.lowStockCount > 0 ? "stock" : "stock-healthy"}`}>
                            <Boxes size={18} />
                        </div>
                    </div>
                    <h2 className="admin-stat-value">
                        {metrics.lowStockCount}
                    </h2>
                    <div className={`admin-stat-footer ${metrics.lowStockCount > 0 ? "danger" : "success"}`}>
                        {metrics.lowStockCount > 0 ? (
                            <>
                                <AlertTriangle size={13} />
                                <span>{metrics.outOfStockCount > 0 ? `${metrics.outOfStockCount} out of stock` : "Requires replenishment"}</span>
                            </>
                        ) : (
                            <>
                                <CheckCircle2 size={13} />
                                <span>Stock levels healthy</span>
                            </>
                        )}
                    </div>
                </div>
            </div>

            {/* Sales & Order Analytics Section */}
            <div className="admin-analytics-grid">
                {/* 1. Throughput & Volume Trend Card */}
                <div className="admin-analytics-card">
                    <div className="admin-analytics-header">
                        <div>
                            <h3 className="admin-analytics-title">Order Throughput & Volume</h3>
                            <p className="admin-analytics-subtitle">Real daily order volume and throughput from database</p>
                        </div>
                        <span className="admin-analytics-badge">
                            {throughputChartData.length} Active Reporting Dates
                        </span>
                    </div>

                    {throughputChartData.length === 0 ? (
                        <div className="admin-empty-state" style={{ minHeight: "180px" }}>
                            <BarChart3 size={32} color="#94a3b8" />
                            <p style={{ fontSize: "13px", marginTop: "8px" }}>No timeline orders recorded yet.</p>
                        </div>
                    ) : (
                        <div className="admin-chart-svg-wrapper">
                            {/* Interactive Tooltip info */}
                            <div
                                style={{
                                    minHeight: "26px",
                                    fontSize: "12px",
                                    color: "#334155",
                                    marginBottom: "8px",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px"
                                }}
                            >
                                {activeChartPoint ? (
                                    <>
                                        <Calendar size={13} color="#2563eb" />
                                        <span>
                                            <strong>{activeChartPoint.date}</strong>: {activeChartPoint.count} order(s) — ₹{activeChartPoint.revenue.toLocaleString("en-IN")} sales
                                        </span>
                                    </>
                                ) : (
                                    <span style={{ color: "#94a3b8" }}>
                                        Hover over bars to inspect daily order throughput
                                    </span>
                                )}
                            </div>

                            {/* Responsive SVG Chart */}
                            <svg
                                viewBox="0 0 500 160"
                                style={{ width: "100%", height: "160px", overflow: "visible" }}
                                preserveAspectRatio="none"
                            >
                                {/* Horizontal grid guidelines */}
                                <line x1="0" y1="20" x2="500" y2="20" stroke="#f1f5f9" strokeDasharray="3 3" />
                                <line x1="0" y1="70" x2="500" y2="70" stroke="#f1f5f9" strokeDasharray="3 3" />
                                <line x1="0" y1="120" x2="500" y2="120" stroke="#f1f5f9" strokeDasharray="3 3" />

                                {throughputChartData.map((point, index) => {
                                    const totalBars = throughputChartData.length;
                                    const slotWidth = 500 / totalBars;
                                    const barWidth = Math.min(38, slotWidth * 0.55);
                                    const x = index * slotWidth + (slotWidth - barWidth) / 2;
                                    const barHeight = Math.max(10, (point.count / maxChartCount) * 105);
                                    const y = 130 - barHeight;
                                    const isHovered = activeChartPoint?.date === point.date;

                                    return (
                                        <g
                                            key={point.date}
                                            onMouseEnter={() => setActiveChartPoint(point)}
                                            onMouseLeave={() => setActiveChartPoint(null)}
                                            style={{ cursor: "pointer" }}
                                        >
                                            {/* Bar Background Hover Area */}
                                            <rect
                                                x={index * slotWidth}
                                                y="0"
                                                width={slotWidth}
                                                height="150"
                                                fill={isHovered ? "rgba(37, 99, 235, 0.04)" : "transparent"}
                                                rx="4"
                                            />
                                            {/* The Metric Bar */}
                                            <rect
                                                x={x}
                                                y={y}
                                                width={barWidth}
                                                height={barHeight}
                                                rx="5"
                                                fill={isHovered ? "#1d4ed8" : "#2563eb"}
                                                style={{ transition: "fill 0.15s ease, height 0.3s ease" }}
                                            />
                                            {/* Bar Value Count */}
                                            <text
                                                x={x + barWidth / 2}
                                                y={y - 5}
                                                textAnchor="middle"
                                                fontSize="10"
                                                fontWeight="700"
                                                fill={isHovered ? "#1d4ed8" : "#64748b"}
                                            >
                                                {point.count}
                                            </text>
                                            {/* Date Label */}
                                            <text
                                                x={x + barWidth / 2}
                                                y="148"
                                                textAnchor="middle"
                                                fontSize="10.5"
                                                fill="#64748b"
                                                fontWeight="600"
                                            >
                                                {point.date}
                                            </text>
                                        </g>
                                    );
                                })}
                            </svg>

                            <div className="admin-chart-legend">
                                <div className="admin-chart-legend-item">
                                    <span className="admin-chart-legend-dot" style={{ background: "#2563eb" }} />
                                    <span>Daily Order Volume</span>
                                </div>
                                <div className="admin-chart-legend-item">
                                    <span style={{ color: "#64748b" }}>Max day: {maxChartCount} orders</span>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* 2. Order Fulfillment Status Breakdown Card */}
                <div className="admin-analytics-card">
                    <div className="admin-analytics-header">
                        <div>
                            <h3 className="admin-analytics-title">Order Status Distribution</h3>
                            <p className="admin-analytics-subtitle">Real fulfillment breakdown across all {orders.length} orders</p>
                        </div>
                    </div>

                    {/* Multi-segment stacked progress bar */}
                    <div className="admin-status-segmented-bar">
                        {statusAnalytics.map((st) => {
                            if (st.pct <= 0) return null;
                            return (
                                <div
                                    key={st.key}
                                    className="admin-status-segment"
                                    style={{
                                        width: `${st.pct}%`,
                                        background: st.color,
                                    }}
                                    title={`${st.name}: ${st.count} orders (${st.pct}%)`}
                                />
                            );
                        })}
                    </div>

                    {/* Status item grid */}
                    <div className="admin-status-list">
                        {statusAnalytics.map((st) => (
                            <div key={st.key} className="admin-status-item">
                                <div className="admin-status-item-left">
                                    <span className="admin-status-dot" style={{ background: st.color }} />
                                    <span className="admin-status-item-name">{st.name}</span>
                                </div>
                                <div className="admin-status-item-right">
                                    <span className="admin-status-count">{st.count}</span>
                                    <span className="admin-status-pct">({st.pct}%)</span>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Two-Column Operations Section (Recent Orders & Low Stock) */}
            <div className="admin-dashboard-two-col">
                {/* Left Column: Recent Orders */}
                <div className="admin-panel" style={{ margin: 0 }}>
                    <div className="admin-panel-header">
                        <div>
                            <h2 className="admin-panel-title">Recent Orders</h2>
                            <p className="admin-panel-subtitle">Latest customer purchases synced from MongoDB</p>
                        </div>
                        <Link to="/admin/orders" className="admin-panel-link">
                            <span>View all ({orders.length})</span>
                            <ArrowRight size={14} />
                        </Link>
                    </div>

                    {recentOrders.length === 0 ? (
                        <div className="admin-empty-state">
                            <ShoppingCart size={34} color="#94a3b8" />
                            <h3 style={{ fontSize: "15px", margin: "10px 0 4px" }}>No orders recorded</h3>
                            <p style={{ fontSize: "12px", color: "#64748b" }}>New customer checkouts will appear here immediately.</p>
                        </div>
                    ) : (
                        <div className="admin-table-wrapper">
                            <table className="admin-dashboard-table">
                                <thead>
                                    <tr>
                                        <th>Order ID</th>
                                        <th>Customer</th>
                                        <th>Date</th>
                                        <th>Amount</th>
                                        <th>Payment</th>
                                        <th>Status</th>
                                        <th style={{ textAlign: "right" }}>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {recentOrders.map((order) => {
                                        const id = getOrderId(order);
                                        const status = normalizeOrderStatus(order.orderStatus || order.status);
                                        const rawPayment = order.paymentStatus || order.paymentDetails?.status || (order.paymentCompleted ? "Paid" : "Pending");
                                        const isPaid = String(rawPayment).toLowerCase().includes("completed") || String(rawPayment).toLowerCase().includes("paid");
                                        const paymentMethod = order.paymentDetails?.method || order.paymentMethod || "UPI";
                                        const amount = getOrderAmount(order);
                                        const customerName = order.customer?.name || order.customerName || order.shippingAddress?.fullName || "Customer";
                                        const orderDate = order.createdAt
                                            ? new Date(order.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
                                            : "Recent";

                                        let statusClass = "placed";
                                        if (status === ORDER_STATUS.DELIVERED) statusClass = "delivered";
                                        else if (status === ORDER_STATUS.PROCESSING) statusClass = "processing";
                                        else if (status === ORDER_STATUS.SHIPPED) statusClass = "shipped";
                                        else if (status === ORDER_STATUS.OUT_FOR_DELIVERY) statusClass = "out-for-delivery";
                                        else if (status === ORDER_STATUS.CANCELLED) statusClass = "cancelled";

                                        return (
                                            <tr key={id}>
                                                <td>
                                                    <Link
                                                        to={`/admin/orders/${encodeURIComponent(id)}`}
                                                        style={{ fontWeight: 700, color: "#2563eb", textDecoration: "none" }}
                                                    >
                                                        #{id.substring(0, 11)}
                                                    </Link>
                                                </td>
                                                <td>
                                                    <span style={{ fontWeight: 600, color: "#1e293b" }}>
                                                        {customerName}
                                                    </span>
                                                </td>
                                                <td style={{ color: "#64748b", fontSize: "12px" }}>
                                                    {orderDate}
                                                </td>
                                                <td>
                                                    <strong style={{ color: "#0f172a" }}>
                                                        ₹{amount.toLocaleString("en-IN")}
                                                    </strong>
                                                </td>
                                                <td>
                                                    <span className={`admin-payment-pill ${isPaid ? "paid" : "pending"}`}>
                                                        {isPaid ? "Paid" : "Pending"} • {paymentMethod.toUpperCase()}
                                                    </span>
                                                </td>
                                                <td>
                                                    <span className={`admin-status-pill ${statusClass}`}>
                                                        {status}
                                                    </span>
                                                </td>
                                                <td style={{ textAlign: "right" }}>
                                                    <Link
                                                        to={`/admin/orders/${encodeURIComponent(id)}`}
                                                        className="admin-dashboard-btn secondary"
                                                        style={{ minHeight: "30px", padding: "4px 8px", fontSize: "11px" }}
                                                        title="Open order details"
                                                        aria-label={`View order ${id}`}
                                                    >
                                                        <Eye size={13} />
                                                        <span>View</span>
                                                    </Link>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {/* Right Column: Inventory Alerts */}
                <div className="admin-panel" style={{ margin: 0 }}>
                    <div className="admin-panel-header">
                        <div>
                            <h2 className="admin-panel-title">Inventory Health Alerts</h2>
                            <p className="admin-panel-subtitle">Items at or below restock threshold (≤ 5 units)</p>
                        </div>
                        <Link to="/admin/inventory" className="admin-panel-link">
                            <span>Manage ({metrics.lowStockCount})</span>
                            <ArrowRight size={14} />
                        </Link>
                    </div>

                    {metrics.lowStockProducts.length === 0 ? (
                        <div className="admin-empty-state" style={{ minHeight: "180px" }}>
                            <CheckCircle2 size={36} color="#16a34a" />
                            <h3 style={{ fontSize: "15px", margin: "10px 0 4px", color: "#166534" }}>All Stock Healthy</h3>
                            <p style={{ fontSize: "12px", color: "#64748b" }}>
                                Every active catalog product has more than 5 units in stock.
                            </p>
                        </div>
                    ) : (
                        <div>
                            {metrics.lowStockProducts.slice(0, 5).map((p) => {
                                const stock = Number(p.stock) || 0;
                                const id = p._id || p.id;
                                const title = p.title || p.name || "Product";
                                const isOut = stock <= 0;

                                return (
                                    <div key={id} className="admin-stock-item">
                                        <div className="admin-stock-item-info">
                                            {p.images && p.images[0] ? (
                                                <img
                                                    src={p.images[0]}
                                                    alt={title}
                                                    className="admin-stock-thumb"
                                                />
                                            ) : (
                                                <div className="admin-stock-thumb" style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                                                    <Package size={18} color="#94a3b8" />
                                                </div>
                                            )}
                                            <div style={{ minWidth: 0 }}>
                                                <div className="admin-stock-name" title={title}>
                                                    {title}
                                                </div>
                                                <div className="admin-stock-sku">
                                                    SKU: {p.sku || "N/A"} • ₹{Number(p.price || 0).toLocaleString("en-IN")}
                                                </div>
                                            </div>
                                        </div>

                                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexShrink: 0 }}>
                                            <span className={`admin-stock-badge ${isOut ? "danger" : "warning"}`}>
                                                {isOut ? "Out of Stock" : `${stock} left`}
                                            </span>
                                            <Link
                                                to="/admin/inventory"
                                                className="admin-dashboard-btn secondary"
                                                style={{ minHeight: "28px", padding: "3px 8px", fontSize: "11px" }}
                                            >
                                                Adjust
                                            </Link>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            {/* Quick Actions Panel */}
            <div className="admin-panel" style={{ marginTop: "24px" }}>
                <div className="admin-panel-header">
                    <div>
                        <h2 className="admin-panel-title">Quick Operations Shortcuts</h2>
                        <p className="admin-panel-subtitle">Instant navigation to core e-commerce management sections</p>
                    </div>
                </div>

                <div className="admin-quick-actions-grid">
                    <Link to="/admin/products" className="admin-quick-action-card">
                        <div className="admin-quick-action-icon" style={{ background: "#f5f3ff", color: "#7c3aed" }}>
                            <Package size={17} />
                        </div>
                        <span className="admin-quick-action-title">Products Catalog</span>
                        <span className="admin-quick-action-desc">Manage SKUs, prices, images & descriptions</span>
                    </Link>

                    <Link to="/admin/orders" className="admin-quick-action-card">
                        <div className="admin-quick-action-icon" style={{ background: "#eff6ff", color: "#2563eb" }}>
                            <ShoppingCart size={17} />
                        </div>
                        <span className="admin-quick-action-title">Order Processing</span>
                        <span className="admin-quick-action-desc">Track status, shipping & dispatch parcels</span>
                    </Link>

                    <Link to="/admin/inventory" className="admin-quick-action-card">
                        <div className="admin-quick-action-icon" style={{ background: "#fff7ed", color: "#ea580c" }}>
                            <Boxes size={17} />
                        </div>
                        <span className="admin-quick-action-title">Inventory Control</span>
                        <span className="admin-quick-action-desc">Audit stock counts & restock low inventory</span>
                    </Link>

                    <Link to="/admin/customers" className="admin-quick-action-card">
                        <div className="admin-quick-action-icon" style={{ background: "#ecfeff", color: "#0891b2" }}>
                            <Users size={17} />
                        </div>
                        <span className="admin-quick-action-title">Customer Directory</span>
                        <span className="admin-quick-action-desc">View registered users, profiles & activity</span>
                    </Link>

                    <Link to="/admin/support" className="admin-quick-action-card">
                        <div className="admin-quick-action-icon" style={{ background: "#fdf2f8", color: "#db2777" }}>
                            <Headphones size={17} />
                        </div>
                        <span className="admin-quick-action-title">Customer Support</span>
                        <span className="admin-quick-action-desc">Respond to buyer inquiries & support chats</span>
                    </Link>

                    <Link to="/admin/reports" className="admin-quick-action-card">
                        <div className="admin-quick-action-icon" style={{ background: "#f0fdf4", color: "#16a34a" }}>
                            <BarChart3 size={17} />
                        </div>
                        <span className="admin-quick-action-title">Analytics Reports</span>
                        <span className="admin-quick-action-desc">Sales metrics, revenue trends & statements</span>
                    </Link>
                </div>
            </div>
        </div>
    );
}

export default AdminDashboard;