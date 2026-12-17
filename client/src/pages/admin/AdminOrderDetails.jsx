import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
    getCustomer,
    getCustomerEmail,
    getCustomerName,
    getCustomerPhone,
    getOrderAmount,
    getOrderId,
    getOrderProducts,
    getProductImage,
    getProductName,
    normalizeOrderStatus,
    ORDER_STATUS,
    ORDER_STATUS_FILTERS,
    readOrders,
    writeOrders,
    nextStatusAllowed,
    updateOrderOnServer,
    statusClass,
    getAdminAuthHeader
} from "../../utils_admin";
import API_BASE_URL from "../../config/api";
import { downloadOrderInvoice } from "../../utils/invoiceDownloader";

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

function formatMoney(value) {
    return Number(value || 0).toLocaleString("en-IN");
}

function getProductPrice(product) {
    return Number(product?.price ?? product?.sellingPrice ?? product?.discountPrice ?? product?.amount ?? 0);
}

function getProductQuantity(product) {
    return Number(product?.quantity ?? product?.qty ?? 1);
}

function getProductSubtotal(product) {
    return getProductPrice(product) * getProductQuantity(product);
}

function getAddress(order) {
    const customer = getCustomer(order);
    return {
        address: customer?.address || order?.shippingAddress || order?.address || "",
        city: customer?.city || order?.city || "",
        district: customer?.district || order?.district || "",
        state: customer?.state || order?.state || "",
        pincode: customer?.pincode || customer?.pinCode || order?.pincode || order?.pinCode || ""
    };
}

function AdminOrderDetails() {
    const { orderId } = useParams();
    const navigate = useNavigate();

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [feedback, setFeedback] = useState(null);
    const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);
    const [isDownloadingInvoice, setIsDownloadingInvoice] = useState(false);

    useEffect(() => {
        if (!orderId) {
            navigate("/admin/orders", { replace: true });
            return;
        }

        const decodedOrderId = decodeURIComponent(orderId);
        let isMounted = true;

        const loadOrderData = () => {
            const orders = readOrders();
            const found = orders.find(
                (item) => String(getOrderId(item)).trim() === String(decodedOrderId).trim()
            );

            if (found && isMounted) {
                setOrder(found);
                setLoading(false);
            } else {
                fetch(`${API_BASE_URL}/api/orders/${encodeURIComponent(decodedOrderId)}`, {
                    headers: getAdminAuthHeader()
                })
                    .then((res) => (res.ok ? res.json() : null))
                    .then((data) => {
                        if (isMounted) {
                            setOrder(data?.order || null);
                        }
                    })
                    .catch(() => {
                        if (isMounted) setOrder(null);
                    })
                    .finally(() => {
                        if (isMounted) setLoading(false);
                    });
            }
        };

        const timer = setTimeout(loadOrderData, 0);
        return () => {
            isMounted = false;
            clearTimeout(timer);
        };
    }, [orderId, navigate]);

    // Handle Invoice Download
    const handleDownloadInvoice = async () => {
        if (!order || isDownloadingInvoice) return;
        setIsDownloadingInvoice(true);
        setFeedback(null);

        const targetId = getOrderId(order);
        const result = await downloadOrderInvoice({ orderId: targetId, isAdmin: true });
        if (result.success) {
            setFeedback({
                type: "success",
                message: `Invoice for Order #${targetId} downloaded successfully.`
            });
        } else {
            setFeedback({
                type: "error",
                message: result.message || "Could not generate tax invoice PDF. Please try again."
            });
        }
        setIsDownloadingInvoice(false);
    };

    // Handle Status Update
    const handleStatusUpdate = async (nextStatus) => {
        if (!order || isUpdatingStatus) return;

        const current = normalizeOrderStatus(order.orderStatus || order.status);
        const normalized = normalizeOrderStatus(nextStatus);

        if (current === normalized) return;

        if (!nextStatusAllowed(current, normalized)) {
            setFeedback({
                type: "error",
                message: `Status transition from "${current}" to "${normalized}" is not permitted by fulfillment workflow rules.`
            });
            return;
        }

        const targetId = getOrderId(order);
        const confirmed = window.confirm(
            `Update Order #${targetId} status to "${normalized}"?`
        );
        if (!confirmed) return;

        setIsUpdatingStatus(true);
        setFeedback(null);

        const now = new Date().toISOString();
        const history = Array.isArray(order.trackingHistory) ? [...order.trackingHistory] : [];
        history.push({
            status: normalized,
            location: order.currentLocation || order.trackingLocation || order.customer?.city || "Central Hub",
            date: now,
            completed: true
        });

        const updates = {
            orderStatus: normalized,
            status: normalized,
            trackingHistory: history,
            statusUpdatedAt: now,
            ...(normalized === ORDER_STATUS.CANCELLED ? { cancellationDate: now } : {})
        };

        try {
            await updateOrderOnServer(targetId, updates);

            const allOrders = readOrders();
            const updatedList = allOrders.map((o) => (getOrderId(o) === targetId ? { ...o, ...updates } : o));
            writeOrders(updatedList);

            setOrder((prev) => ({ ...prev, ...updates }));
            setFeedback({
                type: "success",
                message: `Order #${targetId} updated to "${normalized}".`
            });

            // Trigger WhatsApp update
            fetch(`${API_BASE_URL}/api/orders/shipment-update-whatsapp`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...getAdminAuthHeader()
                },
                body: JSON.stringify({
                    order: { ...order, ...updates },
                    newStatus: normalized
                })
            }).catch(() => {});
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

    if (loading) {
        return (
            <div className="admin-page">
                <div className="admin-panel">
                    <div className="admin-empty-state">
                        <div style={{ fontSize: "28px", marginBottom: "8px" }}>⏳</div>
                        <h3>Loading Order Details...</h3>
                        <p>Retrieving order and fulfillment timeline from database.</p>
                    </div>
                </div>
            </div>
        );
    }

    if (!order) {
        return (
            <div className="admin-page">
                <div className="admin-page-header">
                    <div>
                        <h1>Order Not Found</h1>
                        <p>No order record matching ID: #{orderId}</p>
                    </div>
                    <Link to="/admin/orders" className="admin-secondary-button">
                        ← Back to Orders
                    </Link>
                </div>
                <div className="admin-panel">
                    <div className="admin-empty-state">
                        <div className="admin-empty-icon">🔍</div>
                        <h3>Record Not Found</h3>
                        <p>The requested order was not found in the ShopKart database.</p>
                        <Link to="/admin/orders" className="admin-primary-button" style={{ marginTop: "12px", display: "inline-block" }}>
                            View All Orders
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    const currentOrderId = getOrderId(order);
    const customer = getCustomer(order);
    const products = getOrderProducts(order);
    const address = getAddress(order);
    const status = normalizeOrderStatus(order.orderStatus || order.status);
    const paymentMethod = order.paymentMethod || order.paymentMode || order.payment?.method || "Not available";
    const paymentStatus = order.paymentStatus || order.payment?.status || (order.paymentCompleted ? "Paid" : "Pending");
    const trackingHistory = Array.isArray(order.trackingHistory) ? order.trackingHistory : [];
    const shipment = order.shipment || {};
    const trackingId = order.trackingId || shipment.trackingId || `SK-TRK-${currentOrderId.slice(-6)}`;
    const totalAmount = getOrderAmount(order);

    // Calculate items subtotal and preserve original shipping/tax/discount
    const itemsSubtotal = products.reduce((acc, p) => acc + getProductSubtotal(p), 0);
    const shippingFee = Number(order.shippingFee ?? order.shippingCharge ?? order.shippingCost ?? 0);
    const discountAmount = Number(order.discount ?? order.discountAmount ?? 0);
    const taxAmount = Number(order.tax ?? order.taxAmount ?? 0);

    return (
        <div className="admin-page">
            {/* Header & Quick Action Buttons */}
            <div className="admin-page-header">
                <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "4px" }}>
                        <h1>Order #{currentOrderId}</h1>
                        <span className={`admin-status-badge ${statusClass(status)}`}>
                            {status}
                        </span>
                    </div>
                    <p>
                        Placed on {formatDate(order.createdAt || order.orderDate || order.date)} • Payment: {paymentStatus} ({paymentMethod})
                    </p>
                </div>

                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
                    <Link to="/admin/orders" className="admin-secondary-button">
                        ← All Orders
                    </Link>

                    <button
                        type="button"
                        className="admin-secondary-button"
                        onClick={handleDownloadInvoice}
                        disabled={isDownloadingInvoice}
                        style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                    >
                        <span>📄</span>
                        {isDownloadingInvoice ? "Generating PDF..." : "Download Tax Invoice"}
                    </button>

                    <Link
                        to={`/admin/shipments/${encodeURIComponent(currentOrderId)}`}
                        className="admin-primary-button"
                        style={{ display: "inline-flex", alignItems: "center", gap: "6px", textDecoration: "none" }}
                    >
                        <span>🚚</span>
                        Manage Logistics
                    </Link>
                </div>
            </div>

            {/* Feedback Alert Banners */}
            {feedback && (
                <div className={`admin-alert-banner ${feedback.type}`}>
                    <span>{feedback.type === "success" ? "✓ " : "⚠ "} {feedback.message}</span>
                    <button type="button" onClick={() => setFeedback(null)} style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: "16px", fontWeight: "bold" }}>×</button>
                </div>
            )}

            {/* Quick Status Bar */}
            <div className="admin-panel" style={{ padding: "16px 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                    <span style={{ fontSize: "13px", fontWeight: 700, color: "#475569" }}>
                        CURRENT FULFILLMENT STATUS:
                    </span>
                    <span className={`admin-status-badge ${statusClass(status)}`} style={{ fontSize: "13px", padding: "4px 12px" }}>
                        {status}
                    </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <label style={{ fontSize: "12.5px", fontWeight: 600, color: "#64748b" }}>
                        Transition Order Status:
                    </label>
                    <select
                        className="admin-filter-select"
                        value={status}
                        onChange={(e) => handleStatusUpdate(e.target.value)}
                        disabled={status === ORDER_STATUS.DELIVERED || status === ORDER_STATUS.CANCELLED || isUpdatingStatus}
                        style={{ height: "36px", padding: "0 10px", fontSize: "13px", minWidth: "160px" }}
                    >
                        {ORDER_STATUS_FILTERS.slice(1).map((opt) => (
                            <option key={opt} value={opt}>
                                {opt}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* 4-Column Information Architecture Grid */}
            <div className="admin-category-stat-row" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", marginBottom: "20px" }}>
                {/* 1. Customer Card */}
                <div className="admin-panel" style={{ margin: 0, padding: "18px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px" }}>
                        <span style={{ fontSize: "16px" }}>👤</span>
                        <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>Customer Profile</h3>
                    </div>
                    <div style={{ fontSize: "13px", color: "#334155", display: "flex", flexDirection: "column", gap: "6px" }}>
                        <div><strong>Name:</strong> {getCustomerName(order)}</div>
                        <div><strong>Email:</strong> {getCustomerEmail(order) || "Not provided"}</div>
                        <div><strong>Phone:</strong> {getCustomerPhone(order) || "Not provided"}</div>
                        {customer?._id && (
                            <div style={{ fontSize: "11.5px", color: "#64748b" }}>Customer ID: {customer._id}</div>
                        )}
                    </div>
                </div>

                {/* 2. Payment Card */}
                <div className="admin-panel" style={{ margin: 0, padding: "18px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px" }}>
                        <span style={{ fontSize: "16px" }}>💳</span>
                        <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>Payment Information</h3>
                    </div>
                    <div style={{ fontSize: "13px", color: "#334155", display: "flex", flexDirection: "column", gap: "6px" }}>
                        <div><strong>Method:</strong> {paymentMethod}</div>
                        <div>
                            <strong>Status:</strong>{" "}
                            <span style={{
                                fontWeight: 700,
                                color: paymentStatus === "Paid" ? "#15803d" : paymentStatus === "Pending" ? "#b45309" : "#b91c1c"
                            }}>
                                {paymentStatus}
                            </span>
                        </div>
                        <div><strong>Grand Total:</strong> ₹{formatMoney(totalAmount)}</div>
                        {order.transactionId && (
                            <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                                Ref: <code>{order.transactionId}</code>
                            </div>
                        )}
                    </div>
                </div>

                {/* 3. Delivery Address */}
                <div className="admin-panel" style={{ margin: 0, padding: "18px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px" }}>
                        <span style={{ fontSize: "16px" }}>📍</span>
                        <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>Delivery Address</h3>
                    </div>
                    <div style={{ fontSize: "13px", color: "#334155", lineHeight: "1.45" }}>
                        <div>{address.address || "Street address not specified"}</div>
                        <div>{address.city ? `${address.city}, ` : ""}{address.district ? `${address.district}, ` : ""}{address.state || ""}</div>
                        {address.pincode && <div><strong>PIN Code:</strong> {address.pincode}</div>}
                    </div>
                </div>

                {/* 4. Shipment / Courier Info */}
                <div className="admin-panel" style={{ margin: 0, padding: "18px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", borderBottom: "1px solid #f1f5f9", paddingBottom: "8px" }}>
                        <span style={{ fontSize: "16px" }}>🚚</span>
                        <h3 style={{ margin: 0, fontSize: "14px", fontWeight: 700, color: "#0f172a" }}>Logistics Dispatch</h3>
                    </div>
                    <div style={{ fontSize: "13px", color: "#334155", display: "flex", flexDirection: "column", gap: "6px" }}>
                        <div><strong>Carrier:</strong> {shipment.carrier || "ShopKart Express Logistics"}</div>
                        <div><strong>Tracking ID:</strong> <code>{trackingId}</code></div>
                        <div><strong>Current Location:</strong> {order.currentLocation || order.trackingLocation || "Regional Sorting Center"}</div>
                    </div>
                </div>
            </div>

            {/* Purchased Items Panel */}
            <div className="admin-panel" style={{ marginBottom: "20px" }}>
                <div className="admin-panel-header">
                    <div>
                        <h2>Purchased Items ({products.length})</h2>
                        <p>Line items, quantities, and pricing billed for this transaction.</p>
                    </div>
                </div>

                {products.length === 0 ? (
                    <div className="admin-empty-state">
                        <p>No line items found for this order.</p>
                    </div>
                ) : (
                    <div className="admin-table-wrapper">
                        <table className="admin-product-table">
                            <thead>
                                <tr>
                                    <th>Item Details</th>
                                    <th>Unit Price</th>
                                    <th>Quantity</th>
                                    <th>Subtotal</th>
                                </tr>
                            </thead>
                            <tbody>
                                {products.map((product, idx) => {
                                    const thumb = getProductImage(product);
                                    const name = getProductName(product);
                                    const qty = getProductQuantity(product);
                                    const price = getProductPrice(product);
                                    const subtotal = getProductSubtotal(product);
                                    const color = product.color || product.selectedColor || product.variant?.color;
                                    const storage = product.storage || product.selectedStorage || product.variant?.storage;

                                    return (
                                        <tr key={product.id || product._id || idx}>
                                            <td>
                                                <div className="admin-prod-cell-main">
                                                    <div className="admin-prod-thumb-wrap">
                                                        {thumb ? (
                                                            <img src={thumb} alt={name} className="admin-prod-thumb" />
                                                        ) : (
                                                            <div className="admin-prod-no-thumb">NO IMG</div>
                                                        )}
                                                    </div>
                                                    <div className="admin-prod-meta">
                                                        <span className="admin-prod-title">{name}</span>
                                                        {(color || storage) && (
                                                            <span className="admin-prod-subtitle" style={{ color: "#2563eb", fontWeight: 600 }}>
                                                                Variant: {color ? `Color: ${color}` : ""} {storage ? `| Storage: ${storage}` : ""}
                                                            </span>
                                                        )}
                                                        {product.sku && (
                                                            <span style={{ fontSize: "11px", color: "#64748b" }}>SKU: {product.sku}</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </td>
                                            <td>
                                                <span style={{ fontSize: "13.5px" }}>₹{formatMoney(price)}</span>
                                            </td>
                                            <td>
                                                <strong style={{ fontSize: "13.5px", color: "#0f172a" }}>{qty}</strong>
                                            </td>
                                            <td>
                                                <strong style={{ fontSize: "14px", color: "#0f172a" }}>
                                                    ₹{formatMoney(subtotal)}
                                                </strong>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Financial Summary Breakdown (Preserves original historical figures) */}
                <div style={{ display: "flex", justifyContent: "flex-end", padding: "20px 24px 8px" }}>
                    <div style={{ width: "min(360px, 100%)", display: "flex", flexDirection: "column", gap: "8px", fontSize: "13px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", color: "#64748b" }}>
                            <span>Items Subtotal:</span>
                            <span>₹{formatMoney(itemsSubtotal)}</span>
                        </div>

                        {shippingFee > 0 ? (
                            <div style={{ display: "flex", justifyContent: "space-between", color: "#64748b" }}>
                                <span>Shipping Charge:</span>
                                <span>₹{formatMoney(shippingFee)}</span>
                            </div>
                        ) : (
                            <div style={{ display: "flex", justifyContent: "space-between", color: "#16a34a" }}>
                                <span>Shipping:</span>
                                <span>FREE Standard Delivery</span>
                            </div>
                        )}

                        {discountAmount > 0 && (
                            <div style={{ display: "flex", justifyContent: "space-between", color: "#16a34a" }}>
                                <span>Discount:</span>
                                <span>-₹{formatMoney(discountAmount)}</span>
                            </div>
                        )}

                        {taxAmount > 0 && (
                            <div style={{ display: "flex", justifyContent: "space-between", color: "#64748b" }}>
                                <span>Applicable GST / Tax:</span>
                                <span>₹{formatMoney(taxAmount)}</span>
                            </div>
                        )}

                        <div style={{
                            display: "flex",
                            justifyContent: "space-between",
                            fontSize: "16px",
                            fontWeight: 800,
                            color: "#0f172a",
                            borderTop: "1px solid #e2e8f0",
                            paddingTop: "10px",
                            marginTop: "4px"
                        }}>
                            <span>Order Total:</span>
                            <span style={{ color: "#2563eb" }}>₹{formatMoney(totalAmount)}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Tracking Journey Stepper Timeline */}
            <div className="admin-panel">
                <div className="admin-panel-header">
                    <div>
                        <h2>Shipment Tracking Timeline</h2>
                        <p>Real-time delivery progress checkpoints recorded by logistics carriers.</p>
                    </div>
                    <Link
                        to={`/admin/shipments/${encodeURIComponent(currentOrderId)}`}
                        className="admin-edit-button"
                        style={{ textDecoration: "none" }}
                    >
                        Update Checkpoint
                    </Link>
                </div>

                {trackingHistory.length === 0 ? (
                    <div className="admin-empty-state">
                        <p>No tracking checkpoints have been recorded for this shipment yet.</p>
                    </div>
                ) : (
                    <div style={{ padding: "16px 24px" }}>
                        {trackingHistory.map((event, index) => {
                            const isLatest = index === trackingHistory.length - 1;
                            const eventStatus = event.status || event.type || "Shipment Update";
                            const location = event.location || event.currentLocation || "";
                            const dateTime = event.date || event.dateTime || event.timestamp || event.createdAt || "";

                            return (
                                <div key={index} style={{ display: "flex", gap: "16px", position: "relative", paddingBottom: "24px" }}>
                                    {/* Line connecting milestones */}
                                    {index < trackingHistory.length - 1 && (
                                        <div style={{
                                            position: "absolute",
                                            left: "9px",
                                            top: "20px",
                                            bottom: 0,
                                            width: "2px",
                                            background: "#e2e8f0"
                                        }} />
                                    )}

                                    {/* Checkpoint Dot */}
                                    <div style={{
                                        width: "20px",
                                        height: "20px",
                                        borderRadius: "50%",
                                        background: isLatest ? "#2563eb" : "#10b981",
                                        color: "#ffffff",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        fontSize: "11px",
                                        fontWeight: 800,
                                        flexShrink: 0,
                                        zIndex: 1,
                                        boxShadow: isLatest ? "0 0 0 4px rgba(37, 99, 235, 0.15)" : "none"
                                    }}>
                                        {isLatest ? "●" : "✓"}
                                    </div>

                                    {/* Content */}
                                    <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                            <strong style={{ fontSize: "14px", color: isLatest ? "#2563eb" : "#0f172a" }}>
                                                {eventStatus}
                                            </strong>
                                            {isLatest && (
                                                <span className="admin-sku-pill" style={{ background: "#eff6ff", color: "#2563eb", borderColor: "#bfdbfe" }}>
                                                    LATEST
                                                </span>
                                            )}
                                        </div>
                                        {location && (
                                            <span style={{ fontSize: "12.5px", color: "#475569" }}>
                                                📍 {location}
                                            </span>
                                        )}
                                        <span style={{ fontSize: "11.5px", color: "#94a3b8", marginTop: "2px" }}>
                                            {formatDate(dateTime)}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}

export default AdminOrderDetails;