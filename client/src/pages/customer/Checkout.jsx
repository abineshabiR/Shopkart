import {
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    Link,
    useNavigate,
    useLocation,
} from "react-router-dom";

import {
    Truck,
    CreditCard,
    Smartphone,
    Banknote,
    Coins,
    ShieldCheck,
    Lock,
    RotateCcw,
    CheckCircle2,
    AlertCircle,
    ArrowRight,
    ArrowLeft,
    Check,
    Plus,
    Phone,
    ShoppingBag,
    Loader2,
} from "lucide-react";

import API_BASE_URL from "../../config/api";
import { getProductImage } from "../../utils/customerProductImages";
import { getCustomerCart, saveCustomerCart } from "../../utils/userStorage";
import { getRoleAuthToken } from "../../services/socketClient";
import CustomerHeader from "./CustomerHeader";

import "./Checkout.css";
import "./HomeFooter.css";

const getCustomerRewardCoinsKey = (email) => {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    return normalizedEmail
        ? `shopkartRewardCoins_${encodeURIComponent(normalizedEmail)}`
        : "shopkartRewardCoins";
};

const getOrderCustomerEmail = (order) => {
    return String(
        order?.customer?.email ||
        order?.customerEmail ||
        order?.email ||
        ""
    ).trim().toLowerCase();
};

const calculateCustomerRewardCoins = (orders, email) => {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!normalizedEmail || !Array.isArray(orders)) {
        return 0;
    }

    return Math.max(
        0,
        orders
            .filter((order) => getOrderCustomerEmail(order) === normalizedEmail)
            .reduce(
                (balance, order) =>
                    balance +
                    Number(order?.rewardCoinsEarned || 0) -
                    Number(order?.rewardCoinsUsed || 0),
                0
            )
    );
};

const getDeliveryDetails = (option) => {
    const today = new Date();

    const formatDate = (date) =>
        date.toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
        });

    if (option === "Same day delivery") {
        return {
            label: "Get it today",
            date: formatDate(today),
            description: "Order before 2 PM for doorstep delivery today",
        };
    }

    if (option === "Express delivery") {
        const date = new Date(today);
        date.setDate(date.getDate() + 2);
        return {
            label: `Get it by ${formatDate(date)}`,
            date: formatDate(date),
            description: "Priority express air shipping across major metro cities",
        };
    }

    const date = new Date(today);
    date.setDate(date.getDate() + 5);
    return {
        label: `Get it by ${formatDate(date)}`,
        date: formatDate(date),
        description: "Standard reliable surface transit across India",
    };
};

const getDeliveryCost = (option) => {
    if (option === "Express delivery") return 99;
    if (option === "Same day delivery") return 149;
    return 0; // Standard free delivery
};

function Checkout() {
    const navigate = useNavigate();
    const location = useLocation();

    // =========================================================
    // CART & USER STATE
    // =========================================================
    const [cart, setCart] = useState([]);
    const [checkoutMode, setCheckoutMode] = useState("cart");
    const [currentUser, setCurrentUser] = useState(null);

    // Delivery Address fields
    const [savedAddresses, setSavedAddresses] = useState([]);
    const [selectedAddressId, setSelectedAddressId] = useState("");
    const [isNewAddressMode, setIsNewAddressMode] = useState(false);
    const [saveAddressToAccount, setSaveAddressToAccount] = useState(true);

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [address, setAddress] = useState("");
    const [city, setCity] = useState("");
    const [stateVal, setStateVal] = useState("Karnataka");
    const [pincode, setPincode] = useState("");

    // Field-level validation errors
    const [fieldErrors, setFieldErrors] = useState({});

    // Delivery Options
    const [deliveryOption, setDeliveryOption] = useState("Standard delivery");
    const deliveryOptions = [
        "Standard delivery",
        "Express delivery",
        "Same day delivery",
    ];
    const selectedDeliveryDetails = getDeliveryDetails(deliveryOption);
    const deliveryCost = getDeliveryCost(deliveryOption);

    // Payment Method selection: "upi" | "card" | "cod"
    const [paymentMethod, setPaymentMethod] = useState("upi");

    // Reward Coins
    const [rewardCoins, setRewardCoins] = useState(0);
    const [useCoins, setUseCoins] = useState(false);

    // Coupon Code
    const [couponCode, setCouponCode] = useState("");
    const [appliedCoupon, setAppliedCoupon] = useState(null);
    const [couponDiscount, setCouponDiscount] = useState(0);
    const [couponError, setCouponError] = useState("");
    const [couponLoading, setCouponLoading] = useState(false);

    // UI state
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    // =========================================================
    // INITIALIZATION & AUTH CHECK
    // =========================================================
    useEffect(() => {
        const token = getRoleAuthToken("customer");
        if (!token) {
            navigate("/login", { replace: true, state: { from: "/checkout", ...location.state } });
            return;
        }

        // Determine if this is a direct Buy Now checkout or normal Cart checkout
        let isBuyNow = location.state?.checkoutMode === "buy_now" || Boolean(location.state?.buyNowItem);
        let buyNowItem = location.state?.buyNowItem || null;

        const currentCartSnapshot = getCustomerCart();
        if (!buyNowItem && !location.state?.checkoutMode && currentCartSnapshot.length === 0) {
            try {
                const sessionRaw = sessionStorage.getItem("shopkart_buynow_checkout");
                if (sessionRaw) {
                    buyNowItem = JSON.parse(sessionRaw);
                    isBuyNow = true;
                }
            } catch (err) {
                console.warn("Session Buy Now parse warning:", err);
            }
        } else if (location.state?.checkoutMode === "cart") {
            try {
                sessionStorage.removeItem("shopkart_buynow_checkout");
            } catch {
                // ignore
            }
        }

        let checkoutItems = [];
        let activeMode = "cart";

        if (isBuyNow && buyNowItem) {
            checkoutItems = [buyNowItem];
            activeMode = "buy_now";
        } else {
            checkoutItems = Array.isArray(currentCartSnapshot) ? currentCartSnapshot : [];
            activeMode = "cart";
        }

        let savedUser = null;
        try {
            savedUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
        } catch {
            savedUser = null;
        }

        setCart(Array.isArray(checkoutItems) ? checkoutItems : []);
        setCheckoutMode(activeMode);
        setCurrentUser(savedUser);

        // Populate initial user contact details
        if (savedUser) {
            setName(savedUser.name || "");
            setEmail(savedUser.email || "");
            setPhone(savedUser.phone || "");
            setAddress(savedUser.address || "");
            setCity(savedUser.city || "");
            setPincode(savedUser.pincode || "");
        }

        // Fetch saved addresses from server with localStorage cache fallback
        const getAddressStorageKey = (u) => {
            const identifier = String(u?.email || u?.id || u?._id || "guest")
                .trim()
                .toLowerCase()
                .replace(/[^a-z0-9]/g, "_");
            return `shopkartDeliveryAddresses_${identifier}`;
        };

        const addressStorageKey = getAddressStorageKey(savedUser);
        let localAddresses = [];

        try {
            const raw = localStorage.getItem(addressStorageKey);
            if (raw) localAddresses = JSON.parse(raw);
        } catch {
            localAddresses = [];
        }

        const applyAddressFields = (addr) => {
            setSelectedAddressId(String(addr.id || addr._id || ""));
            setName(addr.name || "");
            setPhone(addr.mobile || "");
            setAddress(
                [addr.house, addr.area, addr.landmark ? `Landmark: ${addr.landmark}` : ""]
                    .filter(Boolean)
                    .join(", ")
            );
            setCity(addr.city || "");
            if (addr.state) setStateVal(addr.state);
            setPincode(addr.pincode || "");
            setFieldErrors({});
        };

        if (Array.isArray(localAddresses) && localAddresses.length > 0) {
            setSavedAddresses(localAddresses);
            const defaultAddr = localAddresses.find((a) => a.isDefaultShipping) || localAddresses[0];
            if (defaultAddr) {
                applyAddressFields(defaultAddr);
            }
        } else {
            setIsNewAddressMode(true);
        }

        // Authoritative server fetch for addresses
        fetch(`${API_BASE_URL}/api/addresses`, {
            headers: { Authorization: `Bearer ${token}` },
        })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (Array.isArray(data?.addresses) && data.addresses.length > 0) {
                    const normalized = data.addresses.map((addr) => ({
                        id: addr._id || addr.id,
                        _id: addr._id,
                        name: addr.name || addr.fullName || "",
                        mobile: addr.mobile || addr.mobileNumber || addr.phone || "",
                        house: addr.house || addr.houseNumber || addr.addressLine1 || addr.street || "",
                        area: addr.area || addr.addressLine2 || "",
                        landmark: addr.landmark || "",
                        city: addr.city || "",
                        state: addr.state || "Karnataka",
                        pincode: addr.pincode || addr.postalCode || addr.pin || "",
                        label: addr.label || addr.addressType || "Home",
                        isDefaultShipping: Boolean(addr.isDefaultShipping || addr.isDefault),
                    }));
                    setSavedAddresses(normalized);
                    setIsNewAddressMode(false);
                    try {
                        localStorage.setItem(addressStorageKey, JSON.stringify(normalized));
                    } catch (err) {
                        console.warn("Address cache write error:", err);
                    }

                    const defaultAddr = normalized.find((a) => a.isDefaultShipping) || normalized[0];
                    if (defaultAddr) {
                        applyAddressFields(defaultAddr);
                    }
                }
            })
            .catch(() => {});

        // Load Reward Coins calculation
        try {
            const savedOrders = JSON.parse(localStorage.getItem("shopkartOrders") || "[]");
            const currentEmail = String(savedUser?.email || "").trim().toLowerCase();
            const coins = calculateCustomerRewardCoins(savedOrders, currentEmail);
            const coinsKey = getCustomerRewardCoinsKey(currentEmail);
            localStorage.setItem(coinsKey, String(coins));
            setRewardCoins(coins);
        } catch {
            setRewardCoins(0);
        }
    }, [navigate]);

    // Helper to populate form fields from a saved address object
    const applyAddressToForm = (addr) => {
        setSelectedAddressId(String(addr.id || addr._id || ""));
        setName(addr.name || "");
        setPhone(addr.mobile || "");
        setAddress(
            [addr.house, addr.area, addr.landmark ? `Landmark: ${addr.landmark}` : ""]
                .filter(Boolean)
                .join(", ")
        );
        setCity(addr.city || "");
        if (addr.state) setStateVal(addr.state);
        setPincode(addr.pincode || "");
        setFieldErrors({});
    };

    // =========================================================
    // TOTALS & SAVINGS CALCULATIONS
    // =========================================================
    const totalAmount = useMemo(() => {
        return cart.reduce(
            (total, product) =>
                total + Number(product.price || 0) * Number(product.quantity || 1),
            0
        );
    }, [cart]);

    const itemCount = useMemo(() => {
        return cart.reduce(
            (total, product) => total + Number(product.quantity || 1),
            0
        );
    }, [cart]);

    const maximumCoinsUsable = Math.min(rewardCoins, Math.floor(totalAmount));
    const coinsUsed = useCoins ? maximumCoinsUsable : 0;

    const finalAmount = Math.max(
        0,
        totalAmount + deliveryCost - coinsUsed - couponDiscount
    );

    const earnedCoins = Math.floor(finalAmount / 10);

    // =========================================================
    // COUPON APPLICATION
    // =========================================================
    const applyCoupon = async (codeToApply) => {
        const code = String(codeToApply || couponCode).trim().toUpperCase();
        if (!code) {
            setCouponError("Please enter a coupon code.");
            return;
        }

        setCouponLoading(true);
        setCouponError("");

        try {
            const res = await fetch(`${API_BASE_URL}/api/coupons/validate`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code, orderTotal: totalAmount }),
            });

            const data = await res.json();
            if (data.success && data.coupon) {
                setAppliedCoupon(data.coupon);
                setCouponDiscount(Number(data.discountAmount ?? data.discount ?? 0));
                setCouponError("");
            } else {
                setAppliedCoupon(null);
                setCouponDiscount(0);
                setCouponError(data.message || "Invalid or ineligible coupon code.");
            }
        } catch {
            // Local fallback check
            try {
                const localCoupons = JSON.parse(
                    localStorage.getItem("shopkartCoupons") || "[]"
                );
                const found = localCoupons.find(
                    (c) => String(c.code).trim().toUpperCase() === code
                );
                if (found && (found.status === "Active" || !found.status)) {
                    const minOrder = Number(found.minimumOrder || found.minPurchaseAmount || 0);
                    if (totalAmount < minOrder) {
                        setCouponError(
                            `Order must be at least ₹${minOrder} to apply this coupon.`
                        );
                        return;
                    }
                    let disc = 0;
                    if (found.discountType === "percentage") {
                        disc = Math.round((totalAmount * Number(found.discountValue || 0)) / 100);
                        if (found.maximumDiscount) {
                            disc = Math.min(disc, Number(found.maximumDiscount));
                        }
                    } else {
                        disc = Number(found.discountValue || 0);
                    }
                    disc = Math.min(disc, totalAmount);
                    setAppliedCoupon(found);
                    setCouponDiscount(disc);
                    setCouponError("");
                } else {
                    setCouponError("Invalid coupon code.");
                }
            } catch {
                setCouponError("Could not validate coupon.");
            }
        } finally {
            setCouponLoading(false);
        }
    };

    const removeCoupon = () => {
        setAppliedCoupon(null);
        setCouponDiscount(0);
        setCouponCode("");
        setCouponError("");
    };

    // =========================================================
    // FIELD-LEVEL VALIDATION
    // =========================================================
    const validateForm = () => {
        const errors = {};

        if (!name.trim()) {
            errors.name = "Full name is required.";
        }

        if (!email.trim()) {
            errors.email = "Email address is required.";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            errors.email = "Please enter a valid email address.";
        }

        if (!phone.trim()) {
            errors.phone = "Phone number is required.";
        } else if (!/^\d{10}$/.test(phone.trim())) {
            errors.phone = "Please enter a valid 10-digit mobile number.";
        }

        if (!address.trim()) {
            errors.address = "Complete street / house address is required.";
        } else if (address.trim().length < 6) {
            errors.address = "Address should be at least 6 characters.";
        }

        if (!city.trim()) {
            errors.city = "City is required.";
        }

        if (!pincode.trim()) {
            errors.pincode = "6-digit pincode is required.";
        } else if (!/^\d{6}$/.test(pincode.trim())) {
            errors.pincode = "Please enter a valid 6-digit postal pincode.";
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    // Real-time error clearance on field change
    const handleFieldChange = (field, setter, value) => {
        setter(value);
        if (fieldErrors[field]) {
            setFieldErrors((prev) => {
                const next = { ...prev };
                delete next[field];
                return next;
            });
        }
    };

    // =========================================================
    // PLACE ORDER / CONTINUE TO PAYMENT
    // =========================================================
    const handleCheckoutSubmit = async (event) => {
        event.preventDefault();
        setError("");

        if (cart.length === 0) {
            setError("Your cart is empty. Please add items to your cart before checkout.");
            return;
        }

        if (!validateForm()) {
            setError("Please correct the highlighted fields before proceeding.");
            return;
        }

        const token = getRoleAuthToken("customer");
        if (!token) {
            setError("Authentication is required. Redirecting to login...");
            navigate("/login", { state: { from: "/checkout" } });
            return;
        }

        setLoading(true);

        const orderId = `SK${Date.now().toString().slice(-10)}`;
        const orderDate = new Date();
        const replacementDate = new Date(orderDate);
        replacementDate.setDate(replacementDate.getDate() + 7);

        const trackingId = `TRK${Date.now().toString().slice(-10)}IN`;

        const order = {
            orderId,
            customer: {
                name: name.trim(),
                email: email.trim(),
                phone: phone.trim(),
                address: address.trim(),
                city: city.trim(),
                state: stateVal.trim(),
                pincode: pincode.trim(),
            },
            products: cart,
            checkoutMode,
            deliveryOption,
            deliveryCost,
            selectedAddressId: selectedAddressId || undefined,
            expectedDeliveryDate: selectedDeliveryDetails.date,
            subtotalAmount: totalAmount,
            rewardCoinsUsed: coinsUsed,
            rewardCoinsEarned: earnedCoins,
            couponCode: appliedCoupon ? (typeof appliedCoupon === "string" ? appliedCoupon : appliedCoupon.code) : null,
            appliedCoupon: appliedCoupon ? (typeof appliedCoupon === "string" ? appliedCoupon : appliedCoupon.code) : null,
            couponDiscount: couponDiscount || 0,
            totalAmount: finalAmount,
            paymentMethod,
            paymentStatus: paymentMethod === "cod" ? "Pending" : "Paid",
            orderStatus: "Order Placed",
            trackingId,
            trackingLocation: "Bangalore, Karnataka",
            createdAt: orderDate.toISOString(),
            replacementUntil: replacementDate.toISOString(),
            trackingHistory: [
                {
                    status: "Order Placed",
                    location: "Bangalore, Karnataka",
                    date: orderDate.toISOString(),
                    completed: true,
                },
                {
                    status: "Processing",
                    location: "Bangalore, Karnataka",
                    date: null,
                    completed: false,
                },
                {
                    status: "Shipped",
                    location: "Bangalore, Karnataka",
                    date: null,
                    completed: false,
                },
                {
                    status: "Out for Delivery",
                    location: city.trim(),
                    date: null,
                    completed: false,
                },
                {
                    status: "Delivered",
                    location: city.trim(),
                    date: null,
                    completed: false,
                },
            ],
        };

        // Optionally save address to server if user opted in
        if (saveAddressToAccount && isNewAddressMode && token) {
            fetch(`${API_BASE_URL}/api/addresses`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    fullName: name.trim(),
                    mobileNumber: phone.trim(),
                    houseNumber: address.trim(),
                    city: city.trim(),
                    state: stateVal.trim(),
                    pincode: pincode.trim(),
                    addressType: "Home",
                }),
            }).catch(() => {});
        }

        // =====================================================
        // ONLINE PAYMENTS (UPI & CARD) -> REDIRECT TO /payment
        // =====================================================
        if (paymentMethod === "upi" || paymentMethod === "card") {
            setLoading(false);
            sessionStorage.setItem("shopkart_pending_checkout", JSON.stringify(order));
            navigate("/payment", {
                state: {
                    orderData: order,
                    preferredMethod: paymentMethod,
                    checkoutMode,
                },
            });
            return;
        }

        // =====================================================
        // CASH ON DELIVERY (COD) -> DIRECT ORDER CREATION
        // =====================================================
        let finalOrderId = orderId;
        let confirmedOrder = order;

        try {
            const response = await fetch(`${API_BASE_URL}/api/orders`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ order }),
            });

            const data = await response.json();

            if (!response.ok) {
                setLoading(false);
                setError(data.message || "Failed to create order. Please try again.");
                return;
            }

            if (data?.order) {
                confirmedOrder = data.order;
                finalOrderId =
                    confirmedOrder.orderId ||
                    confirmedOrder.id ||
                    confirmedOrder._id ||
                    orderId;
            }
        } catch (serverErr) {
            console.error("Order creation failed:", serverErr);
            setLoading(false);
            setError("Connection to order server failed. Please try again.");
            return;
        }

        // Cache order locally
        try {
            const existingOrders = JSON.parse(
                localStorage.getItem("shopkartOrders") || "[]"
            );
            localStorage.setItem(
                "shopkartOrders",
                JSON.stringify([
                    ...existingOrders.filter((o) => (o.orderId || o.id) !== finalOrderId),
                    confirmedOrder,
                ])
            );
            window.dispatchEvent(new Event("shopkart-orders-updated"));
        } catch {}

        // Update reward coins in localStorage
        try {
            const coinsKey = getCustomerRewardCoinsKey(order.customer.email);
            const currentOrders = JSON.parse(
                localStorage.getItem("shopkartOrders") || "[]"
            );
            const updatedCoins = calculateCustomerRewardCoins(
                currentOrders,
                order.customer.email
            );
            localStorage.setItem(coinsKey, String(updatedCoins));
        } catch {}

        // Save last used customer profile
        try {
            const savedUser = JSON.parse(
                localStorage.getItem("shopkartUser") || "{}"
            );
            localStorage.setItem(
                "shopkartUser",
                JSON.stringify({
                    ...savedUser,
                    name: name.trim(),
                    email: email.trim(),
                    phone: phone.trim(),
                    address: address.trim(),
                    city: city.trim(),
                    pincode: pincode.trim(),
                })
            );
        } catch {}

        // Clear appropriate session/cart state based on checkout mode
        if (checkoutMode === "buy_now") {
            try {
                sessionStorage.removeItem("shopkart_buynow_checkout");
                sessionStorage.removeItem("shopkart_pending_checkout");
            } catch {}
            // Notice: Persistent customer cart remains completely untouched!
        } else {
            // Cart checkout: clear customer cart
            saveCustomerCart([]);
            localStorage.removeItem("shopkartCart");
            window.dispatchEvent(new Event("shopkartCartChanged"));
            try {
                sessionStorage.removeItem("shopkart_pending_checkout");
            } catch {}
        }

        // WhatsApp notification (fire and forget with auth token)
        try {
            fetch(`${API_BASE_URL}/api/orders/confirm-whatsapp`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({ order: confirmedOrder }),
            }).catch(() => {});
        } catch (err) {
            console.warn("WhatsApp confirm dispatch error:", err);
        }

        setLoading(false);
        navigate(`/order-success/${finalOrderId}`, { replace: true });
    };

    // =========================================================
    // EMPTY CART VIEW
    // =========================================================
    if (cart.length === 0) {
        return (
            <div className="checkout-page">
                <CustomerHeader active="" />

                <main className="checkout-container">
                    <div className="checkout-empty-state-wrap">
                        <div className="checkout-empty-icon">
                            <ShoppingBag size={36} aria-hidden="true" />
                        </div>
                        <h2>Your Shopping Cart is Empty</h2>
                        <p>
                            You do not have any items in your cart to checkout. Explore our
                            product catalog and add your favorite items to continue.
                        </p>
                        <Link to="/home" className="checkout-empty-cta-btn">
                            <ArrowLeft size={16} aria-hidden="true" />
                            <span>Return to Shopping</span>
                        </Link>
                    </div>
                </main>

                <CheckoutFooter />
            </div>
        );
    }

    // =========================================================
    // ACTIVE CHECKOUT FORM
    // =========================================================
    return (
        <div className="checkout-page">
            <CustomerHeader active="" />

            <main className="checkout-container">
                {/* Header Row */}
                <div className="checkout-top-bar">
                    <div className="checkout-header-title-wrap">
                        <Link
                            to="/cart"
                            className="checkout-breadcrumb-back"
                            aria-label="Back to Cart"
                        >
                            <ArrowLeft size={16} aria-hidden="true" />
                            <span>Back to Cart</span>
                        </Link>
                        <h1>Secure Checkout</h1>
                    </div>

                    <div className="checkout-security-tag">
                        <ShieldCheck size={14} aria-hidden="true" />
                        <span>256-Bit SSL Encrypted &amp; Verified</span>
                    </div>
                </div>

                {/* Global Error Banner */}
                {error && (
                    <div className="checkout-global-error-banner" role="alert">
                        <AlertCircle size={18} aria-hidden="true" />
                        <span>{error}</span>
                    </div>
                )}

                <form onSubmit={handleCheckoutSubmit} noValidate>
                    <div className="checkout-main-grid">
                        {/* =================================================
                            LEFT COLUMN: STEPS
                        ================================================= */}
                        <div className="checkout-steps-column">
                            {/* STEP 1: DELIVERY ADDRESS */}
                            <section className="checkout-step-card" aria-labelledby="step-address-heading">
                                <div className="checkout-step-header">
                                    <div className="checkout-step-title-group">
                                        <div className="checkout-step-number-badge">1</div>
                                        <div>
                                            <h2 id="step-address-heading">Delivery Address</h2>
                                            <p>Where should we ship your order?</p>
                                        </div>
                                    </div>
                                    {savedAddresses.length > 0 && (
                                        <button
                                            type="button"
                                            className="checkout-toggle-new-addr-btn"
                                            onClick={() => setIsNewAddressMode(!isNewAddressMode)}
                                        >
                                            {isNewAddressMode ? (
                                                "Select Saved Address"
                                            ) : (
                                                <>
                                                    <Plus size={14} aria-hidden="true" />
                                                    Add New Address
                                                </>
                                            )}
                                        </button>
                                    )}
                                </div>

                                {/* Saved Addresses Grid */}
                                {savedAddresses.length > 0 && !isNewAddressMode && (
                                    <div className="checkout-saved-addresses-list" role="radiogroup" aria-label="Saved shipping addresses">
                                        {savedAddresses.map((addr) => {
                                            const isSelected = selectedAddressId === String(addr.id || addr._id);
                                            return (
                                                <div
                                                    key={addr.id || addr._id}
                                                    className={`checkout-saved-addr-card ${isSelected ? "selected" : ""}`}
                                                    onClick={() => applyAddressToForm(addr)}
                                                    role="radio"
                                                    aria-checked={isSelected}
                                                    tabIndex={0}
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Enter" || e.key === " ") {
                                                            applyAddressToForm(addr);
                                                        }
                                                    }}
                                                >
                                                    <div className="checkout-saved-addr-top">
                                                        <div className="checkout-saved-addr-radio-indicator">
                                                            {isSelected && <div className="checkout-saved-addr-radio-indicator-dot" />}
                                                        </div>
                                                        <span className="checkout-saved-addr-badge-type">
                                                            {addr.label || "Home"}
                                                        </span>
                                                        {addr.isDefaultShipping && (
                                                            <span className="checkout-saved-addr-badge-default">
                                                                Default
                                                            </span>
                                                        )}
                                                    </div>
                                                    <h3 className="checkout-saved-addr-name">{addr.name}</h3>
                                                    <p className="checkout-saved-addr-text">
                                                        {[addr.house, addr.area, addr.city, addr.pincode].filter(Boolean).join(", ")}
                                                    </p>
                                                    <span className="checkout-saved-addr-phone">
                                                        <Phone size={12} aria-hidden="true" />
                                                        +91 {addr.mobile}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* Manual / Edit Address Form */}
                                {(isNewAddressMode || savedAddresses.length === 0) && (
                                    <div className="checkout-address-form-wrap">
                                        {savedAddresses.length > 0 && (
                                            <h4 className="checkout-form-subtitle">Enter New Delivery Details</h4>
                                        )}

                                        <div className="checkout-form-grid">
                                            <div className="checkout-field-wrap">
                                                <label className="checkout-field-label" htmlFor="checkout-name">
                                                    Full Name <span className="required-star">*</span>
                                                </label>
                                                <input
                                                    id="checkout-name"
                                                    type="text"
                                                    className={`checkout-input ${fieldErrors.name ? "has-error" : ""}`}
                                                    placeholder="e.g. Rahul Sharma"
                                                    value={name}
                                                    onChange={(e) => handleFieldChange("name", setName, e.target.value)}
                                                    autoComplete="name"
                                                    required
                                                />
                                                {fieldErrors.name && (
                                                    <span className="checkout-field-error-msg">
                                                        <AlertCircle size={12} /> {fieldErrors.name}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="checkout-field-wrap">
                                                <label className="checkout-field-label" htmlFor="checkout-phone">
                                                    Phone Number <span className="required-star">*</span>
                                                </label>
                                                <input
                                                    id="checkout-phone"
                                                    type="tel"
                                                    className={`checkout-input ${fieldErrors.phone ? "has-error" : ""}`}
                                                    placeholder="10-digit mobile number"
                                                    value={phone}
                                                    maxLength={10}
                                                    onChange={(e) =>
                                                        handleFieldChange(
                                                            "phone",
                                                            setPhone,
                                                            e.target.value.replace(/\D/g, "")
                                                        )
                                                    }
                                                    autoComplete="tel"
                                                    required
                                                />
                                                {fieldErrors.phone && (
                                                    <span className="checkout-field-error-msg">
                                                        <AlertCircle size={12} /> {fieldErrors.phone}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="checkout-field-wrap" style={{ marginTop: "14px" }}>
                                            <label className="checkout-field-label" htmlFor="checkout-email">
                                                Email Address <span className="required-star">*</span>
                                            </label>
                                            <input
                                                id="checkout-email"
                                                type="email"
                                                className={`checkout-input ${fieldErrors.email ? "has-error" : ""}`}
                                                placeholder="Order receipt will be sent here"
                                                value={email}
                                                onChange={(e) => handleFieldChange("email", setEmail, e.target.value)}
                                                autoComplete="email"
                                                required
                                            />
                                            {fieldErrors.email && (
                                                <span className="checkout-field-error-msg">
                                                    <AlertCircle size={12} /> {fieldErrors.email}
                                                </span>
                                            )}
                                        </div>

                                        <div className="checkout-field-wrap" style={{ marginTop: "14px" }}>
                                            <label className="checkout-field-label" htmlFor="checkout-address">
                                                Street Address / House / Flat No. <span className="required-star">*</span>
                                            </label>
                                            <textarea
                                                id="checkout-address"
                                                className={`checkout-textarea ${fieldErrors.address ? "has-error" : ""}`}
                                                placeholder="Flat / House No., Apartment, Street, Landmark"
                                                value={address}
                                                onChange={(e) => handleFieldChange("address", setAddress, e.target.value)}
                                                autoComplete="street-address"
                                                required
                                            />
                                            {fieldErrors.address && (
                                                <span className="checkout-field-error-msg">
                                                    <AlertCircle size={12} /> {fieldErrors.address}
                                                </span>
                                            )}
                                        </div>

                                        <div className="checkout-form-grid" style={{ marginTop: "14px" }}>
                                            <div className="checkout-field-wrap">
                                                <label className="checkout-field-label" htmlFor="checkout-city">
                                                    City <span className="required-star">*</span>
                                                </label>
                                                <input
                                                    id="checkout-city"
                                                    type="text"
                                                    className={`checkout-input ${fieldErrors.city ? "has-error" : ""}`}
                                                    placeholder="City or Town"
                                                    value={city}
                                                    onChange={(e) => handleFieldChange("city", setCity, e.target.value)}
                                                    autoComplete="address-level2"
                                                    required
                                                />
                                                {fieldErrors.city && (
                                                    <span className="checkout-field-error-msg">
                                                        <AlertCircle size={12} /> {fieldErrors.city}
                                                    </span>
                                                )}
                                            </div>

                                            <div className="checkout-field-wrap">
                                                <label className="checkout-field-label" htmlFor="checkout-pincode">
                                                    Pincode <span className="required-star">*</span>
                                                </label>
                                                <input
                                                    id="checkout-pincode"
                                                    type="text"
                                                    inputMode="numeric"
                                                    className={`checkout-input ${fieldErrors.pincode ? "has-error" : ""}`}
                                                    placeholder="6-digit PIN"
                                                    value={pincode}
                                                    maxLength={6}
                                                    onChange={(e) =>
                                                        handleFieldChange(
                                                            "pincode",
                                                            setPincode,
                                                            e.target.value.replace(/\D/g, "")
                                                        )
                                                    }
                                                    autoComplete="postal-code"
                                                    required
                                                />
                                                {fieldErrors.pincode && (
                                                    <span className="checkout-field-error-msg">
                                                        <AlertCircle size={12} /> {fieldErrors.pincode}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <label className="checkout-save-address-check">
                                            <input
                                                type="checkbox"
                                                checked={saveAddressToAccount}
                                                onChange={(e) => setSaveAddressToAccount(e.target.checked)}
                                            />
                                            <span>Save this address to my profile for future orders</span>
                                        </label>
                                    </div>
                                )}
                            </section>

                            {/* STEP 2: DELIVERY OPTIONS */}
                            <section className="checkout-step-card" aria-labelledby="step-delivery-heading">
                                <div className="checkout-step-header">
                                    <div className="checkout-step-title-group">
                                        <div className="checkout-step-number-badge">2</div>
                                        <div>
                                            <h2 id="step-delivery-heading">Delivery Speed</h2>
                                            <p>Select when you want your shipment to arrive</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="checkout-delivery-grid" role="radiogroup" aria-label="Delivery speed options">
                                    {deliveryOptions.map((option) => {
                                        const details = getDeliveryDetails(option);
                                        const isSelected = deliveryOption === option;
                                        const cost = getDeliveryCost(option);

                                        return (
                                            <div
                                                key={option}
                                                className={`checkout-delivery-option-card ${isSelected ? "selected" : ""}`}
                                                onClick={() => setDeliveryOption(option)}
                                                role="radio"
                                                aria-checked={isSelected}
                                                tabIndex={0}
                                                onKeyDown={(e) => {
                                                    if (e.key === "Enter" || e.key === " ") {
                                                        setDeliveryOption(option);
                                                    }
                                                }}
                                            >
                                                <div className="checkout-delivery-option-top">
                                                    <div className="checkout-delivery-icon-pill">
                                                        <Truck size={18} aria-hidden="true" />
                                                    </div>
                                                    <span
                                                        className={`checkout-delivery-price-tag ${
                                                            cost === 0 ? "free-tag" : ""
                                                        }`}
                                                    >
                                                        {cost === 0 ? "FREE" : `+₹${cost}`}
                                                    </span>
                                                </div>
                                                <div>
                                                    <h3 className="checkout-delivery-title">
                                                        {option === "Standard delivery"
                                                            ? "Standard Delivery"
                                                            : option === "Express delivery"
                                                            ? "Express Delivery"
                                                            : "Same Day Delivery"}
                                                    </h3>
                                                    <p className="checkout-delivery-eta">{details.label}</p>
                                                    <p className="checkout-delivery-desc">{details.description}</p>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </section>

                            {/* STEP 3: PAYMENT METHOD */}
                            <section className="checkout-step-card" aria-labelledby="step-payment-heading">
                                <div className="checkout-step-header">
                                    <div className="checkout-step-title-group">
                                        <div className="checkout-step-number-badge">3</div>
                                        <div>
                                            <h2 id="step-payment-heading">Payment Method</h2>
                                            <p>Select your preferred mode of payment</p>
                                        </div>
                                    </div>
                                </div>

                                <div className="checkout-payment-methods-list" role="radiogroup" aria-label="Payment methods">
                                    {/* UPI */}
                                    <div
                                        className={`checkout-payment-option-card ${
                                            paymentMethod === "upi" ? "selected" : ""
                                        }`}
                                        onClick={() => setPaymentMethod("upi")}
                                        role="radio"
                                        aria-checked={paymentMethod === "upi"}
                                        tabIndex={0}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") setPaymentMethod("upi");
                                        }}
                                    >
                                        <div className="checkout-payment-left">
                                            <div className="checkout-payment-radio-indicator">
                                                {paymentMethod === "upi" && (
                                                    <div className="checkout-payment-radio-dot" />
                                                )}
                                            </div>
                                            <div className="checkout-payment-icon-pill">
                                                <Smartphone size={20} aria-hidden="true" />
                                            </div>
                                            <div className="checkout-payment-text">
                                                <h3>UPI / QR Code / NetBanking</h3>
                                                <p>Google Pay, PhonePe, Paytm, BHIM, or any UPI App</p>
                                            </div>
                                        </div>
                                        <div className="checkout-payment-badges">
                                            <span className="checkout-pay-badge">GPay</span>
                                            <span className="checkout-pay-badge">PhonePe</span>
                                            <span className="checkout-pay-badge">Paytm</span>
                                        </div>
                                    </div>

                                    {/* CARD */}
                                    <div
                                        className={`checkout-payment-option-card ${
                                            paymentMethod === "card" ? "selected" : ""
                                        }`}
                                        onClick={() => setPaymentMethod("card")}
                                        role="radio"
                                        aria-checked={paymentMethod === "card"}
                                        tabIndex={0}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") setPaymentMethod("card");
                                        }}
                                    >
                                        <div className="checkout-payment-left">
                                            <div className="checkout-payment-radio-indicator">
                                                {paymentMethod === "card" && (
                                                    <div className="checkout-payment-radio-dot" />
                                                )}
                                            </div>
                                            <div className="checkout-payment-icon-pill">
                                                <CreditCard size={20} aria-hidden="true" />
                                            </div>
                                            <div className="checkout-payment-text">
                                                <h3>Credit / Debit Card</h3>
                                                <p>All major Indian banks with 3D Secure OTP verification</p>
                                            </div>
                                        </div>
                                        <div className="checkout-payment-badges">
                                            <span className="checkout-pay-badge">Visa</span>
                                            <span className="checkout-pay-badge">MasterCard</span>
                                            <span className="checkout-pay-badge">RuPay</span>
                                        </div>
                                    </div>

                                    {/* CASH ON DELIVERY */}
                                    <div
                                        className={`checkout-payment-option-card ${
                                            paymentMethod === "cod" ? "selected" : ""
                                        }`}
                                        onClick={() => setPaymentMethod("cod")}
                                        role="radio"
                                        aria-checked={paymentMethod === "cod"}
                                        tabIndex={0}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") setPaymentMethod("cod");
                                        }}
                                    >
                                        <div className="checkout-payment-left">
                                            <div className="checkout-payment-radio-indicator">
                                                {paymentMethod === "cod" && (
                                                    <div className="checkout-payment-radio-dot" />
                                                )}
                                            </div>
                                            <div className="checkout-payment-icon-pill">
                                                <Banknote size={20} aria-hidden="true" />
                                            </div>
                                            <div className="checkout-payment-text">
                                                <h3>Cash on Delivery (COD)</h3>
                                                <p>Pay cash or scan QR upon physical doorstep delivery</p>
                                            </div>
                                        </div>
                                        <span className="checkout-pay-badge">Zero Advance</span>
                                    </div>
                                </div>

                                {paymentMethod === "cod" ? (
                                    <div className="checkout-payment-note-callout">
                                        <CheckCircle2 size={16} aria-hidden="true" />
                                        <span>
                                            No advance payment needed. Our delivery executive will collect ₹
                                            {finalAmount.toLocaleString("en-IN")} at your doorstep via Cash or QR.
                                        </span>
                                    </div>
                                ) : (
                                    <div className="checkout-payment-note-callout">
                                        <Lock size={16} aria-hidden="true" />
                                        <span>
                                            You will be guided to our secure payment gateway to verify OTP and complete authentication.
                                        </span>
                                    </div>
                                )}
                            </section>
                        </div>

                        {/* =================================================
                            RIGHT COLUMN: STICKY ORDER SUMMARY
                        ================================================= */}
                        <aside className="checkout-summary-column" aria-label="Order summary and final costs">
                            <div className="checkout-summary-card">
                                <h2 className="checkout-summary-title">
                                    Order Summary
                                    <span>
                                        {itemCount} {itemCount === 1 ? "item" : "items"}
                                    </span>
                                </h2>

                                {/* Compact Items Preview */}
                                <div className="checkout-items-preview-wrap">
                                    <div className="checkout-items-preview-header">
                                        <span>Items in Cart</span>
                                        <Link to="/cart" className="checkout-edit-cart-link">
                                            Edit in Cart
                                        </Link>
                                    </div>
                                    <div className="checkout-items-scroll-list">
                                        {cart.map((product) => {
                                            const qty = Number(product.quantity) || 1;
                                            const unitPrice = Number(product.price) || 0;
                                            const itemSubtotal = unitPrice * qty;
                                            const img = getProductImage(product);

                                            return (
                                                <div
                                                    className="checkout-item-compact-row"
                                                    key={product.cartItemKey || product.id}
                                                >
                                                    <div className="checkout-item-compact-left">
                                                        <img
                                                            src={img}
                                                            alt={product.name}
                                                            className="checkout-item-compact-img"
                                                            onError={(e) => {
                                                                e.currentTarget.onerror = null;
                                                                e.currentTarget.src =
                                                                    "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=200&q=80";
                                                            }}
                                                        />
                                                        <div className="checkout-item-compact-info">
                                                            <p className="checkout-item-compact-name">
                                                                {product.name}
                                                            </p>
                                                            <div className="checkout-item-compact-meta">
                                                                Qty: {qty}
                                                                {(product.selectedColor || product.selectedStorage) && (
                                                                    <> &bull; {[product.selectedColor, product.selectedStorage].filter(Boolean).join(" ")}</>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <span className="checkout-item-compact-price">
                                                        ₹{itemSubtotal.toLocaleString("en-IN")}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* Coupon Code Module */}
                                <div className="checkout-coupon-card">
                                    <div className="checkout-coupon-title-row">
                                        <span>Have a Coupon?</span>
                                    </div>

                                    {!appliedCoupon ? (
                                        <div className="checkout-coupon-input-group">
                                            <input
                                                type="text"
                                                className="checkout-coupon-input"
                                                placeholder="Enter coupon code"
                                                value={couponCode}
                                                onChange={(e) => {
                                                    setCouponCode(e.target.value.toUpperCase());
                                                    setCouponError("");
                                                }}
                                                aria-label="Coupon code input"
                                            />
                                            <button
                                                type="button"
                                                className="checkout-coupon-apply-btn"
                                                onClick={() => applyCoupon(couponCode)}
                                                disabled={couponLoading || !couponCode.trim()}
                                            >
                                                {couponLoading ? "..." : "Apply"}
                                            </button>
                                        </div>
                                    ) : (
                                        <div className="checkout-coupon-applied-pill">
                                            <span>
                                                <Check size={14} style={{ display: "inline", verticalAlign: "middle", marginRight: "4px" }} />
                                                <strong>{appliedCoupon.code}</strong> applied (-₹{couponDiscount.toLocaleString("en-IN")})
                                            </span>
                                            <button
                                                type="button"
                                                className="checkout-coupon-remove-btn"
                                                onClick={removeCoupon}
                                                aria-label="Remove applied coupon"
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    )}

                                    {couponError && (
                                        <p className="checkout-coupon-err" role="alert">
                                            {couponError}
                                        </p>
                                    )}
                                </div>

                                {/* Reward Coins Module */}
                                {rewardCoins > 0 && (
                                    <div className="checkout-coins-card">
                                        <div className="checkout-coins-header">
                                            <Coins size={16} aria-hidden="true" />
                                            <span>ShopKart Reward Coins</span>
                                        </div>
                                        <label className="checkout-coins-redeem-label">
                                            <input
                                                type="checkbox"
                                                checked={useCoins}
                                                onChange={(e) => setUseCoins(e.target.checked)}
                                            />
                                            <span>
                                                Use {maximumCoinsUsable} coins (-₹{maximumCoinsUsable})
                                            </span>
                                        </label>
                                        <p className="checkout-coins-earn-hint">
                                            You will also earn <strong>{earnedCoins}</strong> new reward coins on this order!
                                        </p>
                                    </div>
                                )}

                                {/* Price Lines Breakdown */}
                                <div className="checkout-price-lines">
                                    <div className="checkout-price-row">
                                        <span>Items Subtotal</span>
                                        <strong>₹{totalAmount.toLocaleString("en-IN")}</strong>
                                    </div>

                                    <div className="checkout-price-row">
                                        <span>Delivery ({deliveryOption})</span>
                                        <strong className={deliveryCost === 0 ? "free-delivery-badge" : ""}>
                                            {deliveryCost === 0 ? "FREE" : `+₹${deliveryCost}`}
                                        </strong>
                                    </div>

                                    {couponDiscount > 0 && (
                                        <div className="checkout-price-row">
                                            <span>Coupon Discount</span>
                                            <strong className="discount-amount">
                                                - ₹{couponDiscount.toLocaleString("en-IN")}
                                            </strong>
                                        </div>
                                    )}

                                    {coinsUsed > 0 && (
                                        <div className="checkout-price-row">
                                            <span>Coins Redeemed</span>
                                            <strong className="discount-amount">
                                                - ₹{coinsUsed.toLocaleString("en-IN")}
                                            </strong>
                                        </div>
                                    )}
                                </div>

                                <div className="checkout-summary-divider" />

                                <div className="checkout-total-row">
                                    <div className="checkout-total-label">
                                        <h3>Total Amount</h3>
                                        <p>Inclusive of all taxes &amp; fees</p>
                                    </div>
                                    <span className="checkout-total-value">
                                        ₹{finalAmount.toLocaleString("en-IN")}
                                    </span>
                                </div>

                                {/* Primary CTA Button */}
                                <button
                                    type="submit"
                                    className="checkout-submit-cta-btn"
                                    disabled={loading || cart.length === 0}
                                    aria-label={
                                        paymentMethod === "cod"
                                            ? "Confirm and place Cash on Delivery order"
                                            : "Proceed to secure online payment"
                                    }
                                >
                                    {loading ? (
                                        <>
                                            <Loader2 size={18} className="spin" aria-hidden="true" />
                                            <span>Processing Order...</span>
                                        </>
                                    ) : paymentMethod === "cod" ? (
                                        <>
                                            <span>Place Order (Cash on Delivery)</span>
                                            <CheckCircle2 size={18} aria-hidden="true" />
                                        </>
                                    ) : (
                                        <>
                                            <span>Proceed to Payment</span>
                                            <ArrowRight size={18} aria-hidden="true" />
                                        </>
                                    )}
                                </button>

                                {/* Trust Assurances */}
                                <div className="checkout-trust-column">
                                    <div className="checkout-trust-row">
                                        <ShieldCheck size={16} aria-hidden="true" />
                                        <span>100% Purchase Protection Guarantee</span>
                                    </div>
                                    <div className="checkout-trust-row">
                                        <Lock size={16} aria-hidden="true" />
                                        <span>256-Bit SSL Bank-Grade Encryption</span>
                                    </div>
                                    <div className="checkout-trust-row">
                                        <RotateCcw size={16} aria-hidden="true" />
                                        <span>7-Day Easy Doorstep Replacement</span>
                                    </div>
                                </div>
                            </div>
                        </aside>
                    </div>
                </form>
            </main>

            <CheckoutFooter />
        </div>
    );
}

/* =========================================================
   APPROVED SHARED FOOTER (PHASE 1.5 COMPLIANT)
========================================================= */
function CheckoutFooter() {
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

export default Checkout;