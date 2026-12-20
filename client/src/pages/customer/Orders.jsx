import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import {
    Package,
    Search,
    Truck,
    CheckCircle2,
    Clock,
    AlertCircle,
    XCircle,
    Download,
    Eye,
    RefreshCw,
    MapPin,
    RotateCcw,
    X,
    ExternalLink,
    ShoppingBag,
    ShieldCheck,
    Lock
} from "lucide-react";
import CustomerHeader from "./CustomerHeader";
import API_BASE_URL from "../../config/api";
import { downloadOrderInvoice, getInvoiceDirectUrl } from "../../utils/invoiceDownloader";
import { getRoleAuthToken, getSupportSocket } from "../../services/socketClient";
import "./Orders.css";
import "./HomeFooter.css";

const normalizeOrder = (order) => {
    const rawProducts = Array.isArray(order?.products)
        ? order.products
        : (Array.isArray(order?.items) ? order.items : []);

    const products = rawProducts.map((product) => ({
        ...product,
        id: product.id || product._id || product.productId || "",
        name: product.name || product.title || product.productName || "Product",
        image: product.image || product.productImage || product.imageUrl || "",
        price: Number(product.price || 0),
        quantity: Number(product.quantity || 1),
        selectedColor: product.selectedColor || product.color || "",
        selectedSize: product.selectedSize || product.size || "",
        selectedStorage: product.selectedStorage || product.storage || ""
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

function Orders() {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Filtering, searching & sorting state
    const [activeFilter, setActiveFilter] = useState("all");
    const [searchQuery, setSearchQuery] = useState("");
    const [sortBy, setSortBy] = useState("newest");

    // Modals state
    const [selectedOrderDetails, setSelectedOrderDetails] = useState(null);
    const [cancelModalOrder, setCancelModalOrder] = useState(null);
    const [cancelReason, setCancelReason] = useState("");
    const [cancelComment, setCancelComment] = useState("");
    const [cancelling, setCancelling] = useState(false);
    const [cancelError, setCancelError] = useState("");

    const [returnModalOrder, setReturnModalOrder] = useState(null);
    const [returnType, setReturnType] = useState("Return & Refund");
    const [returnReason, setReturnReason] = useState("");
    const [returnDescription, setReturnDescription] = useState("");
    const [returnAddress, setReturnAddress] = useState("");
    const [returnMobile, setReturnMobile] = useState("");
    const [submittingReturn, setSubmittingReturn] = useState(false);
    const [returnError, setReturnError] = useState("");

    // Load orders
    const fetchOrders = async () => {
        setLoading(true);
        setError("");

        let localOrdersList = [];
        try {
            const savedOrders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
            const savedUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
            const currentEmail = String(savedUser?.email || "").trim().toLowerCase();

            if (Array.isArray(savedOrders)) {
                localOrdersList = savedOrders
                    .map(normalizeOrder)
                    .filter((ord) => {
                        const ordEmail = String(
                            ord?.customer?.email || ord?.customerEmail || ord?.email || ""
                        ).trim().toLowerCase();
                        return Boolean(ord.orderId) && (currentEmail ? ordEmail === currentEmail : !ordEmail);
                    });
            }
        } catch {
            localOrdersList = [];
        }

        const token = getRoleAuthToken("customer");
        if (!token) {
            setOrders(localOrdersList);
            if (localOrdersList.length === 0) {
                setError("Please sign in to view your ShopKart order history.");
            }
            setLoading(false);
            return;
        }

        try {
            const res = await fetch(`${API_BASE_URL}/api/orders`, {
                headers: { Authorization: `Bearer ${token}` }
            });

            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data?.orders)) {
                    const apiOrders = data.orders.map(normalizeOrder);
                    const mergedMap = new Map();
                    apiOrders.forEach((o) => mergedMap.set(String(o.orderId), o));
                    localOrdersList.forEach((o) => {
                        if (!mergedMap.has(String(o.orderId))) {
                            mergedMap.set(String(o.orderId), o);
                        }
                    });

                    const finalOrders = Array.from(mergedMap.values());
                    setOrders(finalOrders);
                    localStorage.setItem("shopkartOrders", JSON.stringify(finalOrders));
                    setLoading(false);
                    return;
                }
            } else {
                const errData = await res.json().catch(() => ({}));
                setError(
                    res.status === 401
                        ? "Your session has expired. Please sign in again to load your orders."
                        : (errData.message || `Unable to load orders from server (HTTP ${res.status}).`)
                );
            }
        } catch (err) {
            console.warn("Unable to fetch orders from server, using local cache:", err);
            setError("Unable to reach ShopKart server right now. Check your connection and retry.");
        }

        setOrders(localOrdersList);
        setLoading(false);
    };

    useEffect(() => {
        const initTimer = setTimeout(() => {
            void fetchOrders();
        }, 0);
        const custSocket = getSupportSocket("customer");
        custSocket.on("orders:created", fetchOrders);
        custSocket.on("orders:updated", fetchOrders);
        window.addEventListener("shopkart-orders-updated", fetchOrders);
        window.addEventListener("shopkartAuthChanged", fetchOrders);
        window.addEventListener("focus", fetchOrders);
        return () => {
            clearTimeout(initTimer);
            custSocket.off("orders:created", fetchOrders);
            custSocket.off("orders:updated", fetchOrders);
            window.removeEventListener("shopkart-orders-updated", fetchOrders);
            window.removeEventListener("shopkartAuthChanged", fetchOrders);
            window.removeEventListener("focus", fetchOrders);
        };
    }, []);

    // Filter, search & sort pipeline
    const filteredOrders = useMemo(() => {
        let result = [...orders];

        // 1. Status Filter
        if (activeFilter === "active") {
            const activeStatuses = ["Order Placed", "Confirmed", "Processing", "Packed", "Shipped", "In Transit", "Out for Delivery"];
            result = result.filter((o) => activeStatuses.includes(o.orderStatus));
        } else if (activeFilter === "delivered") {
            result = result.filter((o) => o.orderStatus === "Delivered");
        } else if (activeFilter === "cancelled") {
            result = result.filter((o) => o.orderStatus === "Cancelled");
        }

        // 2. Search Filter
        if (searchQuery.trim()) {
            const q = searchQuery.toLowerCase().trim();
            result = result.filter((o) => {
                const matchesId = String(o.orderId).toLowerCase().includes(q);
                const matchesCustomer = String(o.customer?.name || "").toLowerCase().includes(q);
                const matchesProduct = o.products.some((p) => String(p.name).toLowerCase().includes(q));
                return matchesId || matchesCustomer || matchesProduct;
            });
        }

        // 3. Sorting
        result.sort((a, b) => {
            if (sortBy === "oldest") {
                return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
            }
            if (sortBy === "amount-high") {
                return b.totalAmount - a.totalAmount;
            }
            if (sortBy === "amount-low") {
                return a.totalAmount - b.totalAmount;
            }
            // Default: newest first
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });

        return result;
    }, [orders, activeFilter, searchQuery, sortBy]);

    // Counts for filter pills
    const counts = useMemo(() => {
        const activeStatuses = ["Order Placed", "Confirmed", "Processing", "Packed", "Shipped", "In Transit", "Out for Delivery"];
        return {
            all: orders.length,
            active: orders.filter((o) => activeStatuses.includes(o.orderStatus)).length,
            delivered: orders.filter((o) => o.orderStatus === "Delivered").length,
            cancelled: orders.filter((o) => o.orderStatus === "Cancelled").length
        };
    }, [orders]);

    // Handle Escape key to close modals
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                if (selectedOrderDetails) setSelectedOrderDetails(null);
                if (cancelModalOrder) setCancelModalOrder(null);
                if (returnModalOrder) setReturnModalOrder(null);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [selectedOrderDetails, cancelModalOrder, returnModalOrder]);

    // Format helpers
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

    const getStatusClass = (status) => {
        return String(status || "").toLowerCase().replace(/\s+/g, "-");
    };

    // Invoice download state & universal downloader
    const [downloadingInvoiceId, setDownloadingInvoiceId] = useState(null);
    const [invoiceFeedback, setInvoiceFeedback] = useState(null);

    const handleDownloadInvoice = async (order) => {
        const targetId = order?.orderId || order?.id || order?._id;
        if (!targetId) {
            setInvoiceFeedback({ type: "error", message: "This order does not have a valid Order ID." });
            return;
        }

        if (downloadingInvoiceId) return; // Prevent duplicate rapid clicks
        setDownloadingInvoiceId(targetId);
        setInvoiceFeedback(null);

        const result = await downloadOrderInvoice({ orderId: targetId });
        if (result.success) {
            setInvoiceFeedback({
                type: "success",
                message: `Tax invoice for order #${targetId} downloaded successfully.`,
                orderId: targetId,
            });
            setTimeout(() => setInvoiceFeedback((prev) => (prev?.orderId === targetId ? null : prev)), 5000);
        } else {
            const directUrl = getInvoiceDirectUrl(targetId);
            setInvoiceFeedback({
                type: "error",
                message: result.message || "Failed to download tax invoice.",
                orderId: targetId,
                directUrl,
            });
        }
        setDownloadingInvoiceId(null);
    };

    // Cancellation Handler
    const handleOpenCancelModal = (order) => {
        setCancelModalOrder(order);
        setCancelReason("Found better price elsewhere");
        setCancelComment("");
        setCancelError("");
    };

    const handleConfirmCancel = async (e) => {
        e.preventDefault();
        if (!cancelModalOrder) return;

        setCancelling(true);
        setCancelError("");

        const targetId = cancelModalOrder.orderId || cancelModalOrder.id || cancelModalOrder._id;
        const token = localStorage.getItem("shopkartToken");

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
                    setCancelError(data.message || "Unable to cancel order.");
                    setCancelling(false);
                    return;
                }
            } catch (err) {
                console.warn("Backend cancel call failed:", err);
                setCancelError("Unable to reach server while cancelling order. Please try again.");
                setCancelling(false);
                return;
            }
        }

        // Update local orders state and localStorage
        const updatedOrders = orders.map((o) => {
            if (String(o.orderId) === String(targetId)) {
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

        setOrders(updatedOrders);
        localStorage.setItem("shopkartOrders", JSON.stringify(updatedOrders));
        window.dispatchEvent(new Event("shopkart-orders-updated"));

        setCancelling(false);
        setCancelModalOrder(null);
        alert(`Order #${targetId} has been successfully cancelled.`);
    };

    // Return & Replacement Modal Handlers
    const handleOpenReturnModal = (order) => {
        setReturnModalOrder(order);
        setReturnType("Return & Refund");
        setReturnReason("Product damaged or defective");
        setReturnDescription("");
        setReturnAddress(
            order.customer?.address
                ? `${order.customer.address}, ${order.customer.city || ""}, ${order.customer.state || ""} - ${order.customer.pincode || ""}`
                : ""
        );
        setReturnMobile(order.customer?.phone || "");
        setReturnError("");
    };

    const handleConfirmReturn = async (e) => {
        e.preventDefault();
        if (!returnModalOrder) return;

        if (!returnAddress.trim()) {
            setReturnError("Please specify the pickup address.");
            return;
        }

        setSubmittingReturn(true);
        setReturnError("");

        const targetId = returnModalOrder.orderId || returnModalOrder.id || returnModalOrder._id;
        const token = localStorage.getItem("shopkartToken");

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
                console.warn("Backend return request fallback to local storage:", err);
            }
        }

        // Store request in localStorage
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
        setReturnModalOrder(null);
        alert(`Your ${returnType} request (#${requestId}) has been submitted. Our pickup executive will verify the product.`);
    };

    return (
        <div className="orders-page">
            <CustomerHeader active="orders" />

            <div className="orders-container">
                {/* Header */}
                <div className="orders-page-header">
                    <div className="orders-page-header-text">
                        <h1>My Orders &amp; Returns</h1>
                        <p>Track shipments, review purchases, download official invoices, and manage order requests.</p>
                    </div>

                    <div className="orders-header-action">
                        <Link to="/search" className="order-btn-secondary">
                            <ShoppingBag size={15} /> Continue Shopping
                        </Link>
                    </div>
                </div>

                {/* Invoice feedback notification */}
                {invoiceFeedback && (
                    <div
                        className={`invoice-feedback-banner ${invoiceFeedback.type === "error" ? "invoice-feedback-error" : "invoice-feedback-success"}`}
                        style={{
                            margin: "0 0 16px 0",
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

                {/* Filter and Search Toolbar */}
                <div className="orders-toolbar">
                    <div className="orders-filter-tabs" role="tablist">
                        <button
                            type="button"
                            className={`orders-filter-tab ${activeFilter === "all" ? "active" : ""}`}
                            onClick={() => setActiveFilter("all")}
                        >
                            All Orders <span className="orders-tab-count">{counts.all}</span>
                        </button>

                        <button
                            type="button"
                            className={`orders-filter-tab ${activeFilter === "active" ? "active" : ""}`}
                            onClick={() => setActiveFilter("active")}
                        >
                            <Truck size={13} /> Active &amp; Dispatched <span className="orders-tab-count">{counts.active}</span>
                        </button>

                        <button
                            type="button"
                            className={`orders-filter-tab ${activeFilter === "delivered" ? "active" : ""}`}
                            onClick={() => setActiveFilter("delivered")}
                        >
                            <CheckCircle2 size={13} /> Delivered <span className="orders-tab-count">{counts.delivered}</span>
                        </button>

                        <button
                            type="button"
                            className={`orders-filter-tab ${activeFilter === "cancelled" ? "active" : ""}`}
                            onClick={() => setActiveFilter("cancelled")}
                        >
                            <XCircle size={13} /> Cancelled <span className="orders-tab-count">{counts.cancelled}</span>
                        </button>
                    </div>

                    <div className="orders-search-and-sort">
                        <div className="orders-search-box">
                            <Search size={16} className="orders-search-icon" />
                            <input
                                type="text"
                                className="orders-search-input"
                                placeholder="Search by Order ID or Product Name..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                aria-label="Search orders by Order ID or Product Name"
                            />
                        </div>

                        <div className="orders-sort-box">
                            <label htmlFor="orders-sort-select" className="orders-sort-label">Sort By:</label>
                            <select
                                id="orders-sort-select"
                                className="orders-sort-select"
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                aria-label="Sort orders by date or amount"
                            >
                                <option value="newest">Newest Orders First</option>
                                <option value="oldest">Oldest Orders First</option>
                                <option value="amount-high">Total: High to Low</option>
                                <option value="amount-low">Total: Low to High</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Orders Error Banner */}
                {error && (
                    <div
                        style={{
                            marginBottom: "16px",
                            padding: "12px 16px",
                            borderRadius: "10px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: "12px",
                            background: "#fef2f2",
                            border: "1px solid #fecaca",
                            color: "#991b1b",
                            fontSize: "14px",
                        }}
                    >
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <AlertCircle size={18} />
                            <span>{error}</span>
                        </div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <button
                                type="button"
                                className="order-btn-secondary"
                                style={{ padding: "6px 12px", fontSize: "13px" }}
                                onClick={fetchOrders}
                            >
                                Retry
                            </button>
                            {error.toLowerCase().includes("sign in") && (
                                <Link to="/login" className="order-btn-primary" style={{ padding: "6px 12px", fontSize: "13px" }}>
                                    Sign In
                                </Link>
                            )}
                        </div>
                    </div>
                )}

                {/* Orders Content */}
                {loading ? (
                    <div className="orders-loading-state">
                        <RefreshCw size={28} className="spin-icon" />
                        <p>Loading your orders from ShopKart...</p>
                    </div>
                ) : filteredOrders.length === 0 ? (
                    <div className="orders-empty-card">
                        <div className="orders-empty-icon-wrap">
                            <Package size={32} />
                        </div>
                        <h3>
                            {searchQuery.trim()
                                ? `No orders matching "${searchQuery}"`
                                : activeFilter !== "all"
                                    ? `No ${activeFilter} orders found`
                                    : "You haven't placed any orders yet"}
                        </h3>
                        <p>
                            {searchQuery.trim() || activeFilter !== "all"
                                ? "Try adjusting your search query or switching to another filter tab above."
                                : "Explore our catalog of electronics, fashion, lifestyle, and home products with lightning delivery."}
                        </p>
                        <Link to="/search" className="order-btn-primary">
                            Explore Products
                        </Link>
                    </div>
                ) : (
                    <div className="orders-list-wrapper">
                        <div className="orders-count-indicator">
                            Showing <strong>{filteredOrders.length}</strong> of <strong>{orders.length}</strong> total orders
                        </div>

                        {filteredOrders.map((ord) => {
                            const orderId = ord.orderId || ord.id || ord._id;
                            const status = ord.orderStatus || "Order Placed";
                            const statusClass = getStatusClass(status);
                            const canCancel = ["Order Placed", "Confirmed", "Processing", "Packed"].includes(status);
                            const canReturn = status === "Delivered";

                            return (
                                <article key={orderId} className="order-card-container">
                                    {/* Top Bar */}
                                    <div className="order-card-top-bar">
                                        <div className="order-top-meta-group">
                                            <div className="order-top-meta-col">
                                                <span className="order-meta-title">ORDER ID</span>
                                                <span className="order-meta-data">#{orderId}</span>
                                            </div>

                                            <div className="order-top-meta-col">
                                                <span className="order-meta-title">ORDER PLACED</span>
                                                <span className="order-meta-data">{formatDate(ord.createdAt)}</span>
                                            </div>

                                            <div className="order-top-meta-col">
                                                <span className="order-meta-title">TOTAL AMOUNT</span>
                                                <span className="order-meta-data price">₹{ord.totalAmount.toLocaleString("en-IN")}</span>
                                            </div>

                                            <div className="order-top-meta-col">
                                                <span className="order-meta-title">PAYMENT</span>
                                                <span className="order-meta-data">
                                                    {ord.paymentMethod} &bull; <small style={{ color: ord.paymentStatus === "Paid" ? "#059669" : "#d97706" }}>{ord.paymentStatus}</small>
                                                </span>
                                            </div>
                                        </div>

                                        <div className="order-status-badge-wrap">
                                            <span className={`order-status-badge ${statusClass}`}>
                                                {status === "Delivered" && <CheckCircle2 size={13} />}
                                                {status === "Cancelled" && <XCircle size={13} />}
                                                {["Shipped", "In Transit", "Out for Delivery"].includes(status) && <Truck size={13} />}
                                                {["Order Placed", "Confirmed", "Processing", "Packed"].includes(status) && <Clock size={13} />}
                                                {status}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Products list */}
                                    <div className="order-card-items-list">
                                        {ord.products.map((p, idx) => (
                                            <div key={idx} className="order-product-row">
                                                <div className="order-product-thumb-wrapper">
                                                    {p.image ? (
                                                        <img src={p.image} alt={p.name} className="order-product-thumb" />
                                                    ) : (
                                                        <Package size={24} className="order-product-placeholder-icon" />
                                                    )}
                                                </div>

                                                <div className="order-product-info-col">
                                                    <h4 className="order-product-title">
                                                        {p.id ? (
                                                            <Link to={`/product/${p.id}`}>{p.name}</Link>
                                                        ) : (
                                                            p.name
                                                        )}
                                                    </h4>

                                                    {(p.selectedColor || p.selectedSize || p.selectedStorage) && (
                                                        <div className="order-product-variants">
                                                            {p.selectedColor && (
                                                                <span className="order-variant-pill">Color: {p.selectedColor}</span>
                                                            )}
                                                            {p.selectedSize && (
                                                                <span className="order-variant-pill">Size: {p.selectedSize}</span>
                                                            )}
                                                            {p.selectedStorage && (
                                                                <span className="order-variant-pill">Storage: {p.selectedStorage}</span>
                                                            )}
                                                        </div>
                                                    )}

                                                    <span className="order-product-subtext">
                                                        Qty: <strong>{p.quantity}</strong> &bull; Unit Price: <strong>₹{p.price.toLocaleString("en-IN")}</strong>
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Destination snippet */}
                                    {ord.customer?.city && (
                                        <div className="order-card-destination">
                                            <MapPin size={14} />
                                            <span>
                                                Shipping to: <strong>{ord.customer.name || "Customer"}</strong>, {ord.customer.city}, {ord.customer.state} - {ord.customer.pincode}
                                            </span>
                                        </div>
                                    )}

                                    {/* Action Footer */}
                                    <div className="order-card-footer">
                                        <div className="order-footer-left-actions">
                                            <button
                                                type="button"
                                                className="order-btn-secondary"
                                                onClick={() => setSelectedOrderDetails(ord)}
                                                title="View complete order breakdown and address"
                                            >
                                                <Eye size={14} /> View Details
                                            </button>

                                            <button
                                                type="button"
                                                className="order-btn-secondary"
                                                onClick={() => handleDownloadInvoice(ord)}
                                                disabled={downloadingInvoiceId === ord.orderId}
                                                title="Download verified PDF tax invoice"
                                            >
                                                {downloadingInvoiceId === ord.orderId ? (
                                                    <>
                                                        <RefreshCw size={14} className="spin-icon" /> Downloading...
                                                    </>
                                                ) : (
                                                    <>
                                                        <Download size={14} /> Tax Invoice
                                                    </>
                                                )}
                                            </button>

                                            {canCancel && (
                                                <button
                                                    type="button"
                                                    className="order-btn-cancel"
                                                    onClick={() => handleOpenCancelModal(ord)}
                                                    title="Cancel this order before dispatch"
                                                >
                                                    <XCircle size={14} /> Cancel Order
                                                </button>
                                            )}

                                            {canReturn && (
                                                <button
                                                    type="button"
                                                    className="order-btn-secondary"
                                                    onClick={() => handleOpenReturnModal(ord)}
                                                    title="Request return or replacement"
                                                >
                                                    <RotateCcw size={14} /> Return / Replace
                                                </button>
                                            )}
                                        </div>

                                        <div className="order-footer-right-actions">
                                            <Link
                                                to={`/track-order/${orderId}`}
                                                className="order-btn-primary"
                                                title="Open live shipment tracking"
                                            >
                                                <Truck size={14} /> Track Shipment
                                            </Link>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* ORDER DETAILS MODAL */}
            {selectedOrderDetails && (
                <div className="order-modal-backdrop" onClick={() => setSelectedOrderDetails(null)}>
                    <div className="order-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="order-details-title">
                        <div className="order-modal-header">
                            <div>
                                <h3 id="order-details-title">Order Details &bull; #{selectedOrderDetails.orderId}</h3>
                                <span style={{ fontSize: "12px", color: "#64748b" }}>
                                    Placed on {formatDate(selectedOrderDetails.createdAt)}
                                </span>
                            </div>
                            <button
                                type="button"
                                className="order-modal-close"
                                onClick={() => setSelectedOrderDetails(null)}
                                aria-label="Close order details modal"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="order-details-grid">
                            <div className="order-details-card">
                                <h4 className="order-details-card-title">
                                    <MapPin size={14} /> Delivery Address
                                </h4>
                                <p className="order-details-text">
                                    <strong>{selectedOrderDetails.customer?.name}</strong><br />
                                    {selectedOrderDetails.customer?.address}<br />
                                    {selectedOrderDetails.customer?.city}, {selectedOrderDetails.customer?.state} - {selectedOrderDetails.customer?.pincode}<br />
                                    Phone: +91 {selectedOrderDetails.customer?.phone}
                                </p>
                            </div>

                            <div className="order-details-card">
                                <h4 className="order-details-card-title">
                                    <Truck size={14} /> Shipping &amp; Payment
                                </h4>
                                <p className="order-details-text">
                                    Status: <strong className={`order-status-badge ${getStatusClass(selectedOrderDetails.orderStatus)}`} style={{ display: "inline-block", padding: "2px 8px" }}>{selectedOrderDetails.orderStatus}</strong><br />
                                    Method: <strong>{selectedOrderDetails.deliveryOption}</strong><br />
                                    Payment: <strong>{selectedOrderDetails.paymentMethod}</strong> ({selectedOrderDetails.paymentStatus})
                                </p>
                            </div>
                        </div>

                        <h4 style={{ margin: "16px 0 10px", fontSize: "14px", fontWeight: "700" }}>Items Purchased</h4>
                        <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "16px" }}>
                            {selectedOrderDetails.products.map((item, idx) => (
                                <div key={idx} style={{ display: "flex", alignItems: "center", gap: "12px", padding: "8px 0", borderBottom: "1px solid #f1f5f9" }}>
                                    {item.image && (
                                        <img src={item.image} alt={item.name} style={{ width: "42px", height: "42px", borderRadius: "6px", objectFit: "cover", border: "1px solid #e2e8f0" }} />
                                    )}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <strong style={{ display: "block", fontSize: "13.5px", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.name}</strong>
                                        <span style={{ fontSize: "12px", color: "#64748b" }}>Qty: {item.quantity} &bull; ₹{item.price.toLocaleString("en-IN")} each</span>
                                    </div>
                                    <strong style={{ fontSize: "14px" }}>₹{(item.price * item.quantity).toLocaleString("en-IN")}</strong>
                                </div>
                            ))}
                        </div>

                        {/* Price Breakdown */}
                        <table className="order-price-breakdown-table">
                            <tbody>
                                <tr>
                                    <td>Items Subtotal</td>
                                    <td className="amount">₹{(selectedOrderDetails.subtotalAmount || (selectedOrderDetails.totalAmount - selectedOrderDetails.deliveryCost)).toLocaleString("en-IN")}</td>
                                </tr>
                                <tr>
                                    <td>Delivery Charges</td>
                                    <td className="amount">{selectedOrderDetails.deliveryCost > 0 ? `₹${selectedOrderDetails.deliveryCost}` : "FREE"}</td>
                                </tr>
                                {selectedOrderDetails.rewardCoinsUsed > 0 && (
                                    <tr>
                                        <td>ShopKart Coins Discount</td>
                                        <td className="amount" style={{ color: "#059669" }}>-₹{selectedOrderDetails.rewardCoinsUsed}</td>
                                    </tr>
                                )}
                                <tr className="total-row">
                                    <td>Grand Total</td>
                                    <td className="amount">₹{selectedOrderDetails.totalAmount.toLocaleString("en-IN")}</td>
                                </tr>
                            </tbody>
                        </table>

                        <div className="modal-form-actions">
                            <button
                                type="button"
                                className="order-btn-secondary"
                                onClick={() => handleDownloadInvoice(selectedOrderDetails)}
                                disabled={downloadingInvoiceId === selectedOrderDetails.orderId}
                                title="Download verified PDF tax invoice"
                            >
                                {downloadingInvoiceId === selectedOrderDetails.orderId ? (
                                    <>
                                        <RefreshCw size={14} className="spin-icon" /> Downloading...
                                    </>
                                ) : (
                                    <>
                                        <Download size={14} /> Download Tax Invoice
                                    </>
                                )}
                            </button>
                            <Link
                                to={`/track-order/${selectedOrderDetails.orderId}`}
                                className="order-btn-primary"
                            >
                                <Truck size={14} /> Track Live Shipment
                            </Link>
                        </div>
                    </div>
                </div>
            )}

            {/* CANCELLATION MODAL */}
            {cancelModalOrder && (
                <div className="order-modal-backdrop" onClick={() => setCancelModalOrder(null)}>
                    <div className="order-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="order-cancel-title">
                        <div className="order-modal-header">
                            <h3 id="order-cancel-title">Cancel Order #{cancelModalOrder.orderId}</h3>
                            <button
                                type="button"
                                className="order-modal-close"
                                onClick={() => setCancelModalOrder(null)}
                                aria-label="Close cancellation dialog"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <div className="cancellation-warning-box">
                            <AlertCircle size={20} />
                            <div>
                                <strong>Important Cancellation Notice</strong>
                                <p style={{ margin: "4px 0 0" }}>
                                    Cancelling this order will stop fulfilment immediately. If you have already paid online via UPI or Card, your refund of <strong>₹{cancelModalOrder.totalAmount.toLocaleString("en-IN")}</strong> will be refunded to your original payment source.
                                </p>
                            </div>
                        </div>

                        {cancelError && (
                            <div style={{ padding: "10px 14px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", color: "#991b1b", fontSize: "13px", marginBottom: "14px" }}>
                                {cancelError}
                            </div>
                        )}

                        <form onSubmit={handleConfirmCancel}>
                            <div className="modal-form-group">
                                <label>Reason for Cancellation *</label>
                                <select
                                    className="modal-form-select"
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

                            <div className="modal-form-group">
                                <label>Additional Comments (Optional)</label>
                                <textarea
                                    className="modal-form-textarea"
                                    rows={3}
                                    placeholder="Tell us more about why you are cancelling..."
                                    value={cancelComment}
                                    onChange={(e) => setCancelComment(e.target.value)}
                                ></textarea>
                            </div>

                            <div className="modal-form-actions">
                                <button
                                    type="button"
                                    className="order-btn-secondary"
                                    onClick={() => setCancelModalOrder(null)}
                                >
                                    Keep Order
                                </button>
                                <button
                                    type="submit"
                                    className="order-btn-cancel"
                                    disabled={cancelling}
                                >
                                    {cancelling ? "Processing Cancellation..." : "Confirm Cancellation"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* RETURN / REPLACEMENT MODAL */}
            {returnModalOrder && (
                <div className="order-modal-backdrop" onClick={() => setReturnModalOrder(null)}>
                    <div className="order-modal-box" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="order-return-title">
                        <div className="order-modal-header">
                            <h3 id="order-return-title">Request Return / Replacement &bull; #{returnModalOrder.orderId}</h3>
                            <button
                                type="button"
                                className="order-modal-close"
                                onClick={() => setReturnModalOrder(null)}
                                aria-label="Close return dialog"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {returnError && (
                            <div style={{ padding: "10px 14px", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: "8px", color: "#991b1b", fontSize: "13px", marginBottom: "14px" }}>
                                {returnError}
                            </div>
                        )}

                        <form onSubmit={handleConfirmReturn}>
                            <div className="modal-form-group">
                                <label>Resolution Type</label>
                                <select
                                    className="modal-form-select"
                                    value={returnType}
                                    onChange={(e) => setReturnType(e.target.value)}
                                >
                                    <option value="Return & Refund">Return &amp; Full Refund</option>
                                    <option value="Replacement">Replacement with Same Item</option>
                                </select>
                            </div>

                            <div className="modal-form-group">
                                <label>Reason for Request *</label>
                                <select
                                    className="modal-form-select"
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

                            <div className="modal-form-group">
                                <label>Details &amp; Defect Description</label>
                                <textarea
                                    className="modal-form-textarea"
                                    rows={3}
                                    placeholder="Please describe the issue..."
                                    value={returnDescription}
                                    onChange={(e) => setReturnDescription(e.target.value)}
                                ></textarea>
                            </div>

                            <div className="modal-form-group">
                                <label>Pickup Address *</label>
                                <input
                                    type="text"
                                    className="modal-form-input"
                                    value={returnAddress}
                                    onChange={(e) => setReturnAddress(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="modal-form-group">
                                <label>Contact Mobile Number</label>
                                <input
                                    type="tel"
                                    className="modal-form-input"
                                    value={returnMobile}
                                    onChange={(e) => setReturnMobile(e.target.value)}
                                />
                            </div>

                            <div className="modal-form-actions">
                                <button
                                    type="button"
                                    className="order-btn-secondary"
                                    onClick={() => setReturnModalOrder(null)}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="order-btn-primary"
                                    disabled={submittingReturn}
                                >
                                    {submittingReturn ? "Submitting..." : `Submit ${returnType} Request`}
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

export default Orders;