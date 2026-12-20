import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams, useNavigate } from "react-router-dom";
import API_BASE_URL from "../../config/api";
import {
    getOrderId,
    getCustomerName,
    getCustomerPhone,
    getOrderAmount,
    normalizeOrderStatus,
    ORDER_STATUS,
    ORDER_STATUS_FILTERS,
    readOrders,
    writeOrders,
    updateOrderOnServer,
    nextStatusAllowed,
    syncOrdersWithServer,
    getAdminAuthHeader,
    statusClass
} from "../../utils_admin";
import "./AdminShipments.css";

function formatDate(value) {
    if (!value) return "Not available";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return String(value);
    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

const INDIAN_LOGISTICS_HUBS = [
    "Mumbai Distribution Center, Maharashtra",
    "Delhi NCR Central Sorting Facility, New Delhi",
    "Bengaluru Tech Hub Logistics, Karnataka",
    "Chennai Gateway Fulfillment Center, Tamil Nadu",
    "Hyderabad Express Logistics Depot, Telangana",
    "Kolkata Eastern Logistics Terminal, West Bengal",
    "Pune Logistics Park, Maharashtra",
    "Ahmedabad Mega Fulfillment Center, Gujarat",
    "Jaipur North Hub, Rajasthan",
    "Kochi South Distribution Point, Kerala"
];

const CARRIER_PARTNERS = [
    "ShopKart Express Logistics",
    "Blue Dart Express",
    "Delhivery Logistics",
    "Shadowfax Couriers",
    "DTDC Express India"
];

function AdminShipments() {
    const { orderId: routeOrderId } = useParams();
    const navigate = useNavigate();

    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [carrierFilter, setCarrierFilter] = useState("All");

    // Modal or active shipment for editing
    const [selectedOrder, setSelectedOrder] = useState(null);
    const [editingStatus, setEditingStatus] = useState("");
    const [editingLocation, setEditingLocation] = useState("");
    const [customLocation, setCustomLocation] = useState("");
    const [editingTrackingId, setEditingTrackingId] = useState("");
    const [editingCarrier, setEditingCarrier] = useState(CARRIER_PARTNERS[0]);
    const [saving, setSaving] = useState(false);
    const [toastMessage, setToastMessage] = useState(null);
    const [errorMsg, setErrorMsg] = useState("");

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(15);

    // Declared before loadShipments to adhere to React 19 immutability & temporal dead zone
    const openShipmentModal = useCallback((order) => {
        setSelectedOrder(order);
        const currentStatus = normalizeOrderStatus(order.orderStatus || order.status);
        setEditingStatus(currentStatus);
        setEditingLocation(order.trackingLocation || order.currentLocation || INDIAN_LOGISTICS_HUBS[0]);
        setEditingTrackingId(order.trackingId || `SK-TRK-${getOrderId(order).slice(-6)}`);
        setEditingCarrier(order.shipment?.carrier || CARRIER_PARTNERS[0]);
        setCustomLocation("");
        setErrorMsg("");
    }, []);

    const closeShipmentModal = () => {
        setSelectedOrder(null);
        if (routeOrderId) {
            navigate("/admin/shipments");
        }
    };

    const loadShipments = useCallback(async () => {
        try {
            setLoading(true);
            const syncRes = await syncOrdersWithServer();
            const loaded = syncRes?.ok && Array.isArray(syncRes.orders) ? syncRes.orders : readOrders();
            setOrders(Array.isArray(loaded) ? loaded : []);
            if (syncRes && !syncRes.ok && syncRes.error) {
                setErrorMsg(syncRes.error);
            } else {
                setErrorMsg("");
            }

            if (routeOrderId) {
                const found = loaded.find((o) => getOrderId(o) === routeOrderId);
                if (found) {
                    openShipmentModal(found);
                }
            }
        } catch (err) {
            console.error("Error loading shipments:", err);
            setErrorMsg(err?.message || "Unable to load shipments.");
        } finally {
            setLoading(false);
        }
    }, [routeOrderId, openShipmentModal]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadShipments();
        }, 0);

        const handleUpdate = () => {
            const loaded = readOrders();
            setOrders(Array.isArray(loaded) ? loaded : []);
        };

        window.addEventListener("shopkart-orders-updated", handleUpdate);
        window.addEventListener("storage", handleUpdate);

        return () => {
            clearTimeout(timer);
            window.removeEventListener("shopkart-orders-updated", handleUpdate);
            window.removeEventListener("storage", handleUpdate);
        };
    }, [loadShipments]);

    // Statistics
    const stats = useMemo(() => {
        let inTransit = 0;
        let outForDelivery = 0;
        let delivered = 0;
        let processing = 0;

        orders.forEach((o) => {
            const st = normalizeOrderStatus(o.orderStatus || o.status);
            if (st === ORDER_STATUS.SHIPPED) inTransit++;
            else if (st === ORDER_STATUS.OUT_FOR_DELIVERY) outForDelivery++;
            else if (st === ORDER_STATUS.DELIVERED) delivered++;
            else if (st === ORDER_STATUS.PROCESSING || st === ORDER_STATUS.PLACED) processing++;
        });

        return {
            total: orders.length,
            inTransit,
            outForDelivery,
            delivered,
            processing
        };
    }, [orders]);

    // Filter shipments
    const filteredOrders = useMemo(() => {
        const q = search.trim().toLowerCase();

        const filtered = orders.filter((order) => {
            const orderStatus = normalizeOrderStatus(order.orderStatus || order.status);
            const matchesStatus = statusFilter === "All" || orderStatus === statusFilter;

            const carrier = String(order.shipment?.carrier || "ShopKart Express Logistics");
            const matchesCarrier = carrierFilter === "All" || carrier.toLowerCase().includes(carrierFilter.toLowerCase());

            const id = getOrderId(order).toLowerCase();
            const customer = getCustomerName(order).toLowerCase();
            const phone = getCustomerPhone(order).toLowerCase();
            const tracking = String(order.trackingId || "").toLowerCase();
            const location = String(order.trackingLocation || order.currentLocation || "").toLowerCase();

            const matchesSearch =
                !q || id.includes(q) || customer.includes(q) || phone.includes(q) || tracking.includes(q) || location.includes(q);

            return matchesStatus && matchesCarrier && matchesSearch;
        });

        return filtered.sort((a, b) => {
            const dateA = new Date(a.createdAt || a.orderDate || 0).getTime();
            const dateB = new Date(b.createdAt || b.orderDate || 0).getTime();
            return dateB - dateA;
        });
    }, [orders, search, statusFilter, carrierFilter]);

    // Reset pagination to 1 on filter changes without cascading render
    useEffect(() => {
        const timer = setTimeout(() => {
            setCurrentPage(1);
        }, 0);
        return () => clearTimeout(timer);
    }, [search, statusFilter, carrierFilter]);

    // Pagination Slicing
    const totalItems = filteredOrders.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const startIndex = (safeCurrentPage - 1) * pageSize;
    const paginatedShipments = useMemo(() => {
        return filteredOrders.slice(startIndex, startIndex + pageSize);
    }, [filteredOrders, startIndex, pageSize]);

    // Save shipment updates & notify customer
    const handleSaveShipment = async (e) => {
        e.preventDefault();
        if (!selectedOrder || saving) return;

        const currentStatus = normalizeOrderStatus(selectedOrder.orderStatus || selectedOrder.status);
        const newStatus = normalizeOrderStatus(editingStatus);

        if (currentStatus !== newStatus && !nextStatusAllowed(currentStatus, newStatus)) {
            setErrorMsg(`Cannot change status directly from "${currentStatus}" to "${newStatus}". Logistics transitions must proceed sequentially.`);
            return;
        }

        setSaving(true);
        setErrorMsg("");
        const orderId = getOrderId(selectedOrder);
        const finalLocation = customLocation.trim() || editingLocation || "Central Hub";

        const newTimelineEvent = {
            status: newStatus,
            location: finalLocation,
            timestamp: new Date().toISOString(),
            description: `Shipment status updated to ${newStatus} at ${finalLocation}.`
        };

        const existingHistory = Array.isArray(selectedOrder.trackingHistory) ? selectedOrder.trackingHistory : [];
        const updatedHistory = [...existingHistory, newTimelineEvent];

        const updates = {
            orderStatus: newStatus,
            status: newStatus,
            trackingLocation: finalLocation,
            currentLocation: finalLocation,
            trackingId: editingTrackingId,
            trackingHistory: updatedHistory,
            lastUpdated: new Date().toISOString(),
            shipment: {
                ...(selectedOrder.shipment || {}),
                carrier: editingCarrier,
                currentLocation: finalLocation,
                status: newStatus
            }
        };

        try {
            // 1. Update in MongoDB via backend API
            await updateOrderOnServer(orderId, updates);

            // 2. Update local state & localStorage
            const updatedList = orders.map((o) => {
                if (getOrderId(o) === orderId) {
                    return { ...o, ...updates };
                }
                return o;
            });
            setOrders(updatedList);
            writeOrders(updatedList);

            // 3. Dispatch WhatsApp shipment update notification via existing backend route (fire-and-forget)
            const phone = getCustomerPhone(selectedOrder);
            if (phone) {
                fetch(`${API_BASE_URL}/api/orders/shipment-update-whatsapp`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        ...getAdminAuthHeader()
                    },
                    body: JSON.stringify({
                        order: { ...selectedOrder, ...updates },
                        newStatus
                    })
                }).catch(() => {});
            }

            setToastMessage(`Shipment for Order #${orderId} updated to "${newStatus}" at ${finalLocation}. WhatsApp alert queued.`);
            setSelectedOrder((prev) => ({ ...prev, ...updates }));

            setTimeout(() => {
                setToastMessage(null);
            }, 4500);
        } catch (err) {
            console.error("Failed to update shipment:", err);
            setErrorMsg("Could not update shipment on server. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    const clearFilters = () => {
        setSearch("");
        setStatusFilter("All");
        setCarrierFilter("All");
    };

    return (
        <div className="admin-page shipment-admin-page">
            {/* Toast feedback */}
            {toastMessage && (
                <div className="admin-alert-banner success" style={{ marginBottom: "16px" }}>
                    <span>✓ {toastMessage}</span>
                    <button type="button" onClick={() => setToastMessage(null)} style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: "16px", fontWeight: "bold" }}>×</button>
                </div>
            )}

            {/* Header */}
            <div className="admin-page-header">
                <div>
                    <h1>Shipment & Logistics Operations</h1>
                    <p>Track carrier waybills, log real-time transit checkpoints, and manage dispatches.</p>
                </div>
                <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={loadShipments}
                    disabled={loading}
                    style={{ fontSize: "12.5px" }}
                >
                    {loading ? "Syncing..." : "↻ Re-sync Logistics"}
                </button>
            </div>

            {/* Shipment Status Metrics */}
            <div className="admin-stats-grid">
                <div className="admin-stat-card">
                    <div>
                        <p>Total Carrier Shipments</p>
                        <h2>{stats.total}</h2>
                        <small style={{ color: "#64748b" }}>Active & historical waybills</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Awaiting Carrier Pickup</p>
                        <h2 style={{ color: "#d97706" }}>{stats.processing}</h2>
                        <small style={{ color: "#d97706" }}>Processing at warehouse</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>In Transit (Line-Haul)</p>
                        <h2 style={{ color: "#2563eb" }}>{stats.inTransit}</h2>
                        <small style={{ color: "#2563eb" }}>En route between hubs</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Out for Delivery Today</p>
                        <h2 style={{ color: "#7c3aed" }}>{stats.outForDelivery}</h2>
                        <small style={{ color: "#7c3aed" }}>Final-mile courier runs</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Fulfilled & Delivered</p>
                        <h2 style={{ color: "#059669" }}>{stats.delivered}</h2>
                        <small style={{ color: "#059669" }}>Successfully delivered</small>
                    </div>
                </div>
            </div>

            {/* Shipments Table Panel */}
            <div className="admin-panel">
                <div className="admin-product-filter-panel" style={{ marginBottom: "16px" }}>
                    <div className="admin-product-filter-heading">
                        <div>
                            <h3>Search & Filter Logistics</h3>
                            <p>Filter by waybill tracking number, destination city, carrier, or dispatch status.</p>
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
                            placeholder="Search by Order ID (#123), Customer, Tracking Number (SK-TRK-...), or Hub Location..."
                        />
                    </div>

                    <div className="admin-product-filter-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                        <div className="admin-filter-group">
                            <label>Shipment Dispatch Status</label>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="All">All Dispatch Statuses ({orders.length})</option>
                                <option value={ORDER_STATUS.PLACED}>Order Placed ({orders.filter((o) => normalizeOrderStatus(o.orderStatus || o.status) === ORDER_STATUS.PLACED).length})</option>
                                <option value={ORDER_STATUS.PROCESSING}>Processing ({stats.processing})</option>
                                <option value={ORDER_STATUS.SHIPPED}>Shipped / In Transit ({stats.inTransit})</option>
                                <option value={ORDER_STATUS.OUT_FOR_DELIVERY}>Out for Delivery ({stats.outForDelivery})</option>
                                <option value={ORDER_STATUS.DELIVERED}>Delivered ({stats.delivered})</option>
                            </select>
                        </div>

                        <div className="admin-filter-group">
                            <label>Carrier Partner</label>
                            <select
                                value={carrierFilter}
                                onChange={(e) => setCarrierFilter(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="All">All Carriers</option>
                                {CARRIER_PARTNERS.map((c) => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                    </div>
                </div>

                <div className="admin-catalog-toolbar">
                    <div className="admin-catalog-meta">
                        Showing <strong>{totalItems > 0 ? startIndex + 1 : 0}–{Math.min(startIndex + pageSize, totalItems)}</strong> of <strong>{totalItems}</strong> tracked consignments
                    </div>
                </div>

                {filteredOrders.length === 0 ? (
                    <div className="admin-empty-state">
                        <div className="admin-empty-icon">🚚</div>
                        <h3>No shipments match your criteria</h3>
                        <p>No parcels match the search keyword or status filters.</p>
                        <button type="button" className="admin-secondary-button" onClick={clearFilters} style={{ marginTop: "12px" }}>
                            Clear Search
                        </button>
                    </div>
                ) : (
                    <div className="admin-table-wrapper">
                        <table className="admin-product-table">
                            <thead>
                                <tr>
                                    <th>Order Reference</th>
                                    <th>Waybill / Tracking ID</th>
                                    <th>Customer & Phone</th>
                                    <th>Carrier Partner</th>
                                    <th>Current Checkpoint</th>
                                    <th>Status</th>
                                    <th>Order Value</th>
                                    <th>Logistics Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedShipments.map((order, idx) => {
                                    const orderId = getOrderId(order) || String(idx + 1);
                                    const status = normalizeOrderStatus(order.orderStatus || order.status);
                                    const tracking = order.trackingId || order.shipment?.trackingId || `SK-TRK-${orderId.slice(-6)}`;
                                    const carrier = order.shipment?.carrier || "ShopKart Express Logistics";
                                    const location = order.trackingLocation || order.currentLocation || "Warehouse Terminal";

                                    return (
                                        <tr key={orderId}>
                                            <td>
                                                <Link
                                                    to={`/admin/orders/${encodeURIComponent(orderId)}`}
                                                    className="admin-order-id"
                                                    style={{ textDecoration: "none", fontWeight: 700 }}
                                                >
                                                    #{orderId}
                                                </Link>
                                            </td>

                                            <td>
                                                <span className="admin-sku-pill" style={{ color: "#2563eb", fontWeight: 700 }}>
                                                    {tracking}
                                                </span>
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                                    <strong style={{ fontSize: "13px", color: "#0f172a" }}>
                                                        {getCustomerName(order)}
                                                    </strong>
                                                    <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                                                        📞 {getCustomerPhone(order) || "No phone provided"}
                                                    </span>
                                                </div>
                                            </td>

                                            <td>
                                                <span style={{ fontSize: "12.5px", color: "#334155", fontWeight: 500 }}>
                                                    {carrier}
                                                </span>
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                                    <div style={{ display: "flex", alignItems: "center", gap: "5px", fontSize: "12.5px", color: "#475569" }}>
                                                        <span>📍</span>
                                                        <span>{location}</span>
                                                    </div>
                                                    <span style={{ fontSize: "11px", color: "#94a3b8" }}>
                                                        Updated: {formatDate(order.lastUpdated || order.statusUpdatedAt || order.createdAt || order.orderDate)}
                                                    </span>
                                                </div>
                                            </td>

                                            <td>
                                                <span className={`admin-stock-badge ${statusClass(status)}`}>
                                                    {status}
                                                </span>
                                            </td>

                                            <td>
                                                <strong style={{ fontSize: "13.5px", color: "#0f172a" }}>
                                                    ₹{getOrderAmount(order).toLocaleString("en-IN")}
                                                </strong>
                                            </td>

                                            <td>
                                                <div style={{ display: "flex", gap: "6px" }}>
                                                    <button
                                                        type="button"
                                                        className="admin-edit-button"
                                                        onClick={() => openShipmentModal(order)}
                                                        style={{ whiteSpace: "nowrap" }}
                                                    >
                                                        Update Hub
                                                    </button>
                                                    <Link
                                                        to={`/admin/orders/${encodeURIComponent(orderId)}`}
                                                        className="admin-secondary-button"
                                                        style={{ padding: "4px 8px", fontSize: "11.5px", textDecoration: "none", whiteSpace: "nowrap" }}
                                                    >
                                                        Order
                                                    </Link>
                                                </div>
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
                            Showing page <strong>{safeCurrentPage}</strong> of <strong>{totalPages}</strong> ({totalItems} shipments total)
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

            {/* Shipment Update Modal */}
            {selectedOrder && (
                <div className="admin-modal-overlay">
                    <div className="admin-modal" style={{ maxWidth: "560px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: "18px", color: "#0f172a" }}>
                                    Update Logistics Checkpoint
                                </h2>
                                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "13px" }}>
                                    Order #{getOrderId(selectedOrder)} • {getCustomerName(selectedOrder)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closeShipmentModal}
                                style={{ border: 0, background: "transparent", fontSize: "22px", color: "#94a3b8", cursor: "pointer" }}
                            >
                                ×
                            </button>
                        </div>

                        {errorMsg && (
                            <div className="admin-alert-banner error" style={{ margin: "0 0 16px" }}>
                                <span>⚠ {errorMsg}</span>
                            </div>
                        )}

                        <form onSubmit={handleSaveShipment}>
                            <div className="admin-form-group" style={{ marginBottom: "12px" }}>
                                <label style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}>
                                    Fulfillment Status
                                </label>
                                <select
                                    className="admin-filter-select"
                                    value={editingStatus}
                                    onChange={(e) => setEditingStatus(e.target.value)}
                                >
                                    {ORDER_STATUS_FILTERS.slice(1).map((s) => (
                                        <option key={s} value={s}>{s}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="admin-form-row" style={{ marginBottom: "12px" }}>
                                <div className="admin-form-group">
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}>
                                        Carrier Partner
                                    </label>
                                    <select
                                        className="admin-filter-select"
                                        value={editingCarrier}
                                        onChange={(e) => setEditingCarrier(e.target.value)}
                                    >
                                        {CARRIER_PARTNERS.map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="admin-form-group">
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}>
                                        Waybill / Tracking ID
                                    </label>
                                    <input
                                        type="text"
                                        className="admin-input"
                                        value={editingTrackingId}
                                        onChange={(e) => setEditingTrackingId(e.target.value)}
                                        placeholder="e.g. SK-TRK-123456"
                                    />
                                </div>
                            </div>

                            <div className="admin-form-group" style={{ marginBottom: "12px" }}>
                                <label style={{ display: "block", fontSize: "13px", fontWeight: 700, marginBottom: "6px" }}>
                                    Select Logistics Hub / Checkpoint
                                </label>
                                <select
                                    className="admin-filter-select"
                                    value={editingLocation}
                                    onChange={(e) => {
                                        setEditingLocation(e.target.value);
                                        setCustomLocation("");
                                    }}
                                >
                                    {INDIAN_LOGISTICS_HUBS.map((hub) => (
                                        <option key={hub} value={hub}>{hub}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="admin-form-group" style={{ marginBottom: "16px" }}>
                                <label style={{ display: "block", fontSize: "12.5px", fontWeight: 600, color: "#64748b", marginBottom: "6px" }}>
                                    Or Custom Transit Location / Delivery Note:
                                </label>
                                <input
                                    type="text"
                                    className="admin-input"
                                    value={customLocation}
                                    onChange={(e) => setCustomLocation(e.target.value)}
                                    placeholder="e.g. Local Delivery Van #14 (Delivery Agent: Suresh Kumar)"
                                />
                            </div>

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
                                <button
                                    type="button"
                                    className="admin-secondary-button"
                                    onClick={closeShipmentModal}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="admin-primary-button"
                                    disabled={saving}
                                >
                                    {saving ? "Saving to MongoDB..." : "Save & Notify Customer via WhatsApp"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminShipments;