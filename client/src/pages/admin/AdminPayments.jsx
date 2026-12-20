import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import API_BASE_URL from "../../config/api";
import { getRoleAuthToken } from "../../services/socketClient";
import {
    getCustomerEmail,
    getCustomerName,
    getOrderAmount,
    getOrderId,
    readOrders,
    syncOrdersWithServer
} from "../../utils_admin";

function normalizePaymentMethod(order) {
    const value = String(
        order?.paymentMethod ||
        order?.paymentMode ||
        order?.payment?.method ||
        ""
    ).trim().toLowerCase();

    if (value === "upi" || value.includes("upi")) return "UPI";
    if (value === "card" || value.includes("card")) return "Card";
    if (value === "cod" || value.includes("cash")) return "COD";

    return value ? String(order.paymentMethod) : "Other";
}

function normalizePaymentStatus(order) {
    const directStatus = order?.paymentStatus || order?.payment?.status || "";
    const value = String(directStatus).trim().toLowerCase();

    if (value.includes("refund") || order?.refundStatus === "Refunded") {
        return "Refunded";
    }

    if (["paid", "success", "successful", "completed"].includes(value)) {
        return "Paid";
    }

    if (["failed", "failure", "declined"].includes(value)) {
        return "Failed";
    }

    if (["cancelled", "canceled"].includes(value)) {
        return "Cancelled";
    }

    if (["pending", "unpaid", "not paid", "created"].includes(value)) {
        return "Pending";
    }

    if (order?.paymentCompleted) return "Paid";

    return normalizePaymentMethod(order) === "COD" ? "Pending" : "Paid";
}

function formatCurrency(value) {
    return `₹${Number(value || 0).toLocaleString("en-IN")}`;
}

function formatDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function getPaymentDate(order) {
    return (
        order?.paidAt ||
        order?.paymentDate ||
        order?.createdAt ||
        order?.orderDate ||
        order?.date ||
        ""
    );
}

function getTransactionId(order) {
    return (
        order?.transactionId ||
        order?.transactionReference ||
        order?.referenceId ||
        "Not available"
    );
}

function AdminPayments() {
    const [searchParams] = useSearchParams();
    const [orders, setOrders] = useState([]);
    const [search, setSearch] = useState(() => searchParams.get("search") || searchParams.get("orderId") || "");
    const [statusFilter, setStatusFilter] = useState("All");
    const [methodFilter, setMethodFilter] = useState("All");
    const [sortBy, setSortBy] = useState("newest");
    const [error, setError] = useState("");
    const [copiedId, setCopiedId] = useState(null);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(15);

    const loadOrdersData = async () => {
        try {
            const adminToken = getRoleAuthToken("admin");
            if (adminToken) {
                const res = await fetch(`${API_BASE_URL}/api/payments`, {
                    headers: { Authorization: `Bearer ${adminToken}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data?.payments)) {
                        const normalized = data.payments.map((p) => ({
                            ...p,
                            orderId: p.orderId || p.paymentId || "",
                            paymentMethod: p.method || p.paymentMethod || "cod",
                            paymentStatus: p.status || p.paymentStatus || "Pending",
                            totalAmount: p.amount ?? p.totalAmount ?? 0,
                        }));
                        setOrders(normalized);
                        setError("");
                        return;
                    }
                }
            }
            const savedOrders = readOrders();
            setOrders(Array.isArray(savedOrders) ? savedOrders : []);
            setError("");
        } catch (err) {
            console.error("Admin Payments load error:", err);
            const savedOrders = readOrders();
            if (Array.isArray(savedOrders) && savedOrders.length > 0) {
                setOrders(savedOrders);
            } else {
                setError("Unable to load payment records. Please try again.");
            }
        }
    };

    useEffect(() => {
        const paramSearch = searchParams.get("search") || searchParams.get("orderId");
        if (paramSearch !== null) {
            const t = setTimeout(() => setSearch(paramSearch), 0);
            return () => clearTimeout(t);
        }
        return undefined;
    }, [searchParams]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadOrdersData();
            syncOrdersWithServer().then(() => void loadOrdersData()).catch(() => {});
        }, 0);

        const handleSync = () => {
            void loadOrdersData();
        };
        window.addEventListener("shopkart-orders-updated", handleSync);
        window.addEventListener("storage", handleSync);

        return () => {
            clearTimeout(timer);
            window.removeEventListener("shopkart-orders-updated", handleSync);
            window.removeEventListener("storage", handleSync);
        };
    }, []);

    const payments = useMemo(() => {
        return orders.map((order, index) => ({
            order,
            key: getOrderId(order) || order?.transactionId || `payment-${index}`,
            orderId: getOrderId(order) || "—",
            customer: getCustomerName(order),
            email: getCustomerEmail(order),
            method: normalizePaymentMethod(order),
            status: normalizePaymentStatus(order),
            amount: getOrderAmount(order),
            date: getPaymentDate(order),
            transactionId: getTransactionId(order)
        }));
    }, [orders]);

    const stats = useMemo(() => {
        const totalAmount = payments.reduce((sum, item) => sum + item.amount, 0);
        const paid = payments.filter((item) => item.status === "Paid");
        const pending = payments.filter((item) => item.status === "Pending");
        const refunded = payments.filter((item) => item.status === "Refunded");
        const failed = payments.filter((item) => item.status === "Failed");
        const cancelled = payments.filter((item) => item.status === "Cancelled");

        return {
            totalCount: payments.length,
            totalAmount,
            paidCount: paid.length,
            paidAmount: paid.reduce((sum, item) => sum + item.amount, 0),
            pendingCount: pending.length,
            pendingAmount: pending.reduce((sum, item) => sum + item.amount, 0),
            refundedCount: refunded.length,
            refundedAmount: refunded.reduce((sum, item) => sum + item.amount, 0),
            failedCount: failed.length,
            cancelledCount: cancelled.length,
        };
    }, [payments]);

    const filteredPayments = useMemo(() => {
        const query = search.trim().toLowerCase();

        const filtered = payments.filter((payment) => {
            const matchesSearch =
                !query ||
                [
                    payment.orderId,
                    payment.customer,
                    payment.email,
                    payment.transactionId,
                    payment.method
                ].some((value) => String(value || "").toLowerCase().includes(query));

            const matchesStatus = statusFilter === "All" || payment.status === statusFilter;
            const matchesMethod = methodFilter === "All" || payment.method === methodFilter;

            return matchesSearch && matchesStatus && matchesMethod;
        });

        return filtered.sort((a, b) => {
            const dateA = new Date(a.date || 0).getTime();
            const dateB = new Date(b.date || 0).getTime();
            switch (sortBy) {
                case "oldest":
                    return dateA - dateB;
                case "amount-desc":
                    return b.amount - a.amount;
                case "amount-asc":
                    return a.amount - b.amount;
                case "newest":
                default:
                    return dateB - dateA;
            }
        });
    }, [payments, search, statusFilter, methodFilter, sortBy]);

    // Reset pagination to 1 on filter changes without cascading render
    useEffect(() => {
        const timer = setTimeout(() => {
            setCurrentPage(1);
        }, 0);
        return () => clearTimeout(timer);
    }, [search, statusFilter, methodFilter, sortBy]);

    // Pagination Slicing
    const totalItems = filteredPayments.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const startIndex = (safeCurrentPage - 1) * pageSize;
    const paginatedPayments = useMemo(() => {
        return filteredPayments.slice(startIndex, startIndex + pageSize);
    }, [filteredPayments, startIndex, pageSize]);

    const clearFilters = () => {
        setSearch("");
        setStatusFilter("All");
        setMethodFilter("All");
        setSortBy("newest");
    };

    const copyTxnId = (id) => {
        if (!id || id === "Not available") return;
        navigator.clipboard.writeText(id);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 2000);
    };

    return (
        <div className="admin-page">
            {/* Header */}
            <div className="admin-page-header">
                <div>
                    <h1>Payment Management</h1>
                    <p>Audit and reconcile customer transactions, settlements and refund disbursements.</p>
                </div>
                <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={() => void loadOrdersData()}
                    style={{ fontSize: "12.5px" }}
                >
                    ↻ Re-sync Records
                </button>
            </div>

            {error && (
                <div className="admin-alert-banner error">
                    <span>⚠ {error}</span>
                    <button type="button" onClick={() => setError("")} style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: "16px", fontWeight: "bold" }}>×</button>
                </div>
            )}

            {/* KPI Stat Cards */}
            <div className="admin-stats-grid">
                <div className="admin-stat-card">
                    <div>
                        <p>Total Settled Revenue</p>
                        <h2 style={{ color: "#059669" }}>{formatCurrency(stats.paidAmount)}</h2>
                        <small style={{ color: "#059669" }}>{stats.paidCount} successful payments</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Pending Collections (COD)</p>
                        <h2 style={{ color: "#d97706" }}>{formatCurrency(stats.pendingAmount)}</h2>
                        <small style={{ color: "#d97706" }}>{stats.pendingCount} awaiting delivery</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Refunded Disbursements</p>
                        <h2 style={{ color: "#7c3aed" }}>{formatCurrency(stats.refundedAmount)}</h2>
                        <small style={{ color: "#7c3aed" }}>{stats.refundedCount} returned orders</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Failed Attempts</p>
                        <h2 style={{ color: "#dc2626" }}>{stats.failedCount}</h2>
                        <small style={{ color: "#dc2626" }}>Declined gateway transactions</small>
                    </div>
                </div>
            </div>

            {/* Search and Filter Panel */}
            <div className="admin-panel">
                <div className="admin-product-filter-panel" style={{ marginBottom: "16px" }}>
                    <div className="admin-product-filter-heading">
                        <div>
                            <h3>Payment Search & Reconciliation</h3>
                            <p>Filter by transaction ID, customer, payment method or settlement state.</p>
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
                            placeholder="Search by Order ID, Customer Name, Email, or Transaction Reference..."
                        />
                    </div>

                    <div className="admin-product-filter-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
                        <div className="admin-filter-group">
                            <label>Payment Settlement Status</label>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="All">All Statuses ({payments.length})</option>
                                <option value="Paid">Paid / Settled ({stats.paidCount})</option>
                                <option value="Pending">Pending / COD ({stats.pendingCount})</option>
                                <option value="Refunded">Refunded ({stats.refundedCount})</option>
                                <option value="Failed">Failed ({stats.failedCount})</option>
                                <option value="Cancelled">Cancelled ({stats.cancelledCount || 0})</option>
                            </select>
                        </div>

                        <div className="admin-filter-group">
                            <label>Payment Gateway / Mode</label>
                            <select
                                value={methodFilter}
                                onChange={(e) => setMethodFilter(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="All">All Methods</option>
                                <option value="UPI">UPI (Unified Payments Interface)</option>
                                <option value="Card">Credit / Debit Card</option>
                                <option value="COD">Cash on Delivery (COD)</option>
                            </select>
                        </div>

                        <div className="admin-filter-group">
                            <label>Sort By</label>
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="newest">Payment Date: Newest First</option>
                                <option value="oldest">Payment Date: Oldest First</option>
                                <option value="amount-desc">Amount: High to Low</option>
                                <option value="amount-asc">Amount: Low to High</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Table Header Meta */}
                <div className="admin-catalog-toolbar">
                    <div className="admin-catalog-meta">
                        Showing <strong>{totalItems > 0 ? startIndex + 1 : 0}–{Math.min(startIndex + pageSize, totalItems)}</strong> of <strong>{totalItems}</strong> payment records
                    </div>
                </div>

                {/* Payments Table */}
                {filteredPayments.length === 0 ? (
                    <div className="admin-empty-state">
                        <div className="admin-empty-icon">💳</div>
                        <h3>No payment records found</h3>
                        <p>No records matched your search query or selected payment status.</p>
                        <button type="button" className="admin-secondary-button" onClick={clearFilters} style={{ marginTop: "12px" }}>
                            Clear Filters
                        </button>
                    </div>
                ) : (
                    <div className="admin-table-wrapper">
                        <table className="admin-product-table">
                            <thead>
                                <tr>
                                    <th>Order Reference</th>
                                    <th>Customer</th>
                                    <th>Payment Mode</th>
                                    <th>Amount</th>
                                    <th>Status</th>
                                    <th>Transaction ID</th>
                                    <th>Date</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedPayments.map((p) => {
                                    const isPaid = p.status === "Paid";
                                    const isPending = p.status === "Pending";
                                    const isRefunded = p.status === "Refunded";

                                    return (
                                        <tr key={p.key}>
                                            <td>
                                                <Link
                                                    to={`/admin/orders/${encodeURIComponent(p.orderId)}`}
                                                    className="admin-order-id"
                                                    style={{ textDecoration: "none", fontWeight: 700 }}
                                                >
                                                    #{p.orderId}
                                                </Link>
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>
                                                        {p.customer}
                                                    </strong>
                                                    <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                                                        {p.email || "—"}
                                                    </span>
                                                </div>
                                            </td>

                                            <td>
                                                <span style={{
                                                    display: "inline-block",
                                                    padding: "2px 8px",
                                                    borderRadius: "4px",
                                                    fontSize: "11.5px",
                                                    fontWeight: 700,
                                                    background: p.method === "UPI" ? "#eff6ff" : p.method === "Card" ? "#f5f3ff" : "#fff7ed",
                                                    color: p.method === "UPI" ? "#2563eb" : p.method === "Card" ? "#7c3aed" : "#c2410c"
                                                }}>
                                                    {p.method}
                                                </span>
                                            </td>

                                            <td>
                                                <strong style={{ fontSize: "14px", color: "#0f172a" }}>
                                                    {formatCurrency(p.amount)}
                                                </strong>
                                            </td>

                                            <td>
                                                <span style={{
                                                    display: "inline-flex",
                                                    alignItems: "center",
                                                    gap: "4px",
                                                    padding: "3px 9px",
                                                    borderRadius: "999px",
                                                    fontSize: "11.5px",
                                                    fontWeight: 700,
                                                    background: isPaid ? "#dcfce7" : isPending ? "#fef3c7" : isRefunded ? "#ede9fe" : "#fee2e2",
                                                    color: isPaid ? "#15803d" : isPending ? "#b45309" : isRefunded ? "#6d28d9" : "#b91c1c"
                                                }}>
                                                    ● {p.status}
                                                </span>
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                                    <code style={{ fontSize: "11.5px", color: "#475569" }}>
                                                        {p.transactionId}
                                                    </code>
                                                    {p.transactionId !== "Not available" && (
                                                        <button
                                                            type="button"
                                                            onClick={() => copyTxnId(p.transactionId)}
                                                            title="Copy Transaction ID"
                                                            style={{
                                                                border: "1px solid #cbd5e1",
                                                                background: copiedId === p.transactionId ? "#dcfce7" : "#ffffff",
                                                                color: copiedId === p.transactionId ? "#15803d" : "#64748b",
                                                                borderRadius: "4px",
                                                                padding: "1px 5px",
                                                                fontSize: "10px",
                                                                cursor: "pointer"
                                                            }}
                                                        >
                                                            {copiedId === p.transactionId ? "✓" : "Copy"}
                                                        </button>
                                                    )}
                                                </div>
                                            </td>

                                            <td>
                                                <span style={{ fontSize: "12px", color: "#475569", whiteSpace: "nowrap" }}>
                                                    {formatDate(p.date)}
                                                </span>
                                            </td>

                                            <td>
                                                <Link
                                                    to={`/admin/orders/${encodeURIComponent(p.orderId)}`}
                                                    className="admin-edit-button"
                                                    style={{ textDecoration: "none", fontSize: "11.5px", padding: "4px 8px" }}
                                                >
                                                    View Order
                                                </Link>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Pagination */}
                {totalItems > 0 && (
                    <div className="admin-pagination-bar">
                        <div className="admin-pagination-info">
                            Showing page <strong>{safeCurrentPage}</strong> of <strong>{totalPages}</strong> ({totalItems} payment records)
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

export default AdminPayments;
