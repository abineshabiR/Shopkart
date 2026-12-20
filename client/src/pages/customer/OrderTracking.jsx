import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    ArrowLeft,
    Package,
    Truck,
    CheckCircle2,
    AlertCircle,
    XCircle,
    Download,
    MapPin,
    RotateCcw,
    X,
    MessageCircle,
    Send,
    Bot,
    ShieldCheck,
    Lock,
    ExternalLink,
    RefreshCw,
    Check
} from "lucide-react";
import CustomerHeader from "./CustomerHeader";
import API_BASE_URL from "../../config/api";
import { downloadOrderInvoice, getInvoiceDirectUrl } from "../../utils/invoiceDownloader";
import { getRoleAuthToken } from "../../services/socketClient";
import {
    createAdminSupportAlert,
    fetchChatHistory,
    getChatMessages,
    sendCustomerMessage,
    requestShopKartAiReply,
    subscribeToRealtimeChat,
    subscribeToChat,
} from "../../services/customerServiceChat";
import "./OrderTracking.css";
import "./HomeFooter.css";

const MILESTONE_STAGES = [
    {
        key: "placed",
        statuses: ["Order Placed", "Confirmed"],
        title: "Order Placed",
        description: "Your order has been verified and confirmed by ShopKart."
    },
    {
        key: "packed",
        statuses: ["Processing", "Packed"],
        title: "Packed & Prepared",
        description: "Items packed and inspected at our fulfilment centre."
    },
    {
        key: "shipped",
        statuses: ["Shipped", "In Transit", "Nearest Hub"],
        title: "Dispatched & In Transit",
        description: "Package handed over to courier partner and en route."
    },
    {
        key: "out",
        statuses: ["Out for Delivery"],
        title: "Out for Delivery",
        description: "Courier executive is en route with your delivery."
    },
    {
        key: "delivered",
        statuses: ["Delivered"],
        title: "Delivered",
        description: "Package successfully handed over to customer."
    }
];

const getMilestoneIndex = (status) => {
    const s = String(status || "").toLowerCase();
    if (s.includes("delivered")) return 4;
    if (s.includes("out for delivery")) return 3;
    if (s.includes("shipped") || s.includes("transit") || s.includes("hub")) return 2;
    if (s.includes("packed") || s.includes("processing")) return 1;
    return 0; // "order placed", "confirmed", default
};

const normalizeOrder = (order) => {
    const rawProducts = Array.isArray(order?.products)
        ? order.products
        : (Array.isArray(order?.items) ? order.items : []);

    const products = rawProducts.map((p) => ({
        ...p,
        id: p.id || p._id || p.productId || "",
        name: p.name || p.title || p.productName || "Product",
        image: p.image || p.productImage || p.imageUrl || "",
        price: Number(p.price || 0),
        quantity: Number(p.quantity || 1),
        selectedColor: p.selectedColor || p.color || "",
        selectedSize: p.selectedSize || p.size || "",
        selectedStorage: p.selectedStorage || p.storage || ""
    }));

    return {
        ...order,
        orderId: order?.orderId || order?.id || order?._id || "",
        createdAt: order?.createdAt || order?.date || "",
        orderStatus: order?.orderStatus || order?.status || "Order Placed",
        paymentStatus: order?.paymentStatus || "Pending",
        paymentMethod: order?.paymentMethod || "Cash on Delivery",
        deliveryOption: order?.deliveryOption || "Standard delivery",
        deliveryCost: Number(order?.deliveryCost || 0),
        rewardCoinsUsed: Number(order?.rewardCoinsUsed || 0),
        discount: Number(order?.discount || order?.couponDiscount || 0),
        subtotalAmount: Number(order?.subtotalAmount || 0),
        totalAmount: Number(order?.totalAmount ?? order?.total ?? 0),
        trackingId: order?.trackingId || "",
        trackingLocation: order?.trackingLocation || "",
        expectedDeliveryDate: order?.expectedDeliveryDate || order?.estimatedDelivery || "",
        cancellationReason: order?.cancellationReason || "",
        cancellationDate: order?.cancellationDate || "",
        products,
        customer: order?.customer || {
            name: order?.customerName || order?.shippingAddress?.fullName || "",
            email: order?.customerEmail || "",
            phone: order?.customerPhone || order?.shippingAddress?.mobileNumber || "",
            address: order?.shippingAddress?.street || order?.shippingAddress?.houseNumber || "",
            city: order?.shippingAddress?.city || "",
            state: order?.shippingAddress?.state || "",
            pincode: order?.shippingAddress?.pincode || ""
        }
    };
};

function OrderTracking() {
    const { orderId } = useParams();

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Cancellation modal state
    const [showCancelModal, setShowCancelModal] = useState(false);
    const [cancelReason, setCancelReason] = useState("Found better price elsewhere");
    const [cancelComment, setCancelComment] = useState("");
    const [cancelling, setCancelling] = useState(false);
    const [cancelError, setCancelError] = useState("");

    // Return & Replacement modal state
    const [showReturnModal, setShowReturnModal] = useState(false);
    const [returnType, setReturnType] = useState("Return & Refund");
    const [returnReason, setReturnReason] = useState("Product damaged or defective");
    const [returnDescription, setReturnDescription] = useState("");
    const [returnAddress, setReturnAddress] = useState("");
    const [returnMobile, setReturnMobile] = useState("");
    const [submittingReturn, setSubmittingReturn] = useState(false);
    const [returnError, setReturnError] = useState("");

    // Live Support Chat Drawer state
    const [showChatDrawer, setShowChatDrawer] = useState(false);
    const [chatMessages, setChatMessages] = useState([]);
    const [chatInput, setChatInput] = useState("");

    // Load Order
    const fetchOrder = async () => {
        setLoading(true);
        setError("");

        let localOrder = null;
        try {
            const savedUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
            const currentEmail = String(savedUser?.email || "").trim().toLowerCase();
            const savedOrders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
            localOrder = savedOrders.find((o) => {
                if (String(o.orderId || o.id || o._id) !== String(orderId)) return false;
                const ordEmail = String(o?.customer?.email || o?.customerEmail || o?.email || "").trim().toLowerCase();
                return currentEmail ? ordEmail === currentEmail : !ordEmail;
            });
        } catch (parseErr) {
            console.warn("Local order cache parse warning:", parseErr);
        }

        const token = getRoleAuthToken("customer");
        if (token && orderId) {
            try {
                const res = await fetch(`${API_BASE_URL}/api/orders/${encodeURIComponent(orderId)}`, {
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (res.status === 403) {
                    setError("Access denied. You can only view orders belonging to your account.");
                    setLoading(false);
                    return;
                }

                if (res.ok) {
                    const data = await res.json();
                    if (data?.order) {
                        const normalized = normalizeOrder(data.order);
                        setOrder(normalized);
                        setLoading(false);
                        return;
                    }
                }
            } catch (err) {
                console.warn("Unable to fetch order by ID from API, falling back to local:", err);
            }
        }

        if (localOrder) {
            setOrder(normalizeOrder(localOrder));
            setLoading(false);
        } else {
            setError(`Order #${orderId} was not found. Please verify the order reference.`);
            setLoading(false);
        }
    };

    useEffect(() => {
        const initTimer = setTimeout(() => {
            void fetchOrder();
        }, 0);
        window.addEventListener("shopkart-orders-updated", fetchOrder);
        return () => {
            clearTimeout(initTimer);
            window.removeEventListener("shopkart-orders-updated", fetchOrder);
        };
    }, [orderId]);

    // Load persistent chat messages from cache + MongoDB and subscribe to real-time updates
    useEffect(() => {
        if (!orderId) return;
        const key = `shopkartCustomerChats_${orderId}`;
        let active = true;

        const initTimer = setTimeout(() => {
            if (!active) return;
            const saved = getChatMessages(key);
            if (saved.length > 0) {
                setChatMessages(saved);
            } else {
                setChatMessages([
                    {
                        id: "initial-assistant",
                        sender: "ai",
                        message: `Hello! I am your ShopKart Delivery Assistant for Order #${orderId}. How can I assist you with tracking or delivery today?`,
                        createdAt: new Date().toISOString()
                    }
                ]);
            }
        }, 0);

        fetchChatHistory(key, { role: "customer", limit: 50 }).then((res) => {
            if (!active) return;
            if (res.ok && res.messages.length > 0) {
                setChatMessages(res.messages);
            }
        });

        const unsubLocal = subscribeToChat(key, (updated) => {
            if (active && updated.length > 0) setChatMessages(updated);
        });
        const unsubRealtime = subscribeToRealtimeChat(key, {
            role: "customer",
            onMessagesUpdated: (updated) => {
                if (active && updated.length > 0) setChatMessages(updated);
            },
        });

        return () => {
            active = false;
            clearTimeout(initTimer);
            unsubLocal();
            unsubRealtime();
        };
    }, [orderId]);

    // Send chat message (persisted to MongoDB + AI reply)
    const handleSendChatMessage = async (e) => {
        e.preventDefault();
        const text = chatInput.trim();
        if (!text || !orderId) return;

        setChatInput("");
        const key = `shopkartCustomerChats_${orderId}`;

        const customerMsg = sendCustomerMessage({
            chatKey: key,
            message: text,
            orderId,
            customerName: order?.customer?.name || "Customer",
            customerEmail: order?.customer?.email || "",
        });

        if (customerMsg) {
            setChatMessages((prev) => [...prev, customerMsg]);
            if (customerMsg.deliveryPromise) {
                await customerMsg.deliveryPromise;
            }
        }

        if (/\b(human|agent|admin|representative|executive|manager)\b/i.test(text)) {
            createAdminSupportAlert({
                chatKey: key,
                orderId,
                customerName: order?.customer?.name || "Customer",
                customerEmail: order?.customer?.email || "",
                message: `Customer requested live support for Order #${orderId}: "${text}"`
            });
        }

        await requestShopKartAiReply({
            chatKey: key,
            message: text,
            orderId,
            order,
            requestMsgId: customerMsg?.id || "",
        });

        const latest = getChatMessages(key);
        if (latest.length > 0) {
            setChatMessages(latest);
        }
    };

    // Cancellation Action
    const handleConfirmCancel = async (e) => {
        e.preventDefault();
        if (!order) return;

        setCancelling(true);
        setCancelError("");

        const targetId = order.orderId;
        const token = getRoleAuthToken("customer");

        if (token) {
            try {
                const res = await fetch(`${API_BASE_URL}/api/orders/${encodeURIComponent(targetId)}/cancel`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        reason: cancelReason,
                        comment: cancelComment
                    })
                });

                if (!res.ok) {
                    const data = await res.json();
                    setCancelError(data.message || "Failed to cancel order.");
                    setCancelling(false);
                    return;
                }
            } catch (err) {
                console.warn("Backend cancel error, falling back locally:", err);
            }
        }

        // Local cache sync
        try {
            const savedOrders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
            const updated = savedOrders.map((o) => {
                if (String(o.orderId || o.id || o._id) === String(targetId)) {
                    return {
                        ...o,
                        orderStatus: "Cancelled",
                        cancellationStatus: "Cancelled",
                        cancellationDate: new Date().toISOString(),
                        cancellationReason: cancelReason,
                        paymentStatus: o.paymentStatus === "Paid" ? "Refunded" : o.paymentStatus
                    };
                }
                return o;
            });
            localStorage.setItem("shopkartOrders", JSON.stringify(updated));
            window.dispatchEvent(new Event("shopkart-orders-updated"));
        } catch {
            // ignore storage errors
        }

        setOrder((prev) => ({
            ...prev,
            orderStatus: "Cancelled",
            cancellationStatus: "Cancelled",
            cancellationDate: new Date().toISOString(),
            cancellationReason: cancelReason,
            paymentStatus: prev?.paymentStatus === "Paid" ? "Refunded" : prev?.paymentStatus
        }));

        setCancelling(false);
        setShowCancelModal(false);
        alert(`Order #${targetId} has been cancelled successfully.`);
    };

    // Return & Replacement Action
    const handleConfirmReturn = async (e) => {
        e.preventDefault();
        if (!order) return;

        if (!returnAddress.trim()) {
            setReturnError("Please verify the pickup address.");
            return;
        }

        setSubmittingReturn(true);
        setReturnError("");

        const targetId = order.orderId;
        const token = getRoleAuthToken("customer");
        let requestId = `${returnType === "Replacement" ? "REP" : "RET"}-${Date.now().toString().slice(-6)}`;

        if (token) {
            try {
                const res = await fetch(`${API_BASE_URL}/api/orders/${encodeURIComponent(targetId)}/return`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        type: returnType,
                        reason: returnReason,
                        description: returnDescription,
                        pickupAddress: returnAddress,
                        mobile: returnMobile
                    })
                });

                if (res.ok) {
                    const data = await res.json();
                    if (data?.requestId) requestId = data.requestId;
                }
            } catch (err) {
                console.warn("Backend return request fallback:", err);
            }
        }

        try {
            const reqKey = returnType === "Replacement" ? "shopkartShipmentRequests" : "shopkartReturnRequests";
            const existing = JSON.parse(localStorage.getItem(reqKey) || "[]");
            existing.unshift({
                requestId,
                orderId: targetId,
                type: returnType,
                reason: returnReason,
                description: returnDescription,
                pickupAddress: returnAddress,
                mobile: returnMobile,
                status: "Request Submitted",
                createdAt: new Date().toISOString()
            });
            localStorage.setItem(reqKey, JSON.stringify(existing));
        } catch {
            // ignore storage errors
        }

        setSubmittingReturn(false);
        setShowReturnModal(false);
        alert(`Your ${returnType} request (#${requestId}) has been submitted.`);
    };

    // Invoice download via universal downloader
    const [downloadingInvoice, setDownloadingInvoice] = useState(false);
    const [invoiceFeedback, setInvoiceFeedback] = useState(null);

    const handleDownloadInvoice = async () => {
        if (!order) return;
        const targetId = order.orderId || order.id || order._id;
        if (!targetId) {
            setInvoiceFeedback({ type: "error", message: "This order does not have a valid Order ID." });
            return;
        }

        if (downloadingInvoice) return;
        setDownloadingInvoice(true);
        setInvoiceFeedback(null);

        const result = await downloadOrderInvoice({ orderId: targetId });
        if (result.success) {
            setInvoiceFeedback({
                type: "success",
                message: `Official tax invoice #${targetId} downloaded successfully.`
            });
            setTimeout(() => setInvoiceFeedback(null), 5000);
        } else {
            const directUrl = getInvoiceDirectUrl(targetId);
            setInvoiceFeedback({
                type: "error",
                message: result.message || "Failed to download tax invoice.",
                directUrl
            });
        }
        setDownloadingInvoice(false);
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return "Recent";
        try {
            return new Date(dateStr).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit"
            });
        } catch {
            return dateStr;
        }
    };

    const isCancelled = order?.orderStatus === "Cancelled";
    const currentMilestoneIdx = getMilestoneIndex(order?.orderStatus);
    const canCancel = ["Order Placed", "Confirmed", "Processing", "Packed"].includes(order?.orderStatus);
    const canReturn = order?.orderStatus === "Delivered";

    return (
        <div className="tracking-page-wrapper">
            <CustomerHeader active="orders" />

            <div className="tracking-main-container">
                {/* Back button & Title bar */}
                <div className="tracking-top-header">
                    <Link to="/orders" className="tracking-back-link">
                        <ArrowLeft size={16} /> Back to My Orders
                    </Link>

                    {invoiceFeedback && (
                        <div
                            className={`invoice-feedback-banner ${invoiceFeedback.type === "error" ? "invoice-feedback-error" : "invoice-feedback-success"}`}
                            style={{
                                margin: "12px 0",
                                padding: "12px 16px",
                                borderRadius: "8px",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                background: invoiceFeedback.type === "error" ? "#fef2f2" : "#f0fdf4",
                                border: `1px solid ${invoiceFeedback.type === "error" ? "#fecaca" : "#bbf7d0"}`,
                                color: invoiceFeedback.type === "error" ? "#991b1b" : "#166534",
                                fontSize: "14px",
                                boxShadow: "0 1px 3px rgba(0,0,0,0.05)"
                            }}
                        >
                            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                                {invoiceFeedback.type === "error" ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
                                <span style={{ fontWeight: 500 }}>{invoiceFeedback.message}</span>
                                {invoiceFeedback.directUrl && (
                                    <a
                                        href={invoiceFeedback.directUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        style={{
                                            marginLeft: "8px",
                                            color: "#2563eb",
                                            fontWeight: "600",
                                            textDecoration: "underline",
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "4px"
                                        }}
                                    >
                                        Open Invoice Directly <ExternalLink size={13} />
                                    </a>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => setInvoiceFeedback(null)}
                                style={{
                                    background: "none",
                                    border: "none",
                                    cursor: "pointer",
                                    color: "inherit",
                                    padding: "4px"
                                }}
                                title="Dismiss message"
                            >
                                <X size={16} />
                            </button>
                        </div>
                    )}

                    <div className="tracking-title-row">
                        <div>
                            <h1>Shipment Tracking &bull; #{orderId}</h1>
                            <p className="tracking-subtext">
                                Placed on {formatDate(order?.createdAt)} &bull; {order?.products?.length || 1} item(s)
                            </p>
                        </div>

                        {order && (
                            <div className="tracking-header-actions">
                                <button
                                    type="button"
                                    className="tracking-btn-secondary"
                                    onClick={handleDownloadInvoice}
                                    disabled={downloadingInvoice}
                                    title="Download verified PDF tax invoice"
                                >
                                    {downloadingInvoice ? (
                                        <>
                                            <RefreshCw size={14} className="spin-icon" /> Downloading...
                                        </>
                                    ) : (
                                        <>
                                            <Download size={14} /> Tax Invoice
                                        </>
                                    )}
                                </button>
                                <button
                                    type="button"
                                    className="tracking-btn-primary"
                                    onClick={() => setShowChatDrawer(true)}
                                >
                                    <MessageCircle size={14} /> Delivery Help
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {loading ? (
                    <div className="tracking-loading-state">
                        <RefreshCw size={32} className="spin-icon" />
                        <p>Locating verified order and shipment status...</p>
                    </div>
                ) : error || !order ? (
                    <div className="tracking-error-card">
                        <AlertCircle size={40} className="tracking-error-icon" />
                        <h3>{error || "Order Not Found"}</h3>
                        <p>We could not retrieve tracking information for #{orderId}. Please check your order history.</p>
                        <Link to="/orders" className="tracking-btn-primary">
                            Go to Orders &amp; Returns
                        </Link>
                    </div>
                ) : (
                    <div className="tracking-grid-layout">
                        {/* LEFT COLUMN: Timeline & Products */}
                        <div className="tracking-left-col">
                            {/* CANCELLED STATE BANNER */}
                            {isCancelled ? (
                                <div className="tracking-cancelled-banner">
                                    <div className="tracking-cancelled-icon">
                                        <XCircle size={28} />
                                    </div>
                                    <div className="tracking-cancelled-text">
                                        <h3>Order Cancelled</h3>
                                        <p>
                                            This order was cancelled on {formatDate(order.cancellationDate || order.updatedAt)}.
                                            {order.cancellationReason && ` Reason: ${order.cancellationReason}.`}
                                        </p>
                                        <span className="tracking-refund-note">
                                            {order.paymentStatus === "Refunded"
                                                ? "Prepaid amount has been initiated for refund to your payment source."
                                                : "No payment was collected for this order."}
                                        </span>
                                    </div>
                                </div>
                            ) : (
                                /* ACTIVE SHIPMENT TIMELINE CARD */
                                <div className="tracking-card">
                                    <div className="tracking-card-header">
                                        <div>
                                            <h3 className="tracking-card-title">Live Delivery Status</h3>
                                            <p className="tracking-card-desc">
                                                {order.expectedDeliveryDate
                                                    ? `Estimated Arrival: ${order.expectedDeliveryDate}`
                                                    : "Estimated Delivery: 2 - 4 business days"}
                                            </p>
                                        </div>

                                        <span className={`tracking-status-badge ${order.orderStatus.toLowerCase().replace(/\s+/g, "-")}`}>
                                            {order.orderStatus}
                                        </span>
                                    </div>

                                    {/* Timeline progress line */}
                                    <div className="tracking-stepper-wrapper">
                                        {MILESTONE_STAGES.map((stage, idx) => {
                                            const isDone = idx < currentMilestoneIdx;
                                            const isCurrent = idx === currentMilestoneIdx;
                                            const isFuture = idx > currentMilestoneIdx;

                                            return (
                                                <div
                                                    key={stage.key}
                                                    className={`tracking-step-item ${isDone ? "completed" : ""} ${isCurrent ? "current" : ""} ${isFuture ? "future" : ""}`}
                                                >
                                                    <div className="tracking-step-marker">
                                                        {isDone ? (
                                                            <Check size={14} />
                                                        ) : (
                                                            <span className="tracking-step-number">{idx + 1}</span>
                                                        )}
                                                    </div>

                                                    <div className="tracking-step-info">
                                                        <h4 className="tracking-step-title">{stage.title}</h4>
                                                        <p className="tracking-step-desc">{stage.description}</p>
                                                        {isCurrent && order.trackingLocation && (
                                                            <span className="tracking-current-location-pill">
                                                                <MapPin size={11} /> Current Hub: {order.trackingLocation}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Honest Carrier / Dispatch Info */}
                                    <div className="tracking-carrier-box">
                                        <Truck size={18} className="tracking-carrier-icon" />
                                        <div>
                                            <strong>Carrier &amp; Dispatch Details</strong>
                                            <span>
                                                {order.trackingId
                                                    ? `Waybill Tracking ID: ${order.trackingId} &bull; ShopKart Express Logistics`
                                                    : "Dispatched via ShopKart Direct Logistics Fulfilment Network"}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* PURCHASED PRODUCTS CARD */}
                            <div className="tracking-card">
                                <h3 className="tracking-card-title">Items in This Shipment</h3>
                                <div className="tracking-products-list">
                                    {order.products.map((p, idx) => (
                                        <div key={idx} className="tracking-product-item">
                                            <div className="tracking-product-thumb">
                                                {p.image ? (
                                                    <img src={p.image} alt={p.name} />
                                                ) : (
                                                    <Package size={22} className="tracking-no-img" />
                                                )}
                                            </div>

                                            <div className="tracking-product-meta">
                                                <h4 className="tracking-product-name">
                                                    {p.id ? <Link to={`/product/${p.id}`}>{p.name}</Link> : p.name}
                                                </h4>
                                                {(p.selectedColor || p.selectedSize || p.selectedStorage) && (
                                                    <div className="tracking-variants-wrap">
                                                        {p.selectedColor && <span>Color: {p.selectedColor}</span>}
                                                        {p.selectedSize && <span>Size: {p.selectedSize}</span>}
                                                        {p.selectedStorage && <span>Storage: {p.selectedStorage}</span>}
                                                    </div>
                                                )}
                                                <span className="tracking-product-qty">
                                                    Quantity: <strong>{p.quantity}</strong> &bull; ₹{p.price.toLocaleString("en-IN")} each
                                                </span>
                                            </div>

                                            <div className="tracking-product-price">
                                                ₹{(p.price * p.quantity).toLocaleString("en-IN")}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* RIGHT COLUMN: Address & Price Summary */}
                        <div className="tracking-right-col">
                            {/* Delivery Address Card */}
                            <div className="tracking-card">
                                <h3 className="tracking-card-title">
                                    <MapPin size={16} /> Delivery Address
                                </h3>
                                <div className="tracking-address-content">
                                    <strong>{order.customer?.name || "Customer"}</strong>
                                    <p>
                                        {order.customer?.address}<br />
                                        {order.customer?.city}, {order.customer?.state} - {order.customer?.pincode}
                                    </p>
                                    <span className="tracking-phone-text">
                                        Phone: +91 {order.customer?.phone || "N/A"}
                                    </span>
                                </div>
                            </div>

                            {/* Order & Payment Summary Card */}
                            <div className="tracking-card">
                                <h3 className="tracking-card-title">Order &amp; Payment Summary</h3>

                                <div className="tracking-summary-rows">
                                    <div className="tracking-summary-row">
                                        <span>Payment Method</span>
                                        <strong>{order.paymentMethod}</strong>
                                    </div>

                                    <div className="tracking-summary-row">
                                        <span>Payment Status</span>
                                        <span className={`tracking-payment-status-pill ${order.paymentStatus.toLowerCase()}`}>
                                            {order.paymentStatus}
                                        </span>
                                    </div>

                                    <div className="tracking-summary-row">
                                        <span>Delivery Method</span>
                                        <span>{order.deliveryOption}</span>
                                    </div>

                                    <hr className="tracking-divider" />

                                    <div className="tracking-summary-row">
                                        <span>Items Subtotal</span>
                                        <span>₹{(order.subtotalAmount || (order.totalAmount - order.deliveryCost)).toLocaleString("en-IN")}</span>
                                    </div>

                                    <div className="tracking-summary-row">
                                        <span>Delivery Fee</span>
                                        <span>{order.deliveryCost > 0 ? `₹${order.deliveryCost}` : "FREE"}</span>
                                    </div>

                                    {order.rewardCoinsUsed > 0 && (
                                        <div className="tracking-summary-row discount">
                                            <span>Coins Discount</span>
                                            <span>-₹{order.rewardCoinsUsed}</span>
                                        </div>
                                    )}

                                    <hr className="tracking-divider" />

                                    <div className="tracking-summary-row total">
                                        <span>Total Paid</span>
                                        <span>₹{order.totalAmount.toLocaleString("en-IN")}</span>
                                    </div>
                                </div>
                            </div>

                            {/* Available Order Actions */}
                            <div className="tracking-card">
                                <h3 className="tracking-card-title">Available Actions</h3>
                                <div className="tracking-actions-list">
                                    <button
                                        type="button"
                                        className="tracking-action-btn"
                                        onClick={handleDownloadInvoice}
                                        disabled={downloadingInvoice}
                                        title="Download verified PDF tax invoice"
                                    >
                                        {downloadingInvoice ? (
                                            <>
                                                <RefreshCw size={15} className="spin-icon" /> Downloading Tax Invoice...
                                            </>
                                        ) : (
                                            <>
                                                <Download size={15} /> Download Official Tax Invoice
                                            </>
                                        )}
                                    </button>

                                    {canCancel && (
                                        <button
                                            type="button"
                                            className="tracking-action-btn cancel"
                                            onClick={() => setShowCancelModal(true)}
                                        >
                                            <XCircle size={15} /> Cancel Order
                                        </button>
                                    )}

                                    {canReturn && (
                                        <button
                                            type="button"
                                            className="tracking-action-btn return"
                                            onClick={() => {
                                                setReturnAddress(
                                                    order.customer?.address
                                                        ? `${order.customer.address}, ${order.customer.city || ""}, ${order.customer.state || ""} - ${order.customer.pincode || ""}`
                                                        : ""
                                                );
                                                setReturnMobile(order.customer?.phone || "");
                                                setShowReturnModal(true);
                                            }}
                                        >
                                            <RotateCcw size={15} /> Request Return / Replacement
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        className="tracking-action-btn"
                                        onClick={() => setShowChatDrawer(true)}
                                    >
                                        <MessageCircle size={15} /> Chat with Delivery Support
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* LIVE SUPPORT CHAT DRAWER */}
            {showChatDrawer && (
                <div className="tracking-chat-backdrop" onClick={() => setShowChatDrawer(false)}>
                    <div className="tracking-chat-drawer" onClick={(e) => e.stopPropagation()}>
                        <div className="tracking-chat-header">
                            <div className="tracking-chat-header-title">
                                <Bot size={18} />
                                <div>
                                    <strong>ShopKart Delivery Assistant</strong>
                                    <span>Live support for Order #{orderId}</span>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="tracking-modal-close"
                                onClick={() => setShowChatDrawer(false)}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="tracking-chat-messages">
                            {chatMessages.map((msg, i) => (
                                <div
                                    key={i}
                                    className={`tracking-chat-bubble ${msg.sender === "customer" ? "customer" : "assistant"}`}
                                >
                                    <p>{msg.message}</p>
                                    <span className="tracking-chat-time">
                                        {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <form onSubmit={handleSendChatMessage} className="tracking-chat-input-bar">
                            <input
                                type="text"
                                placeholder="Ask about delivery, location, cancellation..."
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                            />
                            <button type="submit" disabled={!chatInput.trim()}>
                                <Send size={15} />
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* CANCELLATION MODAL */}
            {showCancelModal && (
                <div className="tracking-modal-backdrop" onClick={() => setShowCancelModal(false)}>
                    <div className="tracking-modal-box" onClick={(e) => e.stopPropagation()}>
                        <div className="tracking-modal-header">
                            <h3>Cancel Order #{orderId}</h3>
                            <button
                                type="button"
                                className="tracking-modal-close"
                                onClick={() => setShowCancelModal(false)}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="tracking-warning-alert">
                            <AlertCircle size={20} />
                            <div>
                                <strong>Are you sure you want to cancel?</strong>
                                <p>
                                    Cancelling will immediately stop dispatch. Any prepaid amount of <strong>₹{order.totalAmount.toLocaleString("en-IN")}</strong> will be refunded to your original payment method.
                                </p>
                            </div>
                        </div>

                        {cancelError && (
                            <div className="tracking-modal-error">{cancelError}</div>
                        )}

                        <form onSubmit={handleConfirmCancel}>
                            <div className="tracking-modal-form-group">
                                <label>Reason for Cancellation *</label>
                                <select
                                    value={cancelReason}
                                    onChange={(e) => setCancelReason(e.target.value)}
                                    required
                                >
                                    <option value="Found better price elsewhere">Found a better price elsewhere</option>
                                    <option value="Delivery time is too long">Delivery time is too long</option>
                                    <option value="Ordered wrong item or quantity">Ordered wrong item or quantity</option>
                                    <option value="Change of delivery address">Need to change delivery address</option>
                                    <option value="Change of mind">Changed my mind / No longer needed</option>
                                    <option value="Other">Other reasons</option>
                                </select>
                            </div>

                            <div className="tracking-modal-form-group">
                                <label>Additional Comments (Optional)</label>
                                <textarea
                                    rows={3}
                                    placeholder="Explain why you wish to cancel..."
                                    value={cancelComment}
                                    onChange={(e) => setCancelComment(e.target.value)}
                                ></textarea>
                            </div>

                            <div className="tracking-modal-footer">
                                <button
                                    type="button"
                                    className="tracking-btn-secondary"
                                    onClick={() => setShowCancelModal(false)}
                                >
                                    Keep Order
                                </button>
                                <button
                                    type="submit"
                                    className="tracking-btn-danger"
                                    disabled={cancelling}
                                >
                                    {cancelling ? "Processing..." : "Confirm Cancellation"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* RETURN / REPLACEMENT MODAL */}
            {showReturnModal && (
                <div className="tracking-modal-backdrop" onClick={() => setShowReturnModal(false)}>
                    <div className="tracking-modal-box" onClick={(e) => e.stopPropagation()}>
                        <div className="tracking-modal-header">
                            <h3>Request Return / Replacement &bull; #{orderId}</h3>
                            <button
                                type="button"
                                className="tracking-modal-close"
                                onClick={() => setShowReturnModal(false)}
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {returnError && (
                            <div className="tracking-modal-error">{returnError}</div>
                        )}

                        <form onSubmit={handleConfirmReturn}>
                            <div className="tracking-modal-form-group">
                                <label>Request Type</label>
                                <select
                                    value={returnType}
                                    onChange={(e) => setReturnType(e.target.value)}
                                >
                                    <option value="Return & Refund">Return &amp; Full Refund</option>
                                    <option value="Replacement">Replacement with Same Item</option>
                                </select>
                            </div>

                            <div className="tracking-modal-form-group">
                                <label>Reason *</label>
                                <select
                                    value={returnReason}
                                    onChange={(e) => setReturnReason(e.target.value)}
                                    required
                                >
                                    <option value="Product damaged or defective">Product damaged or defective</option>
                                    <option value="Wrong item received">Wrong item received</option>
                                    <option value="Item missing accessories/parts">Item missing parts or accessories</option>
                                    <option value="Product different from website description">Product different from website description</option>
                                    <option value="Quality not as expected">Quality not as expected</option>
                                    <option value="Other">Other</option>
                                </select>
                            </div>

                            <div className="tracking-modal-form-group">
                                <label>Description</label>
                                <textarea
                                    rows={3}
                                    placeholder="Please describe the issue..."
                                    value={returnDescription}
                                    onChange={(e) => setReturnDescription(e.target.value)}
                                ></textarea>
                            </div>

                            <div className="tracking-modal-form-group">
                                <label>Pickup Address *</label>
                                <input
                                    type="text"
                                    value={returnAddress}
                                    onChange={(e) => setReturnAddress(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="tracking-modal-form-group">
                                <label>Contact Mobile Number</label>
                                <input
                                    type="tel"
                                    value={returnMobile}
                                    onChange={(e) => setReturnMobile(e.target.value)}
                                />
                            </div>

                            <div className="tracking-modal-footer">
                                <button
                                    type="button"
                                    className="tracking-btn-secondary"
                                    onClick={() => setShowReturnModal(false)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="tracking-btn-primary"
                                    disabled={submittingReturn}
                                >
                                    {submittingReturn ? "Submitting..." : `Submit ${returnType}`}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Standard Footer */}
            <footer className="home-footer-wrapper">
                <button
                    type="button"
                    className="home-footer-back-to-top"
                    onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                    aria-label="Back to top"
                >
                    &uarr; Back to top
                </button>

                <div className="home-footer-inner">
                    <div className="home-footer-grid">
                        <div className="home-footer-col">
                            <h4 className="home-footer-col-title">ShopKart Experience</h4>
                            <p className="home-footer-text">
                                India&apos;s reliable, modern online shopping destination. Authentic products, lightning delivery, transparent returns, and 24/7 dedicated customer care.
                            </p>
                        </div>

                        <div className="home-footer-col">
                            <h4 className="home-footer-col-title">Orders &amp; Returns</h4>
                            <ul className="home-footer-links">
                                <li><Link to="/orders" className="home-footer-link">Order History &amp; Invoices</Link></li>
                                <li><Link to="/account" className="home-footer-link">My Account Dashboard</Link></li>
                                <li><Link to="/cart" className="home-footer-link">Shopping Cart</Link></li>
                            </ul>
                        </div>

                        <div className="home-footer-col">
                            <h4 className="home-footer-col-title">Customer Policies</h4>
                            <ul className="home-footer-links">
                                <li><span className="home-footer-link">7-Day Free Returns</span></li>
                                <li><span className="home-footer-link">Cash on Delivery Available</span></li>
                                <li><span className="home-footer-link">100% Purchase Protection</span></li>
                            </ul>
                        </div>

                        <div className="home-footer-col">
                            <h4 className="home-footer-col-title">Quick Access</h4>
                            <ul className="home-footer-links">
                                <li><Link to="/home" className="home-footer-link">ShopKart Home</Link></li>
                                <li><Link to="/notifications" className="home-footer-link">Notifications &amp; Alerts</Link></li>
                                <li><Link to="/wishlist" className="home-footer-link">Saved Wishlist</Link></li>
                            </ul>
                        </div>
                    </div>

                    <hr className="home-footer-divider" />

                    <div className="home-footer-bottom">
                        <div className="home-footer-bottom-left">
                            <p className="home-footer-copyright">
                                &copy; 2026 ShopKart. All rights reserved.
                            </p>
                            <div className="home-footer-security-badges">
                                <span className="home-footer-badge">
                                    <ShieldCheck size={13} aria-hidden="true" />
                                    <span>100% Genuine Products</span>
                                </span>
                                <span className="home-footer-badge">
                                    <Lock size={13} aria-hidden="true" />
                                    <span>256-Bit SSL Encrypted</span>
                                </span>
                            </div>
                        </div>

                        <div className="home-footer-bottom-right">
                            <p className="home-footer-tagline">
                                Designed for modern Indian shoppers
                            </p>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}

export default OrderTracking;