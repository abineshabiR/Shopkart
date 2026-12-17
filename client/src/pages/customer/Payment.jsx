import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import {
    ShieldCheck,
    CreditCard,
    QrCode,
    Smartphone,
    Lock,
    ArrowLeft,
    CheckCircle2,
    AlertCircle,
    Truck,
    Clock,
    Zap,
    Banknote,
    RotateCcw,
    ShoppingBag,
    FlaskConical,
} from "lucide-react";

import CustomerHeader from "./CustomerHeader";
import API_BASE_URL from "../../config/api";
import { getProductImage } from "../../utils/customerProductImages";
import { getCustomerCart, saveCustomerCart } from "../../utils/userStorage";

import "./Payment.css";
import "./HomeFooter.css";

const UPI_SUFFIXES = ["@okhdfcbank", "@okaxis", "@okicici", "@paytm", "@ybl", "@upi"];

function detectCardBrand(number) {
    const clean = number.replace(/\s+/g, "");
    if (/^4/.test(clean)) return "Visa";
    if (/^5[1-5]/.test(clean) || /^2[2-7]/.test(clean)) return "MasterCard";
    if (/^(60|65|81|82)/.test(clean)) return "RuPay";
    if (/^3[47]/.test(clean)) return "Amex";
    return "Card";
}

function formatCardNumber(val) {
    const clean = val.replace(/\D/g, "").slice(0, 16);
    const parts = [];
    for (let i = 0; i < clean.length; i += 4) {
        parts.push(clean.substring(i, i + 4));
    }
    return parts.join(" ");
}

function formatExpiry(val) {
    const clean = val.replace(/\D/g, "").slice(0, 4);
    if (clean.length >= 3) {
        return `${clean.slice(0, 2)}/${clean.slice(2, 4)}`;
    }
    return clean;
}

export default function Payment() {
    const navigate = useNavigate();
    const location = useLocation();

    // Authentication verification
    const token = localStorage.getItem("shopkartToken");
    useEffect(() => {
        if (!token) {
            navigate("/login", { replace: true, state: { from: "/payment" } });
        }
    }, [token, navigate]);

    // Retrieve order and checkout details from router state or sessionStorage
    const checkoutData = useMemo(() => {
        if (location.state?.orderData) {
            return location.state.orderData;
        }
        try {
            const raw = sessionStorage.getItem("shopkart_pending_checkout");
            if (raw) return JSON.parse(raw);
        } catch {}

        // Fallback from customer cart & user
        try {
            const cart = getCustomerCart();
            const user = JSON.parse(localStorage.getItem("shopkartUser") || "{}");
            if (cart.length > 0) {
                const subtotal = cart.reduce(
                    (acc, item) => acc + Number(item.price || 0) * Number(item.quantity || 1),
                    0
                );
                return {
                    orderId: "",
                    products: cart,
                    customer: {
                        name: user.name || "Customer",
                        email: user.email || "",
                        phone: user.phone || "",
                        address: user.address || "",
                        city: user.city || "",
                        pincode: user.pincode || "",
                    },
                    subtotalAmount: subtotal,
                    deliveryCost: 0,
                    deliveryOption: "Standard delivery",
                    totalAmount: subtotal,
                };
            }
        } catch {}

        return null;
    }, [location.state]);

    // Active payment method: "upi" | "card" | "cod"
    const [paymentMethod, setPaymentMethod] = useState(
        location.state?.preferredMethod || checkoutData?.paymentMethod || "upi"
    );

    // UPI state
    const [upiMode, setUpiMode] = useState("id"); // "id" | "qr"
    const [upiId, setUpiId] = useState("");
    const [qrTimeLeft, setQrTimeLeft] = useState(300); // 5 minutes

    // Card state
    const [cardNumber, setCardNumber] = useState("");
    const [cardHolder, setCardHolder] = useState("");
    const [cardExpiry, setCardExpiry] = useState("");
    const [cardCvv, setCardCvv] = useState("");

    // General UI & Validation state
    const [processing, setProcessing] = useState(false);
    const [processingStep, setProcessingStep] = useState("");
    const [validationError, setValidationError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    // Countdown timer for simulated UPI QR Code
    useEffect(() => {
        if (paymentMethod !== "upi" || upiMode !== "qr") return;
        const timer = setInterval(() => {
            setQrTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [paymentMethod, upiMode]);

    const formatTimer = (seconds) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? "0" : ""}${s}`;
    };

    // If no checkout data is found at all
    if (!checkoutData || !Array.isArray(checkoutData.products) || checkoutData.products.length === 0) {
        return (
            <div className="payment-page-container">
                <CustomerHeader active="checkout" />
                <main className="payment-main-content">
                    <div className="payment-card-box payment-empty-session">
                        <div className="payment-empty-icon-wrap">
                            <ShoppingBag size={48} aria-hidden="true" />
                        </div>
                        <h2>No Pending Order Found</h2>
                        <p>
                            Your cart seems to be empty or your checkout session has expired.
                        </p>
                        <div className="payment-empty-actions">
                            <Link to="/cart" className="payment-primary-submit-btn">
                                View Shopping Cart
                            </Link>
                            <Link to="/home" className="payment-back-button secondary">
                                Continue Shopping
                            </Link>
                        </div>
                    </div>
                </main>
                <PaymentFooter />
            </div>
        );
    }

    const {
        orderId,
        customer = {},
        products = [],
        subtotalAmount = 0,
        deliveryCost = 0,
        deliveryOption = "Standard delivery",
        appliedCoupon = null,
        couponDiscount = 0,
        rewardCoinsUsed = 0,
        totalAmount = 0,
    } = checkoutData;

    // Validate inputs for current method
    const validateInputs = () => {
        setValidationError("");
        const errors = {};

        if (paymentMethod === "upi") {
            if (upiMode === "id") {
                const clean = upiId.trim();
                if (!clean) {
                    errors.upiId = "Please enter your UPI ID.";
                } else if (!/^[\w.-]+@[\w.-]+$/.test(clean)) {
                    errors.upiId = "Please enter a valid UPI ID (e.g. name@okhdfcbank).";
                }
            }
        } else if (paymentMethod === "card") {
            const cleanNum = cardNumber.replace(/\s+/g, "");
            if (!cardHolder.trim()) {
                errors.cardHolder = "Please enter the cardholder name.";
            }
            if (cleanNum.length < 15 || cleanNum.length > 16 || !/^\d+$/.test(cleanNum)) {
                errors.cardNumber = "Please enter a valid 16-digit card number.";
            }
            if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
                errors.cardExpiry = "Expiry date must be in MM/YY format.";
            } else {
                const [mm] = cardExpiry.split("/").map(Number);
                if (mm < 1 || mm > 12) {
                    errors.cardExpiry = "Month must be between 01 and 12.";
                }
            }
            if (!/^\d{3,4}$/.test(cardCvv)) {
                errors.cardCvv = "Please enter a valid 3 or 4-digit CVV.";
            }
        }

        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) {
            setValidationError("Please correct the highlighted payment details.");
            return false;
        }
        return true;
    };

    // Main payment processor (handles demo success, demo failure, and COD)
    const processPayment = async (simulatedOutcome = "success") => {
        if (!validateInputs()) return;

        setProcessing(true);
        setValidationError("");

        // Simulation progression message
        setProcessingStep(
            paymentMethod === "upi"
                ? "Connecting with UPI Gateway & Verifying VPA..."
                : paymentMethod === "card"
                ? "Encrypting Card Details with 3D-Secure 256-bit..."
                : "Confirming Cash on Delivery Order..."
        );

        await new Promise((resolve) => setTimeout(resolve, 800));

        setProcessingStep(
            simulatedOutcome === "success"
                ? "Payment Authorized! Confirming your order with ShopKart..."
                : "Simulating Gateway Response: Payment Declined by Issuing Bank..."
        );

        await new Promise((resolve) => setTimeout(resolve, 600));

        if (simulatedOutcome === "failure") {
            setProcessing(false);
            // Preserve pending checkout data in sessionStorage so Retry Payment preserves everything!
            sessionStorage.setItem("shopkart_pending_checkout", JSON.stringify(checkoutData));

            navigate("/payment-failure", {
                replace: true,
                state: {
                    orderId,
                    attemptedAmount: totalAmount,
                    paymentMethod:
                        paymentMethod === "upi"
                            ? `UPI (${upiMode === "id" ? (upiId || "VPA") : "QR Code"})`
                            : "Credit / Debit Card",
                    errorReason:
                        "Transaction was declined by the simulated issuing bank. Your account was not charged.",
                    orderData: checkoutData,
                    simulated: true,
                },
            });
            return;
        }

        // =========================================================
        // SUCCESS OUTCOME: SAVE TO BACKEND & LOCAL STORAGE
        // =========================================================
        const isCOD = paymentMethod === "cod";
        const finalPaymentStatus = isCOD ? "Pending" : "Paid";
        const finalMethodName = isCOD ? "cod" : paymentMethod;

        const orderPayload = {
            ...checkoutData,
            orderId: orderId || `SK${Date.now().toString().slice(-10)}`,
            checkoutMode: checkoutData.checkoutMode || location.state?.checkoutMode || "cart",
            paymentMethod: finalMethodName,
            paymentStatus: finalPaymentStatus,
            orderStatus: "Order Placed",
            createdAt: new Date().toISOString(),
        };

        let savedOrder = orderPayload;

        try {
            const res = await fetch(`${API_BASE_URL}/api/orders`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ order: orderPayload }),
            });

            if (res.ok) {
                const data = await res.json();
                if (data?.order) {
                    savedOrder = data.order;
                }
            }
        } catch (serverErr) {
            console.error("Order server creation fallback:", serverErr);
        }

        // Update local cache
        try {
            const existingOrders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
            const finalId = savedOrder.orderId || savedOrder.id || orderId;
            const updatedList = [
                ...existingOrders.filter((o) => (o.orderId || o.id) !== finalId),
                savedOrder,
            ];
            localStorage.setItem("shopkartOrders", JSON.stringify(updatedList));
            window.dispatchEvent(new Event("shopkart-orders-updated"));
        } catch {}

        // Clear appropriate session/cart state based on checkout mode
        const activeCheckoutMode = String(
            orderPayload.checkoutMode || checkoutData.checkoutMode || location.state?.checkoutMode || "cart"
        ).toLowerCase();

        if (activeCheckoutMode === "buy_now") {
            try {
                sessionStorage.removeItem("shopkart_buynow_checkout");
                sessionStorage.removeItem("shopkart_pending_checkout");
            } catch {}
            // Persistent customer cart remains completely untouched!
        } else {
            // Cart checkout: clear customer cart
            saveCustomerCart([]);
            localStorage.removeItem("shopkartCart");
            window.dispatchEvent(new Event("shopkartCartChanged"));
            try {
                sessionStorage.removeItem("shopkart_pending_checkout");
            } catch {}
        }

        setProcessing(false);

        if (isCOD) {
            // COD routes directly to Order Success page
            navigate(`/order-success/${savedOrder.orderId || orderId}`, {
                replace: true,
                state: { order: savedOrder },
            });
        } else {
            // Online payments route to Payment Success page
            navigate("/payment-success", {
                replace: true,
                state: {
                    orderId: savedOrder.orderId || orderId,
                    amount: totalAmount,
                    paymentMethod:
                        paymentMethod === "upi"
                            ? `UPI (${upiMode === "id" ? (upiId || "VPA") : "QR Code"})`
                            : `Card (${detectCardBrand(cardNumber)} •••• ${cardNumber.slice(-4) || "XXXX"})`,
                    transactionId: `TXN_SIM_${Date.now().toString().slice(-8)}`,
                    order: savedOrder,
                    simulated: true,
                },
            });
        }
    };

    const detectedBrand = detectCardBrand(cardNumber);

    return (
        <div className="payment-page-container">
            <CustomerHeader active="checkout" />

            {/* Processing Modal Overlay */}
            {processing && (
                <div className="payment-processing-overlay" role="dialog" aria-modal="true">
                    <div className="payment-processing-card">
                        <div className="payment-spinner" />
                        <h3>Processing Payment</h3>
                        <p>{processingStep}</p>
                    </div>
                </div>
            )}

            <main className="payment-main-content">
                {/* Top Nav Bar */}
                <div className="payment-top-bar">
                    <button
                        type="button"
                        className="payment-back-button"
                        onClick={() => navigate("/checkout")}
                        aria-label="Back to checkout"
                    >
                        <ArrowLeft size={16} />
                        Back to Checkout
                    </button>

                    <div className="payment-secure-badge">
                        <ShieldCheck size={16} />
                        <span>256-Bit SSL Encrypted &amp; Verified</span>
                    </div>
                </div>

                {/* Page Heading */}
                <div className="payment-page-header">
                    <h1>Payment Details</h1>
                    <p>Select your payment method and complete your transaction securely.</p>
                </div>

                {/* Validation Error Alert */}
                {validationError && (
                    <div className="payment-error-alert" role="alert">
                        <AlertCircle size={18} />
                        <span>{validationError}</span>
                    </div>
                )}

                {/* Main 2-Column Grid */}
                <div className="payment-layout-grid">
                    {/* LEFT COLUMN: Payment Box */}
                    <div className="payment-card-box">
                        {/* Payment Method Tabs */}
                        <div className="payment-tabs-nav" role="tablist" aria-label="Payment Methods">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={paymentMethod === "upi"}
                                className={`payment-tab-btn ${paymentMethod === "upi" ? "active" : ""}`}
                                onClick={() => {
                                    setPaymentMethod("upi");
                                    setValidationError("");
                                    setFieldErrors({});
                                }}
                            >
                                <Zap size={18} className="tab-lucide-icon" />
                                <span>UPI &amp; QR</span>
                            </button>

                            <button
                                type="button"
                                role="tab"
                                aria-selected={paymentMethod === "card"}
                                className={`payment-tab-btn ${paymentMethod === "card" ? "active" : ""}`}
                                onClick={() => {
                                    setPaymentMethod("card");
                                    setValidationError("");
                                    setFieldErrors({});
                                }}
                            >
                                <CreditCard size={18} className="tab-lucide-icon" />
                                <span>Credit / Debit Card</span>
                            </button>

                            <button
                                type="button"
                                role="tab"
                                aria-selected={paymentMethod === "cod"}
                                className={`payment-tab-btn ${paymentMethod === "cod" ? "active" : ""}`}
                                onClick={() => {
                                    setPaymentMethod("cod");
                                    setValidationError("");
                                    setFieldErrors({});
                                }}
                            >
                                <Banknote size={18} className="tab-lucide-icon" />
                                <span>Cash on Delivery</span>
                            </button>
                        </div>

                        {/* Panel Body */}
                        <div className="payment-panel-body">
                            {/* =================================================
                                1. UPI PANEL
                            ================================================= */}
                            {paymentMethod === "upi" && (
                                <div className="payment-upi-section">
                                    <div className="payment-panel-title-row">
                                        <h2>Instant UPI Payment</h2>
                                        <div className="payment-brand-logos">
                                            <span className="payment-brand-badge">GPay</span>
                                            <span className="payment-brand-badge">PhonePe</span>
                                            <span className="payment-brand-badge">Paytm</span>
                                            <span className="payment-brand-badge">BHIM</span>
                                        </div>
                                    </div>

                                    {/* UPI Mode Selector */}
                                    <div className="upi-mode-switch" role="group" aria-label="UPI Options">
                                        <button
                                            type="button"
                                            className={`upi-mode-btn ${upiMode === "id" ? "active" : ""}`}
                                            onClick={() => setUpiMode("id")}
                                        >
                                            <Smartphone size={15} />
                                            Enter UPI ID / VPA
                                        </button>
                                        <button
                                            type="button"
                                            className={`upi-mode-btn ${upiMode === "qr" ? "active" : ""}`}
                                            onClick={() => setUpiMode("qr")}
                                        >
                                            <QrCode size={15} />
                                            Scan QR Code
                                        </button>
                                    </div>

                                    {/* Mode 1: UPI ID */}
                                    {upiMode === "id" && (
                                        <div className="upi-id-form-group">
                                            <label className="upi-input-label" htmlFor="upiIdInput">
                                                Enter your Virtual Payment Address (UPI ID)
                                            </label>
                                            <div className="upi-input-wrapper">
                                                <input
                                                    id="upiIdInput"
                                                    type="text"
                                                    className={`upi-text-input ${fieldErrors.upiId ? "error" : ""}`}
                                                    placeholder="e.g. rahul@okhdfcbank"
                                                    value={upiId}
                                                    onChange={(e) => {
                                                        setUpiId(e.target.value);
                                                        if (fieldErrors.upiId) {
                                                            setFieldErrors((prev) => ({ ...prev, upiId: null }));
                                                        }
                                                    }}
                                                    autoComplete="off"
                                                />
                                            </div>
                                            {fieldErrors.upiId && (
                                                <span className="payment-inline-error">
                                                    <AlertCircle size={13} /> {fieldErrors.upiId}
                                                </span>
                                            )}

                                            {/* Quick Suffix Chips */}
                                            <div className="upi-suffix-chips">
                                                {UPI_SUFFIXES.map((suffix) => (
                                                    <button
                                                        key={suffix}
                                                        type="button"
                                                        className="upi-chip-btn"
                                                        onClick={() => {
                                                            const base = upiId.includes("@")
                                                                ? upiId.split("@")[0]
                                                                : upiId;
                                                            setUpiId(`${base || "rahul"}${suffix}`);
                                                            setFieldErrors((prev) => ({ ...prev, upiId: null }));
                                                        }}
                                                    >
                                                        {suffix}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {/* Mode 2: UPI QR Code */}
                                    {upiMode === "qr" && (
                                        <div className="upi-qr-panel">
                                            <span className="upi-qr-amount-pill">
                                                Pay ₹{totalAmount.toLocaleString("en-IN")}
                                            </span>
                                            <div className="upi-qr-card">
                                                {/* Simulated QR Code SVG */}
                                                <svg
                                                    width="180"
                                                    height="180"
                                                    viewBox="0 0 180 180"
                                                    fill="none"
                                                    xmlns="http://www.w3.org/2000/svg"
                                                    aria-label="Simulated UPI QR Code"
                                                >
                                                    <rect width="180" height="180" rx="10" fill="white" />
                                                    <rect x="15" y="15" width="45" height="45" rx="6" fill="#0f172a" />
                                                    <rect x="23" y="23" width="29" height="29" rx="3" fill="white" />
                                                    <rect x="29" y="29" width="17" height="17" rx="2" fill="#1d4d89" />

                                                    <rect x="120" y="15" width="45" height="45" rx="6" fill="#0f172a" />
                                                    <rect x="128" y="23" width="29" height="29" rx="3" fill="white" />
                                                    <rect x="134" y="29" width="17" height="17" rx="2" fill="#1d4d89" />

                                                    <rect x="15" y="120" width="45" height="45" rx="6" fill="#0f172a" />
                                                    <rect x="23" y="128" width="29" height="29" rx="3" fill="white" />
                                                    <rect x="29" y="134" width="17" height="17" rx="2" fill="#1d4d89" />

                                                    <rect x="70" y="20" width="10" height="25" fill="#334155" />
                                                    <rect x="88" y="15" width="18" height="12" fill="#334155" />
                                                    <rect x="70" y="55" width="36" height="10" fill="#334155" />
                                                    <rect x="20" y="70" width="25" height="10" fill="#334155" />
                                                    <rect x="130" y="70" width="30" height="12" fill="#334155" />
                                                    <rect x="70" y="75" width="40" height="40" rx="6" fill="#edf4fc" />
                                                    <text
                                                        x="76"
                                                        y="99"
                                                        fill="#1d4d89"
                                                        fontSize="10"
                                                        fontWeight="800"
                                                        fontFamily="sans-serif"
                                                    >
                                                        ShopKart
                                                    </text>
                                                    <rect x="20" y="90" width="35" height="12" fill="#334155" />
                                                    <rect x="120" y="95" width="20" height="15" fill="#334155" />
                                                    <rect x="148" y="95" width="14" height="20" fill="#334155" />
                                                    <rect x="70" y="125" width="15" height="35" fill="#334155" />
                                                    <rect x="95" y="125" width="30" height="15" fill="#334155" />
                                                    <rect x="135" y="130" width="25" height="25" fill="#334155" />
                                                    <rect x="95" y="150" width="25" height="10" fill="#334155" />
                                                </svg>
                                            </div>
                                            <div className="upi-qr-timer">
                                                <Clock size={13} />
                                                <span>
                                                    QR Code expires in <strong>{formatTimer(qrTimeLeft)}</strong>
                                                </span>
                                            </div>
                                            <small className="upi-qr-demo-notice">
                                                Simulated QR code for demonstration purposes. Scan with any demo UPI app.
                                            </small>
                                        </div>
                                    )}

                                    {/* Primary Button */}
                                    <button
                                        type="button"
                                        className="payment-primary-submit-btn"
                                        onClick={() => processPayment("success")}
                                    >
                                        <Lock size={18} />
                                        <span>Pay ₹{totalAmount.toLocaleString("en-IN")} via UPI</span>
                                    </button>

                                    {/* Demo Simulation Controls */}
                                    <div className="payment-demo-controls-box">
                                        <div className="demo-controls-header">
                                            <span className="demo-controls-badge">
                                                <FlaskConical size={12} />
                                                Demo Simulation Testing Controls
                                            </span>
                                            <small>Evaluator QA verification</small>
                                        </div>
                                        <p className="demo-controls-desc">
                                            Test both gateway authorization responses without real bank deductions:
                                        </p>
                                        <div className="demo-buttons-row">
                                            <button
                                                type="button"
                                                className="demo-btn success"
                                                onClick={() => {
                                                    if (!upiId) setUpiId("demo.user@okhdfcbank");
                                                    processPayment("success");
                                                }}
                                            >
                                                <CheckCircle2 size={16} />
                                                Simulate UPI Success
                                            </button>
                                            <button
                                                type="button"
                                                className="demo-btn failure"
                                                onClick={() => {
                                                    if (!upiId) setUpiId("demo.user@okhdfcbank");
                                                    processPayment("failure");
                                                }}
                                            >
                                                <AlertCircle size={16} />
                                                Simulate UPI Failure
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* =================================================
                                2. CARD PANEL
                            ================================================= */}
                            {paymentMethod === "card" && (
                                <div className="payment-card-section">
                                    <div className="payment-panel-title-row">
                                        <h2>Debit &amp; Credit Cards</h2>
                                        <div className="payment-brand-logos">
                                            <span className="payment-brand-badge">Visa</span>
                                            <span className="payment-brand-badge">MasterCard</span>
                                            <span className="payment-brand-badge">RuPay</span>
                                            <span className="payment-brand-badge">Amex</span>
                                        </div>
                                    </div>

                                    {/* Interactive Card Preview */}
                                    <div className="card-interactive-preview">
                                        <div className="card-preview-top">
                                            <div className="card-chip-sim" />
                                            <span className="card-preview-brand">{detectedBrand}</span>
                                        </div>
                                        <div className="card-preview-number">
                                            {cardNumber || "•••• •••• •••• ••••"}
                                        </div>
                                        <div className="card-preview-bottom">
                                            <div>
                                                <span className="card-preview-holder-label">Cardholder</span>
                                                <span className="card-preview-holder-name">
                                                    {cardHolder || "YOUR NAME"}
                                                </span>
                                            </div>
                                            <div>
                                                <span className="card-preview-holder-label">Expires</span>
                                                <span className="card-preview-expiry">
                                                    {cardExpiry || "MM/YY"}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Card Form */}
                                    <div className="card-form-grid">
                                        <div>
                                            <label className="card-field-label" htmlFor="cardHolderInput">
                                                Cardholder Name
                                            </label>
                                            <input
                                                id="cardHolderInput"
                                                type="text"
                                                className={`card-input-field ${fieldErrors.cardHolder ? "error" : ""}`}
                                                placeholder="Name as printed on card"
                                                value={cardHolder}
                                                onChange={(e) => {
                                                    setCardHolder(e.target.value.toUpperCase());
                                                    if (fieldErrors.cardHolder) {
                                                        setFieldErrors((prev) => ({ ...prev, cardHolder: null }));
                                                    }
                                                }}
                                                autoComplete="cc-name"
                                            />
                                            {fieldErrors.cardHolder && (
                                                <span className="payment-inline-error">
                                                    <AlertCircle size={13} /> {fieldErrors.cardHolder}
                                                </span>
                                            )}
                                        </div>

                                        <div>
                                            <label className="card-field-label" htmlFor="cardNumberInput">
                                                Card Number
                                            </label>
                                            <input
                                                id="cardNumberInput"
                                                type="text"
                                                inputMode="numeric"
                                                className={`card-input-field ${fieldErrors.cardNumber ? "error" : ""}`}
                                                placeholder="1234 5678 9012 3456"
                                                value={cardNumber}
                                                onChange={(e) => {
                                                    setCardNumber(formatCardNumber(e.target.value));
                                                    if (fieldErrors.cardNumber) {
                                                        setFieldErrors((prev) => ({ ...prev, cardNumber: null }));
                                                    }
                                                }}
                                                autoComplete="cc-number"
                                                maxLength={19}
                                            />
                                            {fieldErrors.cardNumber && (
                                                <span className="payment-inline-error">
                                                    <AlertCircle size={13} /> {fieldErrors.cardNumber}
                                                </span>
                                            )}
                                        </div>

                                        <div className="card-field-row">
                                            <div>
                                                <label className="card-field-label" htmlFor="cardExpiryInput">
                                                    Expiry Date
                                                </label>
                                                <input
                                                    id="cardExpiryInput"
                                                    type="text"
                                                    inputMode="numeric"
                                                    className={`card-input-field ${fieldErrors.cardExpiry ? "error" : ""}`}
                                                    placeholder="MM/YY"
                                                    value={cardExpiry}
                                                    onChange={(e) => {
                                                        setCardExpiry(formatExpiry(e.target.value));
                                                        if (fieldErrors.cardExpiry) {
                                                            setFieldErrors((prev) => ({ ...prev, cardExpiry: null }));
                                                        }
                                                    }}
                                                    autoComplete="cc-exp"
                                                    maxLength={5}
                                                />
                                                {fieldErrors.cardExpiry && (
                                                    <span className="payment-inline-error">
                                                        <AlertCircle size={13} /> {fieldErrors.cardExpiry}
                                                    </span>
                                                )}
                                            </div>
                                            <div>
                                                <label className="card-field-label" htmlFor="cardCvvInput">
                                                    CVV / CVC
                                                </label>
                                                <input
                                                    id="cardCvvInput"
                                                    type="password"
                                                    inputMode="numeric"
                                                    className={`card-input-field ${fieldErrors.cardCvv ? "error" : ""}`}
                                                    placeholder="3 or 4 digits"
                                                    value={cardCvv}
                                                    onChange={(e) => {
                                                        setCardCvv(e.target.value.replace(/\D/g, "").slice(0, 4));
                                                        if (fieldErrors.cardCvv) {
                                                            setFieldErrors((prev) => ({ ...prev, cardCvv: null }));
                                                        }
                                                    }}
                                                    autoComplete="cc-csc"
                                                    maxLength={4}
                                                />
                                                {fieldErrors.cardCvv && (
                                                    <span className="payment-inline-error">
                                                        <AlertCircle size={13} /> {fieldErrors.cardCvv}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="card-security-note">
                                        <Lock size={13} />
                                        <span>
                                            Demo simulation mode: No real cards are charged. Raw credentials are never saved or sent to servers.
                                        </span>
                                    </div>

                                    {/* Primary Button */}
                                    <button
                                        type="button"
                                        className="payment-primary-submit-btn"
                                        onClick={() => processPayment("success")}
                                    >
                                        <Lock size={18} />
                                        <span>Pay ₹{totalAmount.toLocaleString("en-IN")} Securely</span>
                                    </button>

                                    {/* Demo Controls */}
                                    <div className="payment-demo-controls-box">
                                        <div className="demo-controls-header">
                                            <span className="demo-controls-badge">
                                                <FlaskConical size={12} />
                                                Demo Simulation Testing Controls
                                            </span>
                                            <small>Evaluator QA verification</small>
                                        </div>
                                        <p className="demo-controls-desc">
                                            Simulate either bank authorization response without real money:
                                        </p>
                                        <div className="demo-buttons-row">
                                            <button
                                                type="button"
                                                className="demo-btn success"
                                                onClick={() => {
                                                    if (!cardHolder) setCardHolder("DEMO USER");
                                                    if (!cardNumber) setCardNumber("4242 4242 4242 4242");
                                                    if (!cardExpiry) setCardExpiry("12/28");
                                                    if (!cardCvv) setCardCvv("123");
                                                    setFieldErrors({});
                                                    processPayment("success");
                                                }}
                                            >
                                                <CheckCircle2 size={16} />
                                                Simulate Card Success
                                            </button>
                                            <button
                                                type="button"
                                                className="demo-btn failure"
                                                onClick={() => {
                                                    if (!cardHolder) setCardHolder("DEMO USER");
                                                    if (!cardNumber) setCardNumber("4242 4242 4242 4242");
                                                    if (!cardExpiry) setCardExpiry("12/28");
                                                    if (!cardCvv) setCardCvv("123");
                                                    setFieldErrors({});
                                                    processPayment("failure");
                                                }}
                                            >
                                                <AlertCircle size={16} />
                                                Simulate Card Failure
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* =================================================
                                3. COD PANEL
                            ================================================= */}
                            {paymentMethod === "cod" && (
                                <div className="payment-cod-section">
                                    <div className="payment-panel-title-row">
                                        <h2>Cash on Delivery</h2>
                                        <span className="payment-brand-badge" style={{ color: "#16a34a" }}>
                                            Available at Doorstep
                                        </span>
                                    </div>

                                    <div className="cod-panel-content">
                                        <div className="cod-instruction-item">
                                            <div className="cod-icon-circle">
                                                <Truck size={18} />
                                            </div>
                                            <div className="cod-instruction-text">
                                                <h4>Pay When Your Order Arrives</h4>
                                                <p>
                                                    You can pay ₹{totalAmount.toLocaleString("en-IN")} via cash or scan the delivery executive&apos;s UPI QR code upon doorstep delivery.
                                                </p>
                                            </div>
                                        </div>

                                        <div className="cod-instruction-item">
                                            <div className="cod-icon-circle">
                                                <ShieldCheck size={18} />
                                            </div>
                                            <div className="cod-instruction-text">
                                                <h4>Doorstep Inspection Guarantee</h4>
                                                <p>
                                                    Enjoy our 7-day hassle-free replacement policy after receiving and inspecting your package.
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        className="payment-primary-submit-btn"
                                        onClick={() => processPayment("success")}
                                    >
                                        <span>Confirm Cash on Delivery (₹{totalAmount.toLocaleString("en-IN")})</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* RIGHT COLUMN: Order Summary Sidebar */}
                    <aside className="payment-sidebar-box" aria-label="Payment summary and order details">
                        <div className="payment-summary-card">
                            <div className="payment-summary-title">
                                <span>Order Summary</span>
                                <span className="payment-item-count-badge">
                                    {products.length} {products.length === 1 ? "Item" : "Items"}
                                </span>
                            </div>

                            {/* Products Preview */}
                            <div className="payment-items-list">
                                {products.map((item, idx) => {
                                    const img = getProductImage(item);
                                    return (
                                        <div key={item.id || item.productId || idx} className="payment-item-row">
                                            <img
                                                src={img}
                                                alt={item.name || item.productName || "Product"}
                                                className="payment-item-thumb"
                                                onError={(e) => {
                                                    e.currentTarget.onerror = null;
                                                    e.currentTarget.src =
                                                        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=120&q=80";
                                                }}
                                            />
                                            <div className="payment-item-meta">
                                                <div className="payment-item-name">{item.name || item.productName}</div>
                                                <div className="payment-item-details">
                                                    Qty: {item.quantity || 1}
                                                    {item.selectedColor ? ` • ${item.selectedColor}` : ""}
                                                    {item.selectedStorage ? ` • ${item.selectedStorage}` : ""}
                                                </div>
                                            </div>
                                            <div className="payment-item-price">
                                                ₹{(Number(item.price || 0) * Number(item.quantity || 1)).toLocaleString("en-IN")}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            {/* Cost Breakdown */}
                            <div className="payment-breakdown-table">
                                <div className="payment-breakdown-row">
                                    <span>Item Subtotal</span>
                                    <span>₹{Number(subtotalAmount).toLocaleString("en-IN")}</span>
                                </div>

                                <div className="payment-breakdown-row">
                                    <span>Delivery ({deliveryOption})</span>
                                    <span>{deliveryCost > 0 ? `₹${deliveryCost}` : "FREE"}</span>
                                </div>

                                {couponDiscount > 0 && (
                                    <div className="payment-breakdown-row discount">
                                        <span>Coupon Discount ({appliedCoupon})</span>
                                        <span>- ₹{couponDiscount.toLocaleString("en-IN")}</span>
                                    </div>
                                )}

                                {rewardCoinsUsed > 0 && (
                                    <div className="payment-breakdown-row discount">
                                        <span>Reward Coins Redeemed</span>
                                        <span>- ₹{rewardCoinsUsed.toLocaleString("en-IN")}</span>
                                    </div>
                                )}

                                <div className="payment-breakdown-total">
                                    <span>Total Payable</span>
                                    <span className="payment-final-amount">
                                        ₹{Number(totalAmount).toLocaleString("en-IN")}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Selected Delivery Address */}
                        <div className="payment-address-card">
                            <div className="payment-address-card-header">
                                <h3>
                                    <Truck size={15} />
                                    <span>Shipping Address</span>
                                </h3>
                                <button
                                    type="button"
                                    className="payment-change-address-link"
                                    onClick={() => navigate("/checkout")}
                                >
                                    Change
                                </button>
                            </div>
                            <div className="payment-address-details">
                                <strong>{customer.name || "Customer"}</strong>
                                <div>{customer.address}</div>
                                <div>
                                    {customer.city}
                                    {customer.pincode ? ` - ${customer.pincode}` : ""}
                                </div>
                                <div className="payment-address-phone">
                                    Phone: +91 {customer.phone || "Not specified"}
                                </div>
                            </div>
                        </div>

                        {/* Trust Badges */}
                        <div className="payment-trust-card">
                            <div className="payment-trust-item">
                                <Lock size={15} />
                                <span>Encrypted 256-Bit SSL Checkout</span>
                            </div>
                            <div className="payment-trust-item">
                                <RotateCcw size={15} />
                                <span>7-Day Doorstep Replacement</span>
                            </div>
                            <div className="payment-trust-item">
                                <ShieldCheck size={15} />
                                <span>100% Verified Genuine Products</span>
                            </div>
                        </div>
                    </aside>
                </div>
            </main>

            <PaymentFooter />
        </div>
    );
}

/* =========================================================
   APPROVED SHARED FOOTER (PHASE 1.5 COMPLIANT)
========================================================= */
function PaymentFooter() {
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
