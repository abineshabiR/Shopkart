import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
    CheckCircle2,
    Truck,
    Package,
    ShoppingBag,
    FileDown,
    Copy,
    Check,
    AlertCircle,
    Calendar,
    CreditCard,
    Banknote,
    MapPin,
    ShieldCheck,
    Sparkles,
    Loader2,
    FlaskConical,
    Clock,
    Lock,
} from "lucide-react";

import CustomerHeader from "./CustomerHeader";
import API_BASE_URL from "../../config/api";
import { downloadOrderInvoice } from "../../utils/invoiceDownloader";
import { getProductImage } from "../../utils/customerProductImages";
import { getRoleAuthToken } from "../../services/socketClient";

import "./OrderSuccess.css";
import "./HomeFooter.css";

export default function OrderSuccess() {
    const { orderId } = useParams();

    const [order, setOrder] = useState(null);
    const [rewardCoins, setRewardCoins] = useState(0);
    const [loading, setLoading] = useState(true);
    const [downloadingInvoice, setDownloadingInvoice] = useState(false);
    const [invoiceError, setInvoiceError] = useState("");
    const [copiedId, setCopiedId] = useState(false);

    /* =========================================================
       LOAD ORDER (API FIRST WITH LOCAL FALLBACK)
    ========================================================= */
    useEffect(() => {
        let isMounted = true;
        const token = getRoleAuthToken("customer");

        const fetchServerOrder = async () => {
            if (token && orderId) {
                if (isMounted) setLoading(true);
                try {
                    const res = await fetch(`${API_BASE_URL}/api/orders/${encodeURIComponent(orderId)}`, {
                        headers: { Authorization: `Bearer ${token}` }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        if (data?.order && isMounted) {
                            setOrder(data.order);
                            setLoading(false);
                            return true;
                        }
                    }
                } catch (err) {
                    console.warn("OrderSuccess API load fallback:", err);
                }
            }
            return false;
        };

        fetchServerOrder().then((foundOnServer) => {
            if (foundOnServer || !isMounted) return;

            try {
                const savedUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
                const currentEmail = String(savedUser?.email || "").trim().toLowerCase();
                const orders = JSON.parse(
                    localStorage.getItem("shopkartOrders") || "[]"
                );

                const foundOrder = Array.isArray(orders)
                    ? orders.find((item) => {
                        const idMatches =
                            String(item.orderId || "") === String(orderId) ||
                            String(item.id || "") === String(orderId) ||
                            String(item._id || "") === String(orderId);
                        if (!idMatches) return false;
                        const ordEmail = String(item?.customer?.email || item?.customerEmail || item?.email || "").trim().toLowerCase();
                        return currentEmail ? ordEmail === currentEmail : !ordEmail;
                    })
                    : null;

                if (isMounted) {
                    setOrder(foundOrder);
                    setLoading(false);
                }
            } catch {
                if (isMounted) {
                    setOrder(null);
                    setLoading(false);
                }
            }
        });

        // Load reward balance (account-scoped)
        try {
            const savedUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
            const currentEmail = String(savedUser?.email || "").trim().toLowerCase();
            const coinsKey = currentEmail
                ? `shopkartRewardCoins_${encodeURIComponent(currentEmail)}`
                : "shopkartRewardCoins";
            const coins = Number(localStorage.getItem(coinsKey) || 0);
            setRewardCoins(Number.isFinite(coins) ? coins : 0);
        } catch {
            setRewardCoins(0);
        }

        return () => {
            isMounted = false;
        };
    }, [orderId]);

    /* =========================================================
    /* =========================================================
       INVOICE DOWNLOAD (GENUINE BACKEND PDF STREAM)
    ========================================================= */
    const handleDownloadInvoice = async () => {
        if (!order) return;
        const targetId = order.orderId || order.id || orderId;
        if (!targetId) return;

        setDownloadingInvoice(true);
        setInvoiceError("");

        const result = await downloadOrderInvoice({ orderId: targetId });
        if (!result.success) {
            setInvoiceError(result.message || "Failed to download tax invoice. Please try again.");
        }
        setDownloadingInvoice(false);
    };

    /* =========================================================
       COPY ORDER ID
    ========================================================= */
    const handleCopyOrderId = () => {
        const idToCopy = order?.orderId || orderId;
        if (!idToCopy) return;
        navigator.clipboard?.writeText(idToCopy).then(() => {
            setCopiedId(true);
            setTimeout(() => setCopiedId(false), 2000);
        });
    };

    /* =========================================================
       LOADING STATE
    ========================================================= */
    if (loading) {
        return (
            <div className="order-confirmation-page">
                <CustomerHeader active="orders" />
                <main className="order-confirmation-container">
                    <div className="confirmation-hero-card" style={{ padding: "60px 24px" }}>
                        <div className="confirmation-badge-icon">
                            <Loader2 size={36} className="spin-icon" />
                        </div>
                        <h2>Retrieving Order Details...</h2>
                        <p className="confirmation-subtitle">
                            Please wait while we fetch your official confirmation and invoice details.
                        </p>
                    </div>
                </main>
                <OrderSuccessFooter />
            </div>
        );
    }

    /* =========================================================
       ORDER NOT FOUND / ERROR STATE
    ========================================================= */
    if (!order) {
        return (
            <div className="order-confirmation-page">
                <CustomerHeader active="orders" />
                <main className="order-confirmation-container">
                    <div className="order-error-card">
                        <div className="order-error-icon">
                            <AlertCircle size={36} />
                        </div>
                        <h2>Order Not Found</h2>
                        <p>
                            We could not locate an active order with reference <strong>#{orderId}</strong>.
                            If you recently placed this order, please check your Order History or verify your credentials.
                        </p>
                        <div className="order-error-actions">
                            <Link to="/orders" className="confirmation-action-btn primary">
                                <Package size={16} />
                                <span>View My Orders</span>
                            </Link>
                            <Link to="/home" className="confirmation-action-btn secondary">
                                <ShoppingBag size={16} />
                                <span>Return to Store</span>
                            </Link>
                        </div>
                    </div>
                </main>
                <OrderSuccessFooter />
            </div>
        );
    }

    /* =========================================================
       FORMATTED ORDER FIELDS
    ========================================================= */
    const isCOD = order.paymentMethod === "cod";
    const paymentTitle = isCOD
        ? "Cash on Delivery"
        : order.paymentMethod === "upi"
        ? "UPI Payment"
        : order.paymentMethod === "card"
        ? "Credit / Debit Card"
        : (order.paymentMethod || "Prepaid");

    const paymentStatusText = isCOD
        ? "Pending (Payment due on delivery)"
        : (order.paymentStatus || "Paid");

    const isSimulated = !isCOD && (order.paymentMethod === "upi" || order.paymentMethod === "card");

    const orderDateFormatted = order.createdAt
        ? new Date(order.createdAt).toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        })
        : "Just now";

    const products = Array.isArray(order.products) ? order.products : [];
    const totalItems = products.reduce((acc, p) => acc + (Number(p.quantity) || 1), 0);
    const subtotal = Number(order.subtotalAmount || order.totalAmount || 0);
    const deliveryCost = Number(order.deliveryCost || 0);
    const couponDiscount = Number(order.couponDiscount || order.discount || 0);
    const coinsUsed = Number(order.rewardCoinsUsed || 0);
    const coinsEarned = Number(order.rewardCoinsEarned || Math.floor((order.totalAmount || 0) / 100));
    const grandTotal = Number(order.totalAmount || 0);

    return (
        <div className="order-confirmation-page">
            <CustomerHeader active="orders" />

            <main className="order-confirmation-container">
                {/* HERO CONFIRMATION CARD */}
                <div className="confirmation-hero-card">
                    <div className="confirmation-badge-icon">
                        <CheckCircle2 size={40} />
                    </div>

                    <h1>Order Confirmed!</h1>
                    <p className="confirmation-subtitle">
                        Thank you for your order, <strong>{order.customer?.name || "Customer"}</strong>!
                        {isCOD
                            ? " Your order has been placed successfully and will be delivered to your doorstep. Payment is due upon delivery."
                            : " Your payment has been received and your items are being prepared for dispatch."}
                    </p>

                    {/* Simulation Demo Pill */}
                    {isSimulated && (
                        <div className="confirmation-simulation-badge">
                            <FlaskConical size={14} />
                            <span>Simulated Demo Payment — Order saved safely in database for demonstration.</span>
                        </div>
                    )}

                    {/* KEY METADATA PILL BAR */}
                    <div className="order-key-meta-bar">
                        <div className="order-id-chip">
                            <span>Order Number:</span>
                            <code>#{order.orderId || orderId}</code>
                            <button
                                type="button"
                                className="copy-order-btn"
                                onClick={handleCopyOrderId}
                                title="Copy order number"
                            >
                                {copiedId ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                                <span>{copiedId ? "Copied" : "Copy"}</span>
                            </button>
                        </div>

                        <span className="meta-divider">|</span>

                        <div className="meta-item">
                            <Calendar size={14} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
                            <span>{orderDateFormatted}</span>
                        </div>

                        <span className="meta-divider">|</span>

                        <div className="order-status-pill">
                            <Package size={13} />
                            <span>{order.orderStatus || "Order Placed"}</span>
                        </div>

                        <span className="meta-divider">|</span>

                        <div className={`payment-status-pill ${isCOD ? "pending" : "paid"}`}>
                            {isCOD ? <Clock size={13} /> : <CheckCircle2 size={13} />}
                            <span>{isCOD ? "Due on Delivery" : "Paid"}</span>
                        </div>
                    </div>
                </div>

                {/* DETAILS GRID (SHIPPING, DELIVERY, PAYMENT) */}
                <div className="confirmation-details-grid">
                    {/* Shipping Address Card */}
                    <div className="confirmation-card">
                        <div className="confirmation-card-header">
                            <h3 className="confirmation-card-title">
                                <MapPin size={16} />
                                <span>Shipping Address</span>
                            </h3>
                        </div>
                        <div className="confirmation-card-body">
                            <div className="customer-name">{order.customer?.name || "Customer"}</div>
                            <div>{order.customer?.address || "Address not provided"}</div>
                            <div>
                                {order.customer?.city || ""}
                                {order.customer?.state ? `, ${order.customer.state}` : ""}
                                {order.customer?.pincode ? ` - ${order.customer.pincode}` : ""}
                            </div>
                            <div className="contact-row">
                                <div><strong>Phone:</strong> +91 {order.customer?.phone || "Not specified"}</div>
                                {order.customer?.email && (
                                    <div><strong>Email:</strong> {order.customer.email}</div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Delivery & Payment Method Card */}
                    <div className="confirmation-card">
                        <div className="confirmation-card-header">
                            <h3 className="confirmation-card-title">
                                {isCOD ? <Banknote size={16} /> : <CreditCard size={16} />}
                                <span>Delivery &amp; Payment</span>
                            </h3>
                        </div>
                        <div className="confirmation-card-body">
                            <div>
                                <strong>Delivery Option:</strong>{" "}
                                {order.deliveryOption || "Standard Delivery (3-5 business days)"}
                            </div>
                            <div>
                                <strong>Payment Method:</strong> {paymentTitle}
                            </div>
                            <div>
                                <strong>Payment Status:</strong>{" "}
                                <span style={{ color: isCOD ? "#b45309" : "#16a34a", fontWeight: "700" }}>
                                    {paymentStatusText}
                                </span>
                            </div>

                            <div className="contact-row">
                                <div>
                                    <strong>Tracking ID:</strong>{" "}
                                    <span style={{ fontFamily: "monospace", color: "var(--primary, #2563eb)" }}>
                                        {order.trackingId || "Generated upon dispatch"}
                                    </span>
                                </div>
                                <Link
                                    to={`/track-order/${order.orderId || orderId}`}
                                    className="shipment-tracking-link"
                                >
                                    <Truck size={14} />
                                    <span>Track Live Package Status &rarr;</span>
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>

                {/* PURCHASED PRODUCTS LIST */}
                <div className="confirmation-products-card">
                    <div className="confirmation-products-header">
                        <h3>
                            <Package size={17} />
                            <span>Ordered Items</span>
                        </h3>
                        <span className="items-count-badge">{totalItems} {totalItems === 1 ? "Item" : "Items"}</span>
                    </div>

                    <div className="products-list">
                        {products.map((item, index) => {
                            const unitPrice = Number(item.price || 0);
                            const qty = Number(item.quantity || 1);
                            const linePrice = unitPrice * qty;

                            return (
                                <div key={item.id || item._id || item.productId || index} className="product-row-item">
                                    <div className="product-thumb-wrap">
                                        <img
                                            src={getProductImage(item)}
                                            alt={item.name || item.productName || "Product"}
                                            onError={(e) => {
                                                e.target.src = "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=400&q=80";
                                            }}
                                        />
                                    </div>

                                    <div className="product-info-col">
                                        <div className="product-item-title" title={item.name || item.productName}>
                                            {item.name || item.productName || "ShopKart Product"}
                                        </div>
                                        <div className="product-variant-chips">
                                            {item.selectedColor && (
                                                <span className="variant-chip">Color: <strong>{item.selectedColor}</strong></span>
                                            )}
                                            {(item.selectedStorage || item.selectedSize) && (
                                                <span className="variant-chip">
                                                    Variant: <strong>{item.selectedStorage || item.selectedSize}</strong>
                                                </span>
                                            )}
                                            <span className="variant-chip">Qty: <strong>{qty}</strong></span>
                                        </div>
                                    </div>

                                    <div className="product-price-col">
                                        <div className="product-line-price">
                                            ₹{linePrice.toLocaleString("en-IN")}
                                        </div>
                                        {qty > 1 && (
                                            <div className="product-unit-price">
                                                ₹{unitPrice.toLocaleString("en-IN")} each
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* PRICE BREAKDOWN & SUMMARY */}
                <div className="confirmation-summary-card">
                    <div className="summary-rows-wrap">
                        <div className="summary-row">
                            <span>Items Subtotal</span>
                            <span>₹{subtotal.toLocaleString("en-IN")}</span>
                        </div>

                        <div className="summary-row">
                            <span>Delivery Fee</span>
                            <span>{deliveryCost > 0 ? `₹${deliveryCost.toLocaleString("en-IN")}` : "FREE"}</span>
                        </div>

                        {couponDiscount > 0 && (
                            <div className="summary-row discount-row">
                                <span>Coupon Savings</span>
                                <span>-₹{couponDiscount.toLocaleString("en-IN")}</span>
                            </div>
                        )}

                        {coinsUsed > 0 && (
                            <div className="summary-row discount-row">
                                <span>ShopKart Reward Coins Redeemed</span>
                                <span>-₹{coinsUsed.toLocaleString("en-IN")}</span>
                            </div>
                        )}

                        <div className="summary-divider" />

                        <div className="summary-total-row">
                            <span>{isCOD ? "Total Payable (Due on Delivery)" : "Total Amount Paid"}</span>
                            <span className="total-amount">₹{grandTotal.toLocaleString("en-IN")}</span>
                        </div>
                    </div>

                    {/* Reward Coins Earned Callout */}
                    {coinsEarned > 0 && (
                        <div className="confirmation-reward-callout">
                            <div className="reward-callout-icon">
                                <Sparkles size={18} />
                            </div>
                            <div className="reward-callout-text">
                                <h4>+{coinsEarned} ShopKart Reward Coins Earned!</h4>
                                <p>
                                    These coins are now added to your account for discounts on your next purchase.
                                    Available balance: {rewardCoins} coins.
                                </p>
                            </div>
                        </div>
                    )}
                </div>

                {/* PRIMARY ACTIONS BAR */}
                <div className="confirmation-actions-grid">
                    <Link
                        to={`/track-order/${order.orderId || orderId}`}
                        className="confirmation-action-btn primary"
                    >
                        <Truck size={18} />
                        <span>Track Live Delivery</span>
                    </Link>

                    <button
                        type="button"
                        onClick={handleDownloadInvoice}
                        disabled={downloadingInvoice}
                        className="confirmation-action-btn secondary"
                    >
                        {downloadingInvoice ? (
                            <>
                                <Loader2 size={18} className="spin-icon" />
                                <span>Generating Invoice PDF...</span>
                            </>
                        ) : (
                            <>
                                <FileDown size={18} />
                                <span>Download Tax Invoice (PDF)</span>
                            </>
                        )}
                    </button>
                </div>

                {/* SECONDARY ACTIONS BAR */}
                <div className="confirmation-secondary-actions">
                    <Link to="/orders" className="confirmation-action-btn secondary">
                        <Package size={17} />
                        <span>View All Orders</span>
                    </Link>

                    <Link to="/home" className="confirmation-action-btn secondary">
                        <ShoppingBag size={17} />
                        <span>Continue Shopping</span>
                    </Link>
                </div>

                {/* Invoice Download Error Feedback */}
                {invoiceError && (
                    <div className="invoice-error-callout">
                        <AlertCircle size={16} />
                        <span>{invoiceError}</span>
                    </div>
                )}
            </main>

            <OrderSuccessFooter />
        </div>
    );
}

/* =========================================================
   APPROVED SHARED FOOTER (PHASE 1.5 COMPLIANT)
========================================================= */
function OrderSuccessFooter() {
    return (
        <footer className="home-footer">
            <div className="home-footer-inner">
                <div className="home-footer-grid">
                    <div className="home-footer-col">
                        <h2 className="home-footer-brand">ShopKart</h2>
                        <p className="home-footer-tagline">
                            India&apos;s trusted e-commerce destination for genuine electronics,
                            lifestyle essentials, and premium accessories.
                        </p>
                        <div className="home-footer-contact">
                            <p><strong>Email:</strong> support@shopkart.in</p>
                            <p><strong>Helpline:</strong> 1800-202-9898 (Toll Free)</p>
                            <p><strong>Hours:</strong> Mon - Sat: 9:00 AM - 9:00 PM IST</p>
                        </div>
                    </div>

                    <div className="home-footer-col">
                        <h3 className="home-footer-heading">Shop by Category</h3>
                        <ul className="home-footer-links">
                            <li><Link to="/search?category=Smartphones" className="home-footer-link">Smartphones &amp; 5G</Link></li>
                            <li><Link to="/search?category=Laptops" className="home-footer-link">Laptops &amp; Computers</Link></li>
                            <li><Link to="/search?category=Audio" className="home-footer-link">Audio &amp; Headphones</Link></li>
                            <li><Link to="/search?category=Smart Watches" className="home-footer-link">Smart Watches</Link></li>
                            <li><Link to="/search?category=Accessories" className="home-footer-link">Accessories &amp; Bags</Link></li>
                        </ul>
                    </div>

                    <div className="home-footer-col">
                        <h3 className="home-footer-heading">Customer Care</h3>
                        <ul className="home-footer-links">
                            <li><Link to="/orders" className="home-footer-link">Order History &amp; Invoices</Link></li>
                            <li><Link to="/support" className="home-footer-link">Returns &amp; Refund Policy</Link></li>
                            <li><Link to="/support" className="home-footer-link">Shipping &amp; Delivery Rates</Link></li>
                            <li><Link to="/support" className="home-footer-link">Payment Security &amp; FAQ</Link></li>
                        </ul>
                    </div>

                    <div className="home-footer-col">
                        <h3 className="home-footer-heading">Account &amp; Services</h3>
                        <ul className="home-footer-links">
                            <li><Link to="/account" className="home-footer-link">My Profile &amp; Addresses</Link></li>
                            <li><Link to="/wishlist" className="home-footer-link">Saved Wishlist</Link></li>
                            <li><Link to="/cart" className="home-footer-link">Shopping Cart</Link></li>
                            <li><Link to="/notifications" className="home-footer-link">Notifications &amp; Alerts</Link></li>
                            <li><Link to="/login" className="home-footer-link">Sign In / Register</Link></li>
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
    );
}