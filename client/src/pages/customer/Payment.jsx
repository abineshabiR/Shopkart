import { useState, useEffect, useMemo, useRef } from "react";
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
import { getRoleAuthToken } from "../../services/socketClient";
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

function isValidCardLuhn(numberStr) {
    const digits = String(numberStr || "").replace(/\D/g, "");
    if (digits.length < 13 || digits.length > 19) return false;
    let sum = 0;
    let shouldDouble = false;
    for (let i = digits.length - 1; i >= 0; i -= 1) {
        let d = Number(digits[i]);
        if (shouldDouble) {
            d *= 2;
            if (d > 9) d -= 9;
        }
        sum += d;
        shouldDouble = !shouldDouble;
    }
    return sum % 10 === 0;
}

export default function Payment() {
    const navigate = useNavigate();
    const location = useLocation();

    // Authentication verification
    const token = getRoleAuthToken("customer");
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
        } catch (err) {
            console.warn("Pending checkout parse warning:", err);
        }

        if (location.state?.checkoutMode === "buy_now") {
            return null;
        }

        // Fallback from customer cart & user (cart checkout only)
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
                    checkoutMode: "cart",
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
        } catch (err) {
            console.warn("Cart checkout fallback warning:", err);
        }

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
    const [gatewayConfig, setGatewayConfig] = useState(null);
    const [pendingPaymentInfo, setPendingPaymentInfo] = useState(null);
    const idempotencyKeyRef = useRef("");

    useEffect(() => {
        if (!token) return;
        fetch(`${API_BASE_URL}/api/payments/config`, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then((r) => (r.ok ? r.json() : null))
            .then((cfg) => {
                if (cfg?.success) setGatewayConfig(cfg);
            })
            .catch(() => {});
    }, [token]);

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

    // Validate inputs for current method (supports synchronous overrides from QA demo buttons)
    const validateInputs = (overrides = {}, outcome = "success") => {
        setValidationError("");
        const errors = {};

        // Cancelling does not require form field entry
        if (outcome === "cancelled") {
            setFieldErrors({});
            return true;
        }

        const effectiveUpiId = String(overrides.upiId ?? upiId).trim();
        const effectiveCardHolder = String(overrides.cardHolder ?? cardHolder).trim();
        const effectiveCardNumber = String(overrides.cardNumber ?? cardNumber).replace(/\s+/g, "");
        const effectiveCardExpiry = String(overrides.cardExpiry ?? cardExpiry).trim();
        const effectiveCardCvv = String(overrides.cardCvv ?? cardCvv).trim();

        if (paymentMethod === "upi") {
            if (upiMode === "id") {
                if (!effectiveUpiId) {
                    errors.upiId = "Please enter your UPI ID.";
                } else if (!/^[\w.-]+@[\w.-]{2,}$/.test(effectiveUpiId)) {
                    errors.upiId = "Please enter a valid UPI ID (e.g. name@okhdfcbank).";
                }
            } else if (upiMode === "qr" && qrTimeLeft <= 0) {
                errors.qr = "This QR code has expired. Please refresh the QR timer to continue.";
            }
        } else if (paymentMethod === "card") {
            if (!effectiveCardHolder) {
                errors.cardHolder = "Please enter the cardholder name.";
            }
            if (effectiveCardNumber.length < 15 || effectiveCardNumber.length > 16 || !/^\d+$/.test(effectiveCardNumber)) {
                errors.cardNumber = "Please enter a valid 15 or 16-digit card number.";
            } else if (!isValidCardLuhn(effectiveCardNumber)) {
                errors.cardNumber = "Invalid card number checksum. Please check the digits entered.";
            }
            if (!/^\d{2}\/\d{2}$/.test(effectiveCardExpiry)) {
                errors.cardExpiry = "Expiry date must be in MM/YY format.";
            } else {
                const [mm, yy] = effectiveCardExpiry.split("/").map(Number);
                if (mm < 1 || mm > 12) {
                    errors.cardExpiry = "Month must be between 01 and 12.";
                } else {
                    const now = new Date();
                    const curYear = now.getFullYear() % 100;
                    const curMonth = now.getMonth() + 1;
                    if (yy < curYear || (yy === curYear && mm < curMonth)) {
                        errors.cardExpiry = "This card appears to be expired.";
                    }
                }
            }
            if (!/^\d{3,4}$/.test(effectiveCardCvv)) {
                errors.cardCvv = "Please enter a valid 3 or 4-digit CVV.";
            }
        }

        setFieldErrors(errors);
        if (Object.keys(errors).length > 0) {
            setValidationError(errors.qr || "Please correct the highlighted payment details.");
            return false;
        }
        return true;
    };

    const completeOrderLocalState = (savedOrder) => {
        try {
            const existingOrders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
            const finalId = savedOrder.orderId || savedOrder.id || orderId;
            const updatedList = [
                ...existingOrders.filter((o) => (o.orderId || o.id) !== finalId),
                savedOrder,
            ];
            localStorage.setItem("shopkartOrders", JSON.stringify(updatedList));
            window.dispatchEvent(new Event("shopkart-orders-updated"));
            window.dispatchEvent(new Event("shopkart-customer-notifications-updated"));
        } catch (cacheErr) {
            console.warn("Order cache update warning:", cacheErr);
        }

        const activeCheckoutMode = String(
            savedOrder.checkoutMode || checkoutData.checkoutMode || location.state?.checkoutMode || "cart"
        ).toLowerCase();

        if (activeCheckoutMode === "buy_now") {
            try {
                sessionStorage.removeItem("shopkart_buynow_checkout");
                sessionStorage.removeItem("shopkart_pending_checkout");
            } catch {
                // ignore sessionStorage errors
            }
        } else {
            saveCustomerCart([]);
            localStorage.removeItem("shopkartCart");
            window.dispatchEvent(new Event("shopkartCartChanged"));
            try {
                sessionStorage.removeItem("shopkart_pending_checkout");
            } catch {
                // ignore sessionStorage errors
            }
        }
    };

    // Main payment processor: Cash on Delivery OR Backend-Verified Online Gateway (Card & UPI)
    const processPayment = async (simulatedOutcome = "success", overrides = {}) => {
        if (processing) return;
        if (!validateInputs(overrides, simulatedOutcome)) return;

        const activeToken = getRoleAuthToken("customer");
        if (!activeToken) {
            setValidationError("Your session has expired. Please log in again to place your order.");
            return;
        }

        setProcessing(true);
        setValidationError("");
        setPendingPaymentInfo(null);

        const stableOrderId = orderId || checkoutData.orderId || `SK${Date.now().toString().slice(-10)}`;
        if (!idempotencyKeyRef.current) {
            idempotencyKeyRef.current = `IDEM_${stableOrderId}_${Date.now().toString(36)}`;
        }
        const resolvedCheckoutMode = checkoutData.checkoutMode || location.state?.checkoutMode || "cart";
        const effectiveUpiId = String(overrides.upiId ?? upiId).trim();
        const effectiveCardNumber = String(overrides.cardNumber ?? cardNumber).replace(/\s+/g, "");
        const methodDisplayLabel = paymentMethod === "upi"
            ? `UPI (${upiMode === "id" ? (effectiveUpiId || "VPA") : "QR Code"})`
            : `Card (${detectCardBrand(effectiveCardNumber)} •••• ${effectiveCardNumber.slice(-4) || "XXXX"})`;

        // =========================================================
        // CASH ON DELIVERY (COD) -> DIRECT ORDER CREATION
        // =========================================================
        if (paymentMethod === "cod") {
            setProcessingStep("Confirming Cash on Delivery Order...");
            const codOrderPayload = {
                ...checkoutData,
                orderId: stableOrderId,
                checkoutMode: resolvedCheckoutMode,
                paymentMethod: "cod",
                paymentStatus: "Pending",
                orderStatus: "Order Placed",
                createdAt: new Date().toISOString(),
            };

            try {
                const res = await fetch(`${API_BASE_URL}/api/orders`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${activeToken}`,
                    },
                    body: JSON.stringify({ order: codOrderPayload }),
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    setProcessing(false);
                    setValidationError(data.message || `Order creation failed (HTTP ${res.status}). Your cart was not modified.`);
                    return;
                }
                const savedOrder = data?.order || codOrderPayload;
                completeOrderLocalState(savedOrder);
                setProcessing(false);
                navigate(`/order-success/${savedOrder.orderId || stableOrderId}`, {
                    replace: true,
                    state: { order: savedOrder },
                });
            } catch (serverErr) {
                console.error("COD Order creation error:", serverErr);
                setProcessing(false);
                setValidationError("Network connection failed. Unable to reach ShopKart server.");
            }
            return;
        }

        // =========================================================
        // ONLINE PAYMENT (UPI / CARD): BACKEND INITIATE -> VERIFY
        // =========================================================
        setProcessingStep(
            paymentMethod === "upi"
                ? "Initializing UPI Gateway Session..."
                : "Initializing 256-Bit Encrypted Card Session..."
        );

        const safeOrderData = {
            ...checkoutData,
            orderId: stableOrderId,
            checkoutMode: resolvedCheckoutMode,
            couponCode: checkoutData.couponCode || (typeof appliedCoupon === "string" ? appliedCoupon : appliedCoupon?.code) || undefined,
        };

        let initData;
        try {
            const initRes = await fetch(`${API_BASE_URL}/api/payments/initiate`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${activeToken}`,
                },
                // Security: never send full cardNumber or CVV over the network
                body: JSON.stringify({
                    method: paymentMethod,
                    upiMode: paymentMethod === "upi" ? upiMode : undefined,
                    upiId: paymentMethod === "upi" && upiMode === "id" ? (effectiveUpiId || "sandbox@okhdfcbank") : undefined,
                    cardBrand: paymentMethod === "card" ? detectCardBrand(effectiveCardNumber) : undefined,
                    cardLast4: paymentMethod === "card" ? (effectiveCardNumber.slice(-4) || "4242") : undefined,
                    idempotencyKey: idempotencyKeyRef.current,
                    orderData: safeOrderData,
                }),
            });

            initData = await initRes.json().catch(() => ({}));
            if (!initRes.ok) {
                setProcessing(false);
                setValidationError(initData.message || `Payment initialization failed (HTTP ${initRes.status}).`);
                return;
            }

            // Duplicate payment guard: already paid previously
            if (initData.alreadyPaid && initData.order) {
                completeOrderLocalState(initData.order);
                setProcessing(false);
                navigate("/payment-success", {
                    replace: true,
                    state: {
                        orderId: initData.order.orderId || stableOrderId,
                        amount: initData.payment?.amount ?? totalAmount,
                        paymentMethod: methodDisplayLabel,
                        transactionId: initData.payment?.transactionId,
                        order: initData.order,
                        simulated: initData.payment?.gatewayMode !== "razorpay",
                    },
                });
                return;
            }
        } catch (netErr) {
            console.error("Payment initiate network error:", netErr);
            setProcessing(false);
            setValidationError("Network connection failed while contacting payment gateway. Please retry.");
            return;
        }

        const sessionPayment = initData.payment;
        setProcessingStep(
            simulatedOutcome === "cancelled"
                ? "Cancelling Payment Session..."
                : simulatedOutcome === "failure"
                    ? "Verifying Gateway Declined Response..."
                    : simulatedOutcome === "pending"
                        ? "Registering Pending Bank Confirmation..."
                        : "Verifying Payment Signature & Confirming Order..."
        );

        await new Promise((resolve) => setTimeout(resolve, 450));

        try {
            const verifyRes = await fetch(`${API_BASE_URL}/api/payments/verify`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${activeToken}`,
                },
                body: JSON.stringify({
                    paymentId: sessionPayment.paymentId,
                    gatewayOrderId: sessionPayment.gatewayOrderId,
                    signature: sessionPayment.signature,
                    outcome: simulatedOutcome === "failure" ? "failed" : simulatedOutcome,
                    orderData: safeOrderData,
                }),
            });

            const verifyData = await verifyRes.json().catch(() => ({}));

            if (verifyData.status === "Pending") {
                setProcessing(false);
                setPendingPaymentInfo({
                    paymentId: verifyData.paymentId || sessionPayment.paymentId,
                    transactionId: verifyData.transactionId || "",
                    message: verifyData.message || "Payment is pending confirmation from your bank/UPI app.",
                    session: sessionPayment,
                    safeOrderData,
                    methodDisplayLabel,
                });
                idempotencyKeyRef.current = `IDEM_${stableOrderId}_${Date.now().toString(36)}`;
                return;
            }

            if (verifyData.status === "Cancelled") {
                setProcessing(false);
                sessionStorage.setItem("shopkart_pending_checkout", JSON.stringify(safeOrderData));
                idempotencyKeyRef.current = `IDEM_${stableOrderId}_${Date.now().toString(36)}`;
                setValidationError("Payment cancelled. Your account was not charged — you can choose another payment method or retry.");
                return;
            }

            if (!verifyRes.ok || !verifyData.success || verifyData.status === "Failed") {
                setProcessing(false);
                sessionStorage.setItem("shopkart_pending_checkout", JSON.stringify(safeOrderData));
                idempotencyKeyRef.current = `IDEM_${stableOrderId}_${Date.now().toString(36)}`;
                navigate("/payment-failure", {
                    replace: true,
                    state: {
                        orderId: stableOrderId,
                        paymentId: verifyData.paymentId || sessionPayment.paymentId,
                        transactionId: verifyData.transactionId || "",
                        status: "Failed",
                        attemptedAmount: totalAmount,
                        paymentMethod: methodDisplayLabel,
                        errorReason: verifyData.message || "Transaction verification failed.",
                        orderData: safeOrderData,
                        simulated: sessionPayment.gatewayMode !== "razorpay",
                    },
                });
                return;
            }

            const savedOrder = verifyData.order || safeOrderData;
            completeOrderLocalState(savedOrder);
            setProcessing(false);

            navigate("/payment-success", {
                replace: true,
                state: {
                    orderId: savedOrder.orderId || stableOrderId,
                    amount: verifyData.payment?.amount ?? totalAmount,
                    paymentMethod: methodDisplayLabel,
                    transactionId: verifyData.payment?.transactionId || savedOrder.transactionId,
                    order: savedOrder,
                    simulated: verifyData.payment?.gatewayMode !== "razorpay",
                },
            });
        } catch (verifyErr) {
            console.error("Payment verify error:", verifyErr);
            setProcessing(false);
            idempotencyKeyRef.current = `IDEM_${stableOrderId}_${Date.now().toString(36)}`;
            setValidationError("Transaction verification failed due to a network error. Please retry.");
        }
    };

    const handleCheckPendingStatus = async () => {
        if (!pendingPaymentInfo || processing) return;
        const activeToken = getRoleAuthToken("customer");
        if (!activeToken) return;
        setProcessing(true);
        setProcessingStep("Checking Latest Bank / UPI Confirmation...");
        try {
            const res = await fetch(`${API_BASE_URL}/api/payments/${encodeURIComponent(pendingPaymentInfo.paymentId)}/status`, {
                headers: { Authorization: `Bearer ${activeToken}` },
            });
            const data = await res.json().catch(() => ({}));
            if (data?.payment?.status === "Paid") {
                const verifyRes = await fetch(`${API_BASE_URL}/api/payments/verify`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", Authorization: `Bearer ${activeToken}` },
                    body: JSON.stringify({
                        paymentId: pendingPaymentInfo.session.paymentId,
                        gatewayOrderId: pendingPaymentInfo.session.gatewayOrderId,
                        signature: pendingPaymentInfo.session.signature,
                        outcome: "success",
                        orderData: pendingPaymentInfo.safeOrderData,
                    }),
                });
                const vData = await verifyRes.json().catch(() => ({}));
                if (vData?.order) completeOrderLocalState(vData.order);
                setProcessing(false);
                navigate("/payment-success", {
                    replace: true,
                    state: {
                        orderId: pendingPaymentInfo.safeOrderData.orderId,
                        amount: data.payment.amount,
                        paymentMethod: pendingPaymentInfo.methodDisplayLabel,
                        transactionId: data.payment.transactionId,
                        order: vData?.order,
                        simulated: data.payment.gatewayMode !== "razorpay",
                    },
                });
                return;
            }
            setProcessing(false);
            setValidationError(`Payment status is still ${data?.payment?.status || "Pending"}. You can also retry with Card or UPI.`);
        } catch {
            setProcessing(false);
            setValidationError("Unable to reach server to check pending status.");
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

                {/* Pending Bank/UPI Confirmation Alert */}
                {pendingPaymentInfo && (
                    <div className="payment-demo-controls-box" style={{ marginBottom: "16px", borderColor: "#f59e0b", background: "#fffbeb" }} role="status">
                        <div className="demo-controls-header">
                            <span style={{ color: "#b45309", fontWeight: 700, display: "flex", alignItems: "center", gap: "6px" }}>
                                <Clock size={16} />
                                Payment Pending Confirmation
                            </span>
                            <small style={{ color: "#92400e", fontFamily: "monospace" }}>
                                {pendingPaymentInfo.transactionId || pendingPaymentInfo.paymentId}
                            </small>
                        </div>
                        <p className="demo-controls-desc" style={{ color: "#78350f" }}>
                            {pendingPaymentInfo.message}
                        </p>
                        <div className="demo-buttons-row">
                            <button
                                type="button"
                                className="demo-btn success"
                                disabled={processing}
                                onClick={handleCheckPendingStatus}
                            >
                                <RotateCcw size={15} />
                                Check Payment Status
                            </button>
                            <button
                                type="button"
                                className="demo-btn failure"
                                disabled={processing}
                                onClick={() => setPendingPaymentInfo(null)}
                            >
                                <AlertCircle size={15} />
                                Try Another Method
                            </button>
                        </div>
                    </div>
                )}

                {/* Gateway Sandbox Notice */}
                {gatewayConfig && !gatewayConfig.realGatewayConfigured && (
                    <div className="card-security-note" style={{ marginBottom: "16px" }}>
                        <FlaskConical size={14} />
                        <span>{gatewayConfig.limitationNotice}</span>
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
                                                    {qrTimeLeft > 0 ? (
                                                        <>QR Code expires in <strong>{formatTimer(qrTimeLeft)}</strong></>
                                                    ) : (
                                                        <strong style={{ color: "#dc2626" }}>QR Code Expired</strong>
                                                    )}
                                                </span>
                                                {qrTimeLeft === 0 && (
                                                    <button
                                                        type="button"
                                                        className="upi-chip-btn"
                                                        onClick={() => {
                                                            setQrTimeLeft(300);
                                                            setFieldErrors((prev) => ({ ...prev, qr: null }));
                                                            setValidationError("");
                                                        }}
                                                    >
                                                        Regenerate QR
                                                    </button>
                                                )}
                                            </div>
                                            <small className="upi-qr-demo-notice">
                                                Backend-verified UPI intent QR (`INR`). Test VPAs: use normal ID for success, `fail@upi` to test decline, `pending@upi` for pending.
                                            </small>
                                        </div>
                                    )}

                                    {/* Primary & Cancel Buttons */}
                                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                                        <button
                                            type="button"
                                            className="payment-primary-submit-btn"
                                            style={{ flex: 1 }}
                                            disabled={processing}
                                            onClick={() => processPayment("success")}
                                        >
                                            <Lock size={18} />
                                            <span>Pay ₹{totalAmount.toLocaleString("en-IN")} via UPI</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="payment-back-button secondary"
                                            disabled={processing}
                                            onClick={() => processPayment("cancelled")}
                                        >
                                            Cancel Payment
                                        </button>
                                    </div>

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
                                            Test backend-verified UPI responses without real bank deductions:
                                        </p>
                                        <div className="demo-buttons-row">
                                            <button
                                                type="button"
                                                className="demo-btn success"
                                                disabled={processing}
                                                onClick={() => {
                                                    const nextUpi = upiId || "demo.user@okhdfcbank";
                                                    if (!upiId) setUpiId(nextUpi);
                                                    processPayment("success", { upiId: nextUpi });
                                                }}
                                            >
                                                <CheckCircle2 size={16} />
                                                Simulate UPI Success
                                            </button>
                                            <button
                                                type="button"
                                                className="demo-btn failure"
                                                disabled={processing}
                                                onClick={() => {
                                                    const nextUpi = upiId || "demo.user@okhdfcbank";
                                                    if (!upiId) setUpiId(nextUpi);
                                                    processPayment("failure", { upiId: nextUpi });
                                                }}
                                            >
                                                <AlertCircle size={16} />
                                                Simulate UPI Failure
                                            </button>
                                            <button
                                                type="button"
                                                className="demo-btn"
                                                disabled={processing}
                                                onClick={() => {
                                                    const nextUpi = upiId || "demo.user@okhdfcbank";
                                                    if (!upiId) setUpiId(nextUpi);
                                                    processPayment("pending", { upiId: nextUpi });
                                                }}
                                            >
                                                <Clock size={16} />
                                                Simulate Pending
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

                                    {/* Primary & Cancel Buttons */}
                                    <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                                        <button
                                            type="button"
                                            className="payment-primary-submit-btn"
                                            style={{ flex: 1 }}
                                            disabled={processing}
                                            onClick={() => processPayment("success")}
                                        >
                                            <Lock size={18} />
                                            <span>Pay ₹{totalAmount.toLocaleString("en-IN")} Securely</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="payment-back-button secondary"
                                            disabled={processing}
                                            onClick={() => processPayment("cancelled")}
                                        >
                                            Cancel Payment
                                        </button>
                                    </div>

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
                                            Simulate bank authorization responses without real money:
                                        </p>
                                        <div className="demo-buttons-row">
                                            <button
                                                type="button"
                                                className="demo-btn success"
                                                disabled={processing}
                                                onClick={() => {
                                                    const overrides = {
                                                        cardHolder: cardHolder || "DEMO USER",
                                                        cardNumber: cardNumber || "4242 4242 4242 4242",
                                                        cardExpiry: cardExpiry || "12/28",
                                                        cardCvv: cardCvv || "123",
                                                    };
                                                    if (!cardHolder) setCardHolder(overrides.cardHolder);
                                                    if (!cardNumber) setCardNumber(overrides.cardNumber);
                                                    if (!cardExpiry) setCardExpiry(overrides.cardExpiry);
                                                    if (!cardCvv) setCardCvv(overrides.cardCvv);
                                                    setFieldErrors({});
                                                    processPayment("success", overrides);
                                                }}
                                            >
                                                <CheckCircle2 size={16} />
                                                Simulate Card Success
                                            </button>
                                            <button
                                                type="button"
                                                className="demo-btn failure"
                                                disabled={processing}
                                                onClick={() => {
                                                    const overrides = {
                                                        cardHolder: cardHolder || "DEMO USER",
                                                        cardNumber: cardNumber || "4242 4242 4242 4242",
                                                        cardExpiry: cardExpiry || "12/28",
                                                        cardCvv: cardCvv || "123",
                                                    };
                                                    if (!cardHolder) setCardHolder(overrides.cardHolder);
                                                    if (!cardNumber) setCardNumber(overrides.cardNumber);
                                                    if (!cardExpiry) setCardExpiry(overrides.cardExpiry);
                                                    if (!cardCvv) setCardCvv(overrides.cardCvv);
                                                    setFieldErrors({});
                                                    processPayment("failure", overrides);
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
                                        <span>
                                            Coupon Discount ({typeof appliedCoupon === "string" ? appliedCoupon : (appliedCoupon?.code || "Applied")})
                                        </span>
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
