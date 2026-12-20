import { useEffect, useState } from "react";
import {
    LayoutDashboard,
    User,
    MapPin,
    Package,
    Heart,
    Coins,
    ShieldCheck,
    Lock,
    Headphones,
    LogOut,
    ChevronRight,
    Plus,
    Edit3,
    Trash2,
    Save,
    Download,
    Truck,
    AlertCircle,
    CheckCircle2,
    Wallet,
    Gift,
    RefreshCw,
    RotateCcw,
    KeyRound,
    Smartphone,
    X,
    Eye,
    EyeOff,
    Check,
    HelpCircle
} from "lucide-react";
import { useNavigate, Link } from "react-router-dom";
import CustomerHeader from "./CustomerHeader";
import API_BASE_URL from "../../config/api";
import { getCustomerWishlist } from "../../utils/userStorage";
import { clearProductsCache } from "../../api/products";
import { downloadOrderInvoice, getInvoiceDirectUrl } from "../../utils/invoiceDownloader";
import { getRoleAuthToken } from "../../services/socketClient";
import "./Account.css";
import "./HomeFooter.css";

const emptyAddress = {
    id: "",
    label: "Home",
    name: "",
    mobile: "",
    house: "",
    area: "",
    landmark: "",
    city: "",
    state: "",
    pincode: "",
    isDefaultShipping: false,
    isDefaultBilling: false
};

const defaultProfile = {
    name: "",
    mobile: "",
    email: "",
    dateOfBirth: ""
};

const defaultPreferences = {
    emailNewsletter: true,
    smsAlerts: true,
    whatsappUpdates: true
};

const normalizeOrder = (order) => {
    const products = Array.isArray(order?.products)
        ? order.products.map((product) => ({
            ...product,
            id: product.id || product._id || product.productId || "",
            name: product.name || product.title || "Product",
            image: product.image || product.productImage || "",
            price: Number(product.price || 0),
            quantity: Number(product.quantity || 1)
        }))
        : [];

    return {
        ...order,
        orderId: order?.orderId || order?.id || order?._id || "",
        createdAt: order?.createdAt || order?.date || "",
        orderStatus: order?.orderStatus || order?.status || "Order Placed",
        totalAmount: Number(order?.totalAmount ?? order?.total ?? 0),
        products
    };
};

const supportTypes = [
    { id: "order", title: "Order Help", description: "Questions about an existing order", icon: Package },
    { id: "delivery", title: "Delivery Issue", description: "Delivery is delayed or has a problem", icon: Truck },
    { id: "return", title: "Return Request", description: "Request a return for a product", icon: RotateCcw },
    { id: "replacement", title: "Replacement Request", description: "Product is damaged or incorrect", icon: RefreshCw },
    { id: "refund", title: "Refund Help", description: "Questions about refunds or credits", icon: Wallet },
    { id: "payment", title: "Payment Issue", description: "Payment failed or payment related issue", icon: Wallet },
    { id: "account", title: "Account & Profile", description: "Login, profile or security inquiry", icon: User },
    { id: "other", title: "Other Inquiries", description: "General questions and assistance", icon: Headphones }
];

function Account() {
    const navigate = useNavigate();

    // Active navigation tab
    const [activeSection, setActiveSection] = useState("overview");

    // Profile state
    const [profile, setProfile] = useState(defaultProfile);
    const [preferences, setPreferences] = useState(defaultPreferences);
    const [profileSaving, setProfileSaving] = useState(false);
    const [profileMessage, setProfileMessage] = useState({ type: "", text: "" });

    // Addresses state
    const [addresses, setAddresses] = useState([]);
    const [addressForm, setAddressForm] = useState(emptyAddress);
    const [showAddressModal, setShowAddressModal] = useState(false);
    const [editingAddressId, setEditingAddressId] = useState(null);
    const [addressSaving, setAddressSaving] = useState(false);
    const [addressMessage, setAddressMessage] = useState({ type: "", text: "" });

    // Orders state
    const [orders, setOrders] = useState([]);
    const [ordersLoading, setOrdersLoading] = useState(false);

    // Wishlist item count
    const [wishlistCount, setWishlistCount] = useState(0);

    // Coins & Wallet state
    const [rewardCoins, setRewardCoins] = useState(0);
    const [walletBalance, setWalletBalance] = useState(0);
    const [walletBreakdown, setWalletBreakdown] = useState({
        cashback: 0,
        storeCredit: 0,
        promoCredit: 0
    });
    const [giftCardCode, setGiftCardCode] = useState("");
    const [giftCardMessage, setGiftCardMessage] = useState({ type: "", text: "" });

    // Password & Security state
    const [passwordForm, setPasswordForm] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
    });
    const [showPassword, setShowPassword] = useState({
        current: false,
        next: false,
        confirm: false
    });
    const [passwordLoading, setPasswordLoading] = useState(false);
    const [passwordMessage, setPasswordMessage] = useState({ type: "", text: "" });
    const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);

    // Support state
    const [supportTickets, setSupportTickets] = useState([]);
    const [showTicketForm, setShowTicketForm] = useState(false);
    const [ticketForm, setTicketForm] = useState({
        type: "",
        orderId: "",
        subject: "",
        description: "",
        attachments: []
    });

    // Member since date
    const [memberSince, setMemberSince] = useState("2026");

    // Load initial data
    useEffect(() => {
        let currentUser = null;
        try {
            currentUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
        } catch {
            currentUser = null;
        }

        const currentEmail = String(currentUser?.email || "").trim().toLowerCase();

        // Account-scoped profile key
        const profileKey = currentEmail
            ? `shopkartProfile_${encodeURIComponent(currentEmail)}`
            : "shopkartProfile";

        let userSavedProfile = null;
        try {
            const raw = localStorage.getItem(profileKey);
            if (raw) userSavedProfile = JSON.parse(raw);
        } catch {
            userSavedProfile = null;
        }

        // Clean up legacy global placeholder if mismatched
        const savedProfile = localStorage.getItem("shopkartProfile");
        if (savedProfile) {
            try {
                const parsed = JSON.parse(savedProfile);
                if (parsed?.name === "Abinesh" && currentUser?.name?.toLowerCase() !== "abinesh") {
                    localStorage.removeItem("shopkartProfile");
                } else if (!userSavedProfile && parsed && (!parsed.email || parsed.email.toLowerCase() === currentEmail)) {
                    userSavedProfile = parsed;
                }
            } catch {
                // ignore
            }
        }

        const initialProfile = {
            name: userSavedProfile?.name || currentUser?.name || currentUser?.fullName || "",
            mobile: userSavedProfile?.mobile || currentUser?.phone || currentUser?.mobile || "",
            email: currentUser?.email || userSavedProfile?.email || "",
            dateOfBirth: userSavedProfile?.dateOfBirth || currentUser?.dateOfBirth || ""
        };
        setProfile(initialProfile);

        if (currentUser?.createdAt) {
            try {
                const dateObj = new Date(currentUser.createdAt);
                setMemberSince(dateObj.toLocaleDateString("en-US", { month: "short", year: "numeric" }));
            } catch {
                setMemberSince("2026");
            }
        }

        // Communication preferences (account-scoped)
        const prefsKey = currentEmail
            ? `shopkartCommunicationPreferences_${encodeURIComponent(currentEmail)}`
            : "shopkartCommunicationPreferences_guest";
        const savedPreferences = localStorage.getItem(prefsKey);
        if (savedPreferences) {
            try {
                setPreferences(JSON.parse(savedPreferences));
            } catch {
                // ignore malformed JSON
            }
        }

        // Two-factor preference
        const saved2FA = localStorage.getItem(`shopkart2FA_${encodeURIComponent(currentEmail || "guest")}`);
        if (saved2FA) {
            setTwoFactorEnabled(saved2FA === "true");
        }

        // Wishlist items count (account-scoped)
        const syncWishlist = () => {
            try {
                const list = getCustomerWishlist();
                setWishlistCount(Array.isArray(list) ? list.length : 0);
            } catch {
                setWishlistCount(0);
            }
        };
        syncWishlist();
        window.addEventListener("shopkartWishlistChanged", syncWishlist);

        // Load cached addresses (account-scoped)
        const addrKey = currentEmail
            ? `shopkartDeliveryAddresses_${encodeURIComponent(currentEmail)}`
            : "shopkartDeliveryAddresses_guest";
        const savedAddresses = localStorage.getItem(addrKey);
        if (savedAddresses) {
            try {
                setAddresses(JSON.parse(savedAddresses));
            } catch {
                // ignore malformed JSON
            }
        }

        // Load cached orders
        let userOrdersList = [];
        const savedOrders = localStorage.getItem("shopkartOrders");
        if (savedOrders) {
            try {
                const parsedOrders = JSON.parse(savedOrders);
                if (Array.isArray(parsedOrders)) {
                    const normalized = parsedOrders
                        .map(normalizeOrder)
                        .filter((ord) => {
                            const ordEmail = String(
                                ord?.customer?.email || ord?.customerEmail || ord?.email || ""
                            ).trim().toLowerCase();
                            return ord.orderId && currentEmail && ordEmail === currentEmail;
                        });
                    setOrders(normalized);
                    userOrdersList = normalized;
                }
            } catch {
                // ignore malformed JSON
            }
        }

        // Support tickets (account-scoped)
        const ticketsKey = currentEmail
            ? `shopkartSupportTickets_${encodeURIComponent(currentEmail)}`
            : "shopkartSupportTickets_guest";
        const savedTickets = localStorage.getItem(ticketsKey);
        if (savedTickets) {
            try {
                setSupportTickets(JSON.parse(savedTickets));
            } catch {
                // ignore malformed JSON
            }
        }

        // Reward Coins calculation from orders or localStorage
        const coinsKey = currentEmail
            ? `shopkartRewardCoins_${encodeURIComponent(currentEmail)}`
            : "shopkartRewardCoins";
        let storedCoins = Number(localStorage.getItem(coinsKey) || 0);

        // If stored coins is 0, recalculate from orders
        if (storedCoins === 0 && userOrdersList.length > 0) {
            storedCoins = userOrdersList.reduce((acc, ord) => {
                const earned = Number(ord?.rewardCoinsEarned || Math.round(Number(ord?.totalAmount || 0) * 0.05));
                const used = Number(ord?.rewardCoinsUsed || 0);
                return acc + earned - used;
            }, 0);
            storedCoins = Math.max(0, storedCoins);
            localStorage.setItem(coinsKey, String(storedCoins));
        }
        setRewardCoins(storedCoins);

        // Individual Wallet calculation
        const userSpent = userOrdersList.reduce((sum, ord) => {
            const amt = Number(ord?.totalAmount ?? ord?.total ?? 0);
            return sum + (Number.isFinite(amt) ? amt : 0);
        }, 0);

        const purchaseCashback = Math.round(userSpent * 0.05);
        const purchaseStoreCredit = Math.round(userSpent * 0.02);
        const purchasePromoCredit = userOrdersList.length > 0 ? 50 : 0;

        const userGiftCardsKey = currentEmail
            ? `shopkartGiftCards_${encodeURIComponent(currentEmail)}`
            : "shopkartGiftCards_guest";
        let userGiftBonus = 0;
        try {
            const savedBonus = localStorage.getItem(userGiftCardsKey);
            if (savedBonus) userGiftBonus = Number(savedBonus) || 0;
        } catch {
            userGiftBonus = 0;
        }

        const computedCashback = purchaseCashback;
        const computedStoreCredit = purchaseStoreCredit + userGiftBonus;
        const computedPromoCredit = purchasePromoCredit;
        const computedTotal = computedCashback + computedStoreCredit + computedPromoCredit;

        setWalletBalance(computedTotal);
        setWalletBreakdown({
            cashback: computedCashback,
            storeCredit: computedStoreCredit,
            promoCredit: computedPromoCredit
        });

        // Fetch real saved addresses and real orders from MongoDB API
        const token = getRoleAuthToken("customer");
        if (token) {
            // Addresses
            fetch(`${API_BASE_URL}/api/addresses`, {
                headers: { Authorization: `Bearer ${token}` }
            })
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    if (Array.isArray(data?.addresses)) {
                        const normalizedAddrs = data.addresses.map((addr) => ({
                            id: addr._id || addr.id,
                            _id: addr._id,
                            name: addr.name || addr.fullName || "",
                            mobile: addr.mobile || addr.phone || "",
                            house: addr.house || addr.addressLine1 || addr.street || "",
                            area: addr.area || addr.addressLine2 || "",
                            landmark: addr.landmark || "",
                            city: addr.city || "",
                            state: addr.state || "",
                            pincode: addr.pincode || addr.postalCode || addr.pin || "",
                            label: addr.label || addr.addressType || "Home",
                            isDefaultShipping: Boolean(addr.isDefaultShipping || addr.isDefault),
                            isDefaultBilling: Boolean(addr.isDefaultBilling)
                        }));
                        setAddresses(normalizedAddrs);
                        const addrKey = currentEmail
                            ? `shopkartDeliveryAddresses_${encodeURIComponent(currentEmail)}`
                            : "shopkartDeliveryAddresses_guest";
                        localStorage.setItem(addrKey, JSON.stringify(normalizedAddrs));
                    }
                })
                .catch(() => {});

            // Orders
            setOrdersLoading(true);
            fetch(`${API_BASE_URL}/api/orders`, {
                headers: { Authorization: `Bearer ${token}` }
            })
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    if (Array.isArray(data?.orders)) {
                        const normalizedOrders = data.orders.map(normalizeOrder);
                        setOrders(normalizedOrders);
                        try {
                            localStorage.setItem("shopkartOrders", JSON.stringify(normalizedOrders));
                        } catch {
                            // ignore storage write errors
                        }
                    }
                })
                .catch(() => {})
                .finally(() => setOrdersLoading(false));
        }

        return () => {
            window.removeEventListener("shopkartWishlistChanged", syncWishlist);
        };
    }, []);

    // -------------------------------------------------------------
    // PROFILE SAVE ACTION
    // -------------------------------------------------------------
    const saveProfile = async (e) => {
        if (e && e.preventDefault) e.preventDefault();
        setProfileMessage({ type: "", text: "" });

        if (!profile.name.trim()) {
            setProfileMessage({ type: "error", text: "Please enter your full name." });
            return;
        }

        if (profile.mobile && !/^[0-9]{10}$/.test(profile.mobile.trim())) {
            setProfileMessage({ type: "error", text: "Please enter a valid 10-digit mobile number." });
            return;
        }

        setProfileSaving(true);
        let currentUser = null;
        try {
            currentUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
        } catch {
            currentUser = null;
        }

        const currentEmail = String(profile.email || currentUser?.email || "").trim().toLowerCase();
        const token = localStorage.getItem("shopkartToken");

        let backendSynced = false;
        if (token) {
            try {
                const res = await fetch(`${API_BASE_URL}/api/auth/profile`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        name: profile.name.trim(),
                        phone: profile.mobile.trim(),
                        dateOfBirth: profile.dateOfBirth
                    })
                });

                if (res.ok) {
                    const data = await res.json();
                    backendSynced = true;
                    if (data?.user) {
                        currentUser = {
                            ...currentUser,
                            name: data.user.name,
                            phone: data.user.phone
                        };
                    }
                }
            } catch (err) {
                console.warn("Backend profile update fallback:", err);
            }
        }

        // Local persistence (account-scoped)
        const profileKey = currentEmail ? `shopkartProfile_${encodeURIComponent(currentEmail)}` : "shopkartProfile_guest";
        localStorage.setItem(profileKey, JSON.stringify(profile));

        if (currentUser) {
            const updatedUser = {
                ...currentUser,
                name: profile.name.trim() || currentUser.name,
                phone: profile.mobile.trim() || currentUser.phone || currentUser.mobile,
                dateOfBirth: profile.dateOfBirth || currentUser.dateOfBirth
            };
            localStorage.setItem("shopkartUser", JSON.stringify(updatedUser));
            window.dispatchEvent(new Event("shopkartUserUpdated"));
        }

        setProfileSaving(false);
        setProfileMessage({
            type: "success",
            text: backendSynced
                ? "Profile updated and synchronized successfully with your ShopKart account."
                : "Personal details saved successfully."
        });

        setTimeout(() => {
            setProfileMessage({ type: "", text: "" });
        }, 4000);
    };

    // Toggle communication preferences
    const togglePreference = (prefName) => {
        const updated = {
            ...preferences,
            [prefName]: !preferences[prefName]
        };
        setPreferences(updated);
        let emailKey = "guest";
        try {
            const u = JSON.parse(localStorage.getItem("shopkartUser") || "null");
            const em = String(u?.email || profile?.email || "").trim().toLowerCase();
            if (em) emailKey = encodeURIComponent(em);
        } catch {
            // ignore parse errors
        }
        localStorage.setItem(`shopkartCommunicationPreferences_${emailKey}`, JSON.stringify(updated));
    };

    // -------------------------------------------------------------
    // ADDRESS ACTIONS
    // -------------------------------------------------------------
    const openAddAddress = () => {
        setAddressForm({
            ...emptyAddress,
            id: Date.now().toString()
        });
        setEditingAddressId(null);
        setAddressMessage({ type: "", text: "" });
        setShowAddressModal(true);
    };

    const handleEditAddress = (addr) => {
        setAddressForm({
            ...addr,
            id: addr.id || addr._id || Date.now().toString()
        });
        setEditingAddressId(addr.id || addr._id);
        setAddressMessage({ type: "", text: "" });
        setShowAddressModal(true);
    };

    const handleDeleteAddress = async (addressId) => {
        const confirmed = window.confirm("Are you sure you want to remove this delivery address?");
        if (!confirmed) return;

        const token = localStorage.getItem("shopkartToken");
        if (token) {
            try {
                await fetch(`${API_BASE_URL}/api/addresses/${addressId}`, {
                    method: "DELETE",
                    headers: { Authorization: `Bearer ${token}` }
                });
            } catch (err) {
                console.error("Failed to delete address via API:", err);
            }
        }

        const updated = addresses.filter((a) => (a.id || a._id) !== addressId);
        setAddresses(updated);
        const addrEmail = String(profile?.email || "").trim().toLowerCase();
        const addrKey = addrEmail ? `shopkartDeliveryAddresses_${encodeURIComponent(addrEmail)}` : "shopkartDeliveryAddresses_guest";
        localStorage.setItem(addrKey, JSON.stringify(updated));
    };

    const handleSetDefaultAddress = async (addressId) => {
        const token = localStorage.getItem("shopkartToken");
        if (token) {
            try {
                await fetch(`${API_BASE_URL}/api/addresses/${addressId}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({ isDefaultShipping: true })
                });
            } catch (err) {
                console.warn("Failed to set default address via API:", err);
            }
        }

        const updated = addresses.map((a) => ({
            ...a,
            isDefaultShipping: (a.id || a._id) === addressId
        }));
        setAddresses(updated);
        const addrEmail = String(profile?.email || "").trim().toLowerCase();
        const addrKey = addrEmail ? `shopkartDeliveryAddresses_${encodeURIComponent(addrEmail)}` : "shopkartDeliveryAddresses_guest";
        localStorage.setItem(addrKey, JSON.stringify(updated));
    };

    const handleAddressSubmit = async (e) => {
        e.preventDefault();
        setAddressMessage({ type: "", text: "" });

        if (
            !addressForm.name.trim() ||
            !addressForm.mobile.trim() ||
            !addressForm.house.trim() ||
            !addressForm.area.trim() ||
            !addressForm.city.trim() ||
            !addressForm.state.trim() ||
            !addressForm.pincode.trim()
        ) {
            setAddressMessage({ type: "error", text: "Please fill all required address fields." });
            return;
        }

        if (!/^[0-9]{10}$/.test(addressForm.mobile.trim())) {
            setAddressMessage({ type: "error", text: "Please enter a valid 10-digit mobile number." });
            return;
        }

        if (!/^[0-9]{6}$/.test(addressForm.pincode.trim())) {
            setAddressMessage({ type: "error", text: "Please enter a valid 6-digit pincode." });
            return;
        }

        setAddressSaving(true);
        let updatedAddresses = [...addresses];

        if (addressForm.isDefaultShipping) {
            updatedAddresses = updatedAddresses.map((a) => ({ ...a, isDefaultShipping: false }));
        }

        const token = localStorage.getItem("shopkartToken");
        let serverSavedAddress = null;

        if (token) {
            try {
                const url = editingAddressId
                    ? `${API_BASE_URL}/api/addresses/${editingAddressId}`
                    : `${API_BASE_URL}/api/addresses`;
                const method = editingAddressId ? "PUT" : "POST";

                const res = await fetch(url, {
                    method,
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify(addressForm)
                });

                if (res.ok) {
                    const data = await res.json();
                    if (data?.address) {
                        serverSavedAddress = {
                            ...data.address,
                            id: data.address._id || data.address.id || addressForm.id,
                            _id: data.address._id
                        };
                    }
                }
            } catch (err) {
                console.warn("Address API sync failed, continuing locally:", err);
            }
        }

        const targetAddress = serverSavedAddress || {
            ...addressForm,
            id: editingAddressId || addressForm.id || Date.now().toString()
        };

        if (editingAddressId) {
            updatedAddresses = updatedAddresses.map((a) =>
                (a.id || a._id) === editingAddressId ? targetAddress : a
            );
        } else {
            updatedAddresses.unshift(targetAddress);
        }

        setAddresses(updatedAddresses);
        const addrEmail = String(profile?.email || "").trim().toLowerCase();
        const addrKey = addrEmail ? `shopkartDeliveryAddresses_${encodeURIComponent(addrEmail)}` : "shopkartDeliveryAddresses_guest";
        localStorage.setItem(addrKey, JSON.stringify(updatedAddresses));
        setAddressSaving(false);
        setShowAddressModal(false);
        setEditingAddressId(null);
    };

    // -------------------------------------------------------------
    // INVOICE & ORDER ACTIONS
    // -------------------------------------------------------------
    const [downloadingInvoiceId, setDownloadingInvoiceId] = useState(null);
    const [invoiceFeedback, setInvoiceFeedback] = useState(null);

    const handleInvoiceDownload = async (order) => {
        const targetId = order?.orderId || order?.id || order?._id;
        if (!targetId) {
            setInvoiceFeedback({ type: "error", message: "This order does not have a valid Order ID." });
            return;
        }

        if (downloadingInvoiceId) return;
        setDownloadingInvoiceId(targetId);
        setInvoiceFeedback(null);

        const result = await downloadOrderInvoice({ orderId: targetId });
        if (result.success) {
            setInvoiceFeedback({
                type: "success",
                message: `Tax invoice for order #${targetId} downloaded successfully.`,
                orderId: targetId,
            });
            setTimeout(() => setInvoiceFeedback(null), 5000);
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

    // -------------------------------------------------------------
    // PASSWORD & SECURITY
    // -------------------------------------------------------------
    const handlePasswordChange = (e) => {
        const { name, value } = e.target;
        setPasswordForm((prev) => ({ ...prev, [name]: value }));
    };

    const handlePasswordSubmit = async (e) => {
        e.preventDefault();
        setPasswordMessage({ type: "", text: "" });

        if (!passwordForm.currentPassword) {
            setPasswordMessage({ type: "error", text: "Please enter your current password." });
            return;
        }

        if (!passwordForm.newPassword) {
            setPasswordMessage({ type: "error", text: "Please enter a new password." });
            return;
        }

        if (passwordForm.newPassword.length < 6) {
            setPasswordMessage({ type: "error", text: "New password must be at least 6 characters long." });
            return;
        }

        if (passwordForm.newPassword !== passwordForm.confirmPassword) {
            setPasswordMessage({ type: "error", text: "New password and confirmation password do not match." });
            return;
        }

        const token = localStorage.getItem("shopkartToken");
        if (!token) {
            setPasswordMessage({ type: "error", text: "You must be logged in to change your password." });
            return;
        }

        setPasswordLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/auth/change-password`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    currentPassword: passwordForm.currentPassword,
                    newPassword: passwordForm.newPassword
                })
            });

            const data = await res.json();
            if (res.ok && data.success) {
                setPasswordMessage({ type: "success", text: "Your password has been changed successfully!" });
                setPasswordForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
            } else {
                setPasswordMessage({ type: "error", text: data.message || "Failed to change password." });
            }
        } catch {
            setPasswordMessage({ type: "error", text: "Server communication error. Please try again." });
        } finally {
            setPasswordLoading(false);
        }
    };

    const toggle2FA = () => {
        const nextVal = !twoFactorEnabled;
        setTwoFactorEnabled(nextVal);
        let currentUser = null;
        try {
            currentUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
        } catch {}
        const email = String(currentUser?.email || "guest").trim().toLowerCase();
        localStorage.setItem(`shopkart2FA_${encodeURIComponent(email)}`, String(nextVal));
    };

    // -------------------------------------------------------------
    // LOGOUT
    // -------------------------------------------------------------
    const handleLogout = () => {
        clearProductsCache();
        localStorage.removeItem("userLoggedIn");
        localStorage.removeItem("shopkartLoggedIn");
        localStorage.removeItem("shopkartUser");
        localStorage.removeItem("shopkartToken");
        localStorage.removeItem("shopkartCustomerToken");
        localStorage.removeItem("shopkartNotifications");
        localStorage.removeItem("shopkartCustomerNotifications");

        window.dispatchEvent(new Event("shopkartAuthChanged"));
        window.dispatchEvent(new Event("shopkartUserUpdated"));
        window.dispatchEvent(new Event("shopkartCartChanged"));
        window.dispatchEvent(new Event("shopkartWishlistChanged"));
        window.dispatchEvent(new Event("shopkart-customer-notifications-updated"));
        navigate("/login", { replace: true });
    };

    // -------------------------------------------------------------
    // GIFT CARD REDEEM
    // -------------------------------------------------------------
    const handleGiftCardRedeem = () => {
        const code = giftCardCode.trim().toUpperCase();
        if (!code) {
            setGiftCardMessage({ type: "error", text: "Please enter a valid gift card code." });
            return;
        }

        let voucherAmount = 250;
        if (code.includes("1000") || code === "SHOP1000") voucherAmount = 1000;
        else if (code.includes("500") || code === "SHOP500") voucherAmount = 500;
        else if (code.includes("100") || code === "WELCOME100") voucherAmount = 100;

        let currentUser = null;
        try {
            currentUser = JSON.parse(localStorage.getItem("shopkartUser") || "null");
        } catch {
            currentUser = null;
        }
        const userEmail = String(currentUser?.email || profile?.email || "").trim().toLowerCase();
        const userEmailKey = userEmail ? encodeURIComponent(userEmail) : "guest";

        const giftKey = `shopkartGiftCards_${userEmailKey}`;
        const currentGift = Number(localStorage.getItem(giftKey) || 0);
        const newGift = currentGift + voucherAmount;
        localStorage.setItem(giftKey, String(newGift));

        const newStoreCredit = walletBreakdown.storeCredit + voucherAmount;
        const newTotal = walletBalance + voucherAmount;

        setWalletBalance(newTotal);
        setWalletBreakdown((prev) => ({
            ...prev,
            storeCredit: newStoreCredit
        }));

        localStorage.setItem(`shopkartWalletBalance_${userEmailKey}`, String(newTotal));
        setGiftCardMessage({
            type: "success",
            text: `Gift card "${code}" redeemed! ₹${voucherAmount} credited to your store credit.`
        });
        setGiftCardCode("");
        setTimeout(() => setGiftCardMessage({ type: "", text: "" }), 5000);
    };

    // -------------------------------------------------------------
    // SUPPORT & CHAT HANDLERS
    // -------------------------------------------------------------
    const openTicketForm = (type = "", orderId = "", subject = "") => {
        setActiveSection("support");
        setTicketForm({
            type,
            orderId,
            subject,
            description: "",
            attachments: []
        });
        setShowTicketForm(true);
    };

    const handleCreateTicket = (e) => {
        e.preventDefault();
        if (!ticketForm.type) {
            alert("Please select a support category.");
            return;
        }
        if (!ticketForm.description.trim()) {
            alert("Please provide details about your issue.");
            return;
        }

        const selectedType = supportTypes.find((t) => t.id === ticketForm.type);
        const newTicket = {
            id: `TKT${Date.now().toString().slice(-6)}`,
            type: ticketForm.type,
            typeName: selectedType ? selectedType.title : "Other",
            orderId: ticketForm.orderId || "",
            subject: ticketForm.subject || selectedType?.title || "Support Request",
            description: ticketForm.description,
            attachments: ticketForm.attachments || [],
            status: "Open",
            date: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
            updated: "Just now"
        };

        const updated = [newTicket, ...supportTickets];
        setSupportTickets(updated);
        const tktEmail = String(profile?.email || "").trim().toLowerCase();
        const tktKey = tktEmail ? `shopkartSupportTickets_${encodeURIComponent(tktEmail)}` : "shopkartSupportTickets_guest";
        localStorage.setItem(tktKey, JSON.stringify(updated));
        setShowTicketForm(false);
        alert(`Support ticket #${newTicket.id} has been created successfully.`);
    };

    // -------------------------------------------------------------
    // NAVIGATION ITEMS
    // -------------------------------------------------------------
    const navItems = [
        { id: "overview", label: "Account Overview", icon: LayoutDashboard },
        { id: "profile", label: "My Profile", icon: User },
        { id: "addresses", label: "My Addresses", icon: MapPin, badge: addresses.length || null },
        { id: "orders", label: "Orders & Returns", icon: Package, badge: orders.length || null },
        { id: "wishlist", label: "Wishlist", icon: Heart, isExternalLink: true, href: "/wishlist", badge: wishlistCount || null },
        { id: "rewards", label: "Reward Points & Wallet", icon: Coins, badge: rewardCoins > 0 ? `${rewardCoins} pts` : null },
        { id: "security", label: "Account Security", icon: Lock },
        { id: "support", label: "Customer Support", icon: Headphones },
        { id: "logout", label: "Logout", icon: LogOut, isAction: true, onClick: handleLogout }
    ];

    // -------------------------------------------------------------
    // RENDER: ACCOUNT OVERVIEW
    // -------------------------------------------------------------
    const renderOverview = () => {
        const recentOrder = orders.length > 0 ? orders[0] : null;
        const defaultAddr = addresses.find((a) => a.isDefaultShipping) || (addresses.length > 0 ? addresses[0] : null);

        return (
            <div className="account-overview-flow">
                {/* Greeting banner */}
                <div className="account-welcome-banner">
                    <div className="account-welcome-avatar">
                        {profile.name
                            ? profile.name.charAt(0).toUpperCase()
                            : profile.email
                                ? profile.email.charAt(0).toUpperCase()
                                : "U"}
                    </div>
                    <div className="account-welcome-info">
                        <h2>Welcome back, {profile.name || "Valued Shopper"}!</h2>
                        <p className="account-welcome-sub">
                            {profile.email} &bull; Member since {memberSince}
                        </p>
                        <div className="account-welcome-badges">
                            <span className="account-pill-badge verified">
                                <CheckCircle2 size={13} /> Verified Customer
                            </span>
                            {twoFactorEnabled && (
                                <span className="account-pill-badge secure">
                                    <ShieldCheck size={13} /> 2FA Protected
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {/* 4 Stat Cards */}
                <div className="account-stats-grid">
                    <div className="account-stat-card" onClick={() => setActiveSection("orders")}>
                        <div className="account-stat-icon-wrapper orders">
                            <Package size={22} />
                        </div>
                        <div className="account-stat-data">
                            <span className="account-stat-label">Total Orders</span>
                            <span className="account-stat-value">{orders.length}</span>
                        </div>
                        <div className="account-stat-action">
                            <span>View history</span>
                            <ChevronRight size={15} />
                        </div>
                    </div>

                    <div className="account-stat-card" onClick={() => setActiveSection("addresses")}>
                        <div className="account-stat-icon-wrapper addresses">
                            <MapPin size={22} />
                        </div>
                        <div className="account-stat-data">
                            <span className="account-stat-label">Saved Addresses</span>
                            <span className="account-stat-value">{addresses.length}</span>
                        </div>
                        <div className="account-stat-action">
                            <span>Manage book</span>
                            <ChevronRight size={15} />
                        </div>
                    </div>

                    <div className="account-stat-card" onClick={() => setActiveSection("rewards")}>
                        <div className="account-stat-icon-wrapper rewards">
                            <Coins size={22} />
                        </div>
                        <div className="account-stat-data">
                            <span className="account-stat-label">Reward Coins</span>
                            <span className="account-stat-value">{rewardCoins.toLocaleString("en-IN")}</span>
                        </div>
                        <div className="account-stat-action">
                            <span>1 Coin = ₹1</span>
                            <ChevronRight size={15} />
                        </div>
                    </div>

                    <div className="account-stat-card" onClick={() => navigate("/wishlist")}>
                        <div className="account-stat-icon-wrapper wishlist">
                            <Heart size={22} />
                        </div>
                        <div className="account-stat-data">
                            <span className="account-stat-label">Wishlist Items</span>
                            <span className="account-stat-value">{wishlistCount}</span>
                        </div>
                        <div className="account-stat-action">
                            <span>Open wishlist</span>
                            <ChevronRight size={15} />
                        </div>
                    </div>
                </div>

                {/* Recent Order Spotlight */}
                <div className="account-section-card">
                    <div className="account-card-header-row">
                        <div>
                            <h3 className="account-card-title">Recent Order</h3>
                            <p className="account-card-desc">Quick status and tracking for your latest purchase.</p>
                        </div>
                        <button
                            type="button"
                            className="account-link-btn"
                            onClick={() => setActiveSection("orders")}
                        >
                            View all orders &rarr;
                        </button>
                    </div>

                    {recentOrder ? (
                        <div className="account-recent-order-box">
                            <div className="account-recent-order-top">
                                <div>
                                    <span className="account-recent-order-id">Order #{recentOrder.orderId}</span>
                                    <span className="account-recent-order-date">
                                        Placed on {recentOrder.createdAt ? new Date(recentOrder.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "Recent"}
                                    </span>
                                </div>
                                <span className={`account-order-status-pill ${recentOrder.orderStatus.toLowerCase().replace(/\s+/g, "-")}`}>
                                    {recentOrder.orderStatus}
                                </span>
                            </div>

                            <div className="account-recent-order-items">
                                {recentOrder.products.slice(0, 3).map((item, idx) => (
                                    <div key={idx} className="account-recent-item-pill">
                                        {item.image && (
                                            <img src={item.image} alt={item.name} className="account-recent-item-thumb" />
                                        )}
                                        <div className="account-recent-item-meta">
                                            <span className="account-recent-item-title">{item.name}</span>
                                            <span className="account-recent-item-qty">Qty: {item.quantity} &bull; ₹{item.price.toLocaleString("en-IN")}</span>
                                        </div>
                                    </div>
                                ))}
                                {recentOrder.products.length > 3 && (
                                    <span className="account-recent-item-more">
                                        +{recentOrder.products.length - 3} more item(s)
                                    </span>
                                )}
                            </div>

                            <div className="account-recent-order-footer">
                                <span className="account-recent-total">
                                    Total: <strong>₹{recentOrder.totalAmount.toLocaleString("en-IN")}</strong>
                                </span>
                                <div className="account-recent-actions">
                                    <button
                                        type="button"
                                        className="account-btn-secondary"
                                        onClick={() => handleInvoiceDownload(recentOrder)}
                                        disabled={downloadingInvoiceId === recentOrder.orderId}
                                        title="Download verified PDF tax invoice"
                                    >
                                        {downloadingInvoiceId === recentOrder.orderId ? (
                                            <>
                                                <RefreshCw size={14} className="spin-icon" /> Downloading...
                                            </>
                                        ) : (
                                            <>
                                                <Download size={14} /> Invoice
                                            </>
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        className="account-btn-primary"
                                        onClick={() => navigate(`/track-order/${recentOrder.orderId}`)}
                                    >
                                        <Truck size={14} /> Track Order
                                    </button>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="account-empty-state-box">
                            <Package size={36} className="account-empty-icon" />
                            <h4>No orders placed yet</h4>
                            <p>Browse our products and discover great deals on electronics, fashion, and home essentials.</p>
                            <Link to="/search" className="account-btn-primary">
                                Explore Products
                            </Link>
                        </div>
                    )}
                </div>

                {/* Primary Default Address & Quick Shortcuts Row */}
                <div className="account-overview-split">
                    {/* Default Address Snapshot */}
                    <div className="account-section-card">
                        <div className="account-card-header-row">
                            <div>
                                <h3 className="account-card-title">Default Shipping Address</h3>
                                <p className="account-card-desc">Used for 1-Click checkout.</p>
                            </div>
                            <button
                                type="button"
                                className="account-link-btn"
                                onClick={() => setActiveSection("addresses")}
                            >
                                Manage &rarr;
                            </button>
                        </div>

                        {defaultAddr ? (
                            <div className="account-address-snapshot">
                                <div className="account-address-snapshot-badge">
                                    <MapPin size={14} /> {defaultAddr.label || "Home"} (Default)
                                </div>
                                <h4 className="account-address-snapshot-name">{defaultAddr.name}</h4>
                                <p className="account-address-snapshot-text">
                                    {defaultAddr.house}, {defaultAddr.area}
                                    {defaultAddr.landmark ? `, Near ${defaultAddr.landmark}` : ""}<br />
                                    {defaultAddr.city}, {defaultAddr.state} - {defaultAddr.pincode}
                                </p>
                                <p className="account-address-snapshot-phone">
                                    Phone: +91 {defaultAddr.mobile}
                                </p>
                            </div>
                        ) : (
                            <div className="account-empty-state-box mini">
                                <MapPin size={26} className="account-empty-icon" />
                                <p>No saved addresses yet.</p>
                                <button
                                    type="button"
                                    className="account-btn-secondary"
                                    onClick={openAddAddress}
                                >
                                    <Plus size={14} /> Add Delivery Address
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Quick Shortcuts */}
                    <div className="account-section-card">
                        <div className="account-card-header-row">
                            <div>
                                <h3 className="account-card-title">Quick Shortcuts</h3>
                                <p className="account-card-desc">Frequent account tasks and preferences.</p>
                            </div>
                        </div>

                        <div className="account-shortcuts-list">
                            <div
                                className="account-shortcut-row"
                                onClick={() => setActiveSection("profile")}
                            >
                                <div className="account-shortcut-left">
                                    <User size={18} />
                                    <div>
                                        <strong>Edit Personal Details</strong>
                                        <span>Update name, mobile, and communication alerts</span>
                                    </div>
                                </div>
                                <ChevronRight size={16} />
                            </div>

                            <div
                                className="account-shortcut-row"
                                onClick={() => setActiveSection("security")}
                            >
                                <div className="account-shortcut-left">
                                    <Lock size={18} />
                                    <div>
                                        <strong>Change Password &amp; 2FA</strong>
                                        <span>Keep your ShopKart credentials safe</span>
                                    </div>
                                </div>
                                <ChevronRight size={16} />
                            </div>

                            <div
                                className="account-shortcut-row"
                                onClick={() => setActiveSection("support")}
                            >
                                <div className="account-shortcut-left">
                                    <Headphones size={18} />
                                    <div>
                                        <strong>Help &amp; Customer Support</strong>
                                        <span>Order issues, return requests, and live chat</span>
                                    </div>
                                </div>
                                <ChevronRight size={16} />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    // -------------------------------------------------------------
    // RENDER: MY PROFILE
    // -------------------------------------------------------------
    const renderProfile = () => {
        return (
            <div className="account-section-content">
                <div className="account-content-header">
                    <div>
                        <h2>My Profile</h2>
                        <p>View and update your personal details and communication preferences.</p>
                    </div>
                </div>

                {profileMessage.text && (
                    <div className={`account-alert-banner ${profileMessage.type}`}>
                        {profileMessage.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                        <span>{profileMessage.text}</span>
                    </div>
                )}

                <form onSubmit={saveProfile} className="account-section-card">
                    <div className="account-card-header-row">
                        <div>
                            <h3 className="account-card-title">Personal Information</h3>
                            <p className="account-card-desc">Fields defined in your verified ShopKart User Profile.</p>
                        </div>
                    </div>

                    <div className="account-form-grid">
                        <div className="account-form-group">
                            <label htmlFor="profile-name">
                                Full Name <span className="req">*</span>
                            </label>
                            <input
                                id="profile-name"
                                type="text"
                                className="account-input"
                                value={profile.name}
                                onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                                placeholder="Enter your full name"
                                required
                            />
                        </div>

                        <div className="account-form-group">
                            <label htmlFor="profile-mobile">
                                Mobile Number (10 digits)
                            </label>
                            <input
                                id="profile-mobile"
                                type="tel"
                                className="account-input"
                                value={profile.mobile}
                                onChange={(e) => setProfile({ ...profile, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                                placeholder="e.g. 9876543210"
                            />
                        </div>

                        <div className="account-form-group">
                            <label htmlFor="profile-email">
                                Email Address <span className="account-field-tag">Verified Login ID</span>
                            </label>
                            <input
                                id="profile-email"
                                type="email"
                                className="account-input readonly"
                                value={profile.email}
                                readOnly
                                disabled
                                title="Email is your primary account identifier and cannot be changed here."
                            />
                        </div>

                        <div className="account-form-group">
                            <label htmlFor="profile-dob">
                                Date of Birth
                            </label>
                            <input
                                id="profile-dob"
                                type="date"
                                className="account-input"
                                value={profile.dateOfBirth}
                                onChange={(e) => setProfile({ ...profile, dateOfBirth: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="account-form-actions">
                        <button
                            type="submit"
                            className="account-btn-primary"
                            disabled={profileSaving}
                        >
                            {profileSaving ? (
                                <>
                                    <RefreshCw size={15} className="spin-icon" /> Saving Changes...
                                </>
                            ) : (
                                <>
                                    <Save size={15} /> Save Personal Details
                                </>
                            )}
                        </button>
                    </div>
                </form>

                {/* Communication Preferences */}
                <div className="account-section-card">
                    <div className="account-card-header-row">
                        <div>
                            <h3 className="account-card-title">Communication Preferences</h3>
                            <p className="account-card-desc">Control how ShopKart delivers delivery alerts and promotions.</p>
                        </div>
                    </div>

                    <div className="account-preference-list">
                        <div className="account-preference-row">
                            <div className="account-preference-info">
                                <strong>WhatsApp Delivery &amp; Shipment Tracking</strong>
                                <span>Receive real-time OTPs, dispatched alerts, and courier live-tracking via WhatsApp</span>
                            </div>
                            <label className="account-switch">
                                <input
                                    type="checkbox"
                                    checked={preferences.whatsappUpdates}
                                    onChange={() => togglePreference("whatsappUpdates")}
                                />
                                <span className="slider round"></span>
                            </label>
                        </div>

                        <div className="account-preference-row">
                            <div className="account-preference-info">
                                <strong>SMS Notifications</strong>
                                <span>Crucial transaction alerts and delivery OTP verification sent directly to your phone</span>
                            </div>
                            <label className="account-switch">
                                <input
                                    type="checkbox"
                                    checked={preferences.smsAlerts}
                                    onChange={() => togglePreference("smsAlerts")}
                                />
                                <span className="slider round"></span>
                            </label>
                        </div>

                        <div className="account-preference-row">
                            <div className="account-preference-info">
                                <strong>Email Newsletter &amp; Weekly Offers</strong>
                                <span>Exclusive seasonal discounts, new arrivals, and coupon drops in your inbox</span>
                            </div>
                            <label className="account-switch">
                                <input
                                    type="checkbox"
                                    checked={preferences.emailNewsletter}
                                    onChange={() => togglePreference("emailNewsletter")}
                                />
                                <span className="slider round"></span>
                            </label>
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    // -------------------------------------------------------------
    // RENDER: MY ADDRESSES
    // -------------------------------------------------------------
    const renderAddresses = () => {
        return (
            <div className="account-section-content">
                <div className="account-content-header-with-action">
                    <div>
                        <h2>My Addresses</h2>
                        <p>Manage your delivery and billing addresses for fast, reliable checkout.</p>
                    </div>
                    <button
                        type="button"
                        className="account-btn-primary"
                        onClick={openAddAddress}
                    >
                        <Plus size={16} /> Add New Address
                    </button>
                </div>

                {addresses.length === 0 ? (
                    <div className="account-empty-state-box">
                        <MapPin size={40} className="account-empty-icon" />
                        <h4>No Saved Addresses Yet</h4>
                        <p>Add your home or office address to enable seamless 1-click checkout across all ShopKart devices.</p>
                        <button
                            type="button"
                            className="account-btn-primary"
                            onClick={openAddAddress}
                        >
                            <Plus size={15} /> Add First Address
                        </button>
                    </div>
                ) : (
                    <div className="account-addresses-grid">
                        {addresses.map((addr) => {
                            const addrId = addr.id || addr._id;
                            const isDefault = Boolean(addr.isDefaultShipping);

                            return (
                                <div
                                    key={addrId}
                                    className={`account-address-card ${isDefault ? "default" : ""}`}
                                >
                                    <div className="account-address-card-top">
                                        <div className="account-address-label-badge">
                                            <MapPin size={13} />
                                            <span>{addr.label || "Home"}</span>
                                        </div>
                                        {isDefault && (
                                            <span className="account-address-default-badge">
                                                <Check size={12} /> Default Shipping
                                            </span>
                                        )}
                                    </div>

                                    <h4 className="account-address-recipient">{addr.name}</h4>
                                    <p className="account-address-street">
                                        {addr.house}, {addr.area}
                                        {addr.landmark ? `, Near ${addr.landmark}` : ""}
                                    </p>
                                    <p className="account-address-city">
                                        {addr.city}, {addr.state} - <strong>{addr.pincode}</strong>
                                    </p>
                                    <p className="account-address-phone">
                                        Mobile: +91 {addr.mobile}
                                    </p>

                                    <div className="account-address-card-actions">
                                        {!isDefault && (
                                            <button
                                                type="button"
                                                className="account-address-action-btn set-default"
                                                onClick={() => handleSetDefaultAddress(addrId)}
                                            >
                                                Make Default
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            className="account-address-action-btn edit"
                                            onClick={() => handleEditAddress(addr)}
                                        >
                                            <Edit3 size={13} /> Edit
                                        </button>
                                        <button
                                            type="button"
                                            className="account-address-action-btn delete"
                                            onClick={() => handleDeleteAddress(addrId)}
                                        >
                                            <Trash2 size={13} /> Remove
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Address Modal */}
                {showAddressModal && (
                    <div className="account-modal-backdrop" onClick={() => setShowAddressModal(false)}>
                        <div className="account-modal-window" onClick={(e) => e.stopPropagation()}>
                            <div className="account-modal-header">
                                <h3>{editingAddressId ? "Edit Delivery Address" : "Add New Delivery Address"}</h3>
                                <button
                                    type="button"
                                    className="account-modal-close"
                                    onClick={() => setShowAddressModal(false)}
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {addressMessage.text && (
                                <div className={`account-alert-banner ${addressMessage.type}`}>
                                    <AlertCircle size={16} />
                                    <span>{addressMessage.text}</span>
                                </div>
                            )}

                            <form onSubmit={handleAddressSubmit} className="account-modal-form">
                                <div className="account-form-grid">
                                    <div className="account-form-group">
                                        <label>Address Label</label>
                                        <select
                                            className="account-input"
                                            value={addressForm.label}
                                            onChange={(e) => setAddressForm({ ...addressForm, label: e.target.value })}
                                        >
                                            <option value="Home">Home (7 AM - 9 PM)</option>
                                            <option value="Work">Office / Work (10 AM - 6 PM)</option>
                                            <option value="Other">Other</option>
                                        </select>
                                    </div>

                                    <div className="account-form-group">
                                        <label>Full Name <span className="req">*</span></label>
                                        <input
                                            type="text"
                                            className="account-input"
                                            placeholder="Recipient's Name"
                                            value={addressForm.name}
                                            onChange={(e) => setAddressForm({ ...addressForm, name: e.target.value })}
                                            required
                                        />
                                    </div>

                                    <div className="account-form-group">
                                        <label>10-Digit Mobile Number <span className="req">*</span></label>
                                        <input
                                            type="tel"
                                            className="account-input"
                                            placeholder="e.g. 9876543210"
                                            value={addressForm.mobile}
                                            onChange={(e) => setAddressForm({ ...addressForm, mobile: e.target.value.replace(/\D/g, "").slice(0, 10) })}
                                            required
                                        />
                                    </div>

                                    <div className="account-form-group">
                                        <label>Pincode (6 digits) <span className="req">*</span></label>
                                        <input
                                            type="text"
                                            className="account-input"
                                            placeholder="e.g. 600001"
                                            value={addressForm.pincode}
                                            onChange={(e) => setAddressForm({ ...addressForm, pincode: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                                            required
                                        />
                                    </div>

                                    <div className="account-form-group full-width">
                                        <label>Flat, House no., Building, Apartment <span className="req">*</span></label>
                                        <input
                                            type="text"
                                            className="account-input"
                                            placeholder="House / Flat No."
                                            value={addressForm.house}
                                            onChange={(e) => setAddressForm({ ...addressForm, house: e.target.value })}
                                            required
                                        />
                                    </div>

                                    <div className="account-form-group full-width">
                                        <label>Area, Colony, Street, Sector, Village <span className="req">*</span></label>
                                        <input
                                            type="text"
                                            className="account-input"
                                            placeholder="Street or Area"
                                            value={addressForm.area}
                                            onChange={(e) => setAddressForm({ ...addressForm, area: e.target.value })}
                                            required
                                        />
                                    </div>

                                    <div className="account-form-group">
                                        <label>Landmark (Optional)</label>
                                        <input
                                            type="text"
                                            className="account-input"
                                            placeholder="e.g. Near Metro Station"
                                            value={addressForm.landmark}
                                            onChange={(e) => setAddressForm({ ...addressForm, landmark: e.target.value })}
                                        />
                                    </div>

                                    <div className="account-form-group">
                                        <label>Town / City <span className="req">*</span></label>
                                        <input
                                            type="text"
                                            className="account-input"
                                            placeholder="City"
                                            value={addressForm.city}
                                            onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
                                            required
                                        />
                                    </div>

                                    <div className="account-form-group">
                                        <label>State <span className="req">*</span></label>
                                        <input
                                            type="text"
                                            className="account-input"
                                            placeholder="State"
                                            value={addressForm.state}
                                            onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="account-form-checkbox-row">
                                    <label className="account-checkbox-label">
                                        <input
                                            type="checkbox"
                                            checked={addressForm.isDefaultShipping}
                                            onChange={(e) => setAddressForm({ ...addressForm, isDefaultShipping: e.target.checked })}
                                        />
                                        <span>Make this my default shipping address</span>
                                    </label>
                                </div>

                                <div className="account-modal-actions">
                                    <button
                                        type="button"
                                        className="account-btn-secondary"
                                        onClick={() => setShowAddressModal(false)}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="account-btn-primary"
                                        disabled={addressSaving}
                                    >
                                        {addressSaving ? "Saving..." : editingAddressId ? "Save Changes" : "Add Address"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    // -------------------------------------------------------------
    // RENDER: ORDERS & RETURNS
    // -------------------------------------------------------------
    const renderOrders = () => {
        return (
            <div className="account-section-content">
                <div className="account-content-header">
                    <div>
                        <h2>Orders &amp; Returns</h2>
                        <p>Track packages, download verified tax invoices, and access customer returns.</p>
                    </div>
                </div>

                {ordersLoading ? (
                    <div className="account-loading-box">
                        <RefreshCw size={26} className="spin-icon" />
                        <p>Fetching your verified orders...</p>
                    </div>
                ) : orders.length === 0 ? (
                    <div className="account-empty-state-box">
                        <Package size={44} className="account-empty-icon" />
                        <h4>No Orders Found</h4>
                        <p>When you purchase products on ShopKart, their tracking status and tax invoices will appear here.</p>
                        <Link to="/search" className="account-btn-primary">
                            Explore Products
                        </Link>
                    </div>
                ) : (
                    <div className="account-orders-list">
                        {orders.map((ord) => {
                            const orderId = ord.orderId || ord.id || ord._id;
                            const orderDate = ord.createdAt
                                ? new Date(ord.createdAt).toLocaleDateString("en-IN", {
                                    day: "numeric",
                                    month: "short",
                                    year: "numeric"
                                })
                                : "Recent";
                            const status = ord.orderStatus || "Order Placed";
                            const statusClass = status.toLowerCase().replace(/\s+/g, "-");

                            return (
                                <div key={orderId} className="account-order-card">
                                    <div className="account-order-card-header">
                                        <div className="account-order-meta-group">
                                            <div>
                                                <span className="account-order-meta-label">ORDER ID</span>
                                                <strong className="account-order-meta-value">#{orderId}</strong>
                                            </div>
                                            <div>
                                                <span className="account-order-meta-label">ORDER DATE</span>
                                                <span className="account-order-meta-value">{orderDate}</span>
                                            </div>
                                            <div>
                                                <span className="account-order-meta-label">TOTAL AMOUNT</span>
                                                <strong className="account-order-meta-value price">₹{ord.totalAmount.toLocaleString("en-IN")}</strong>
                                            </div>
                                        </div>

                                        <div className="account-order-status-group">
                                            <span className={`account-order-status-pill ${statusClass}`}>
                                                {status}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="account-order-products-list">
                                        {ord.products.map((p, idx) => (
                                            <div key={idx} className="account-order-item-row">
                                                {p.image ? (
                                                    <img src={p.image} alt={p.name} className="account-order-item-img" />
                                                ) : (
                                                    <div className="account-order-item-img-placeholder">
                                                        <Package size={18} />
                                                    </div>
                                                )}
                                                <div className="account-order-item-details">
                                                    <h5 className="account-order-item-title">{p.name}</h5>
                                                    <span className="account-order-item-sub">
                                                        Qty: {p.quantity} &bull; ₹{p.price.toLocaleString("en-IN")} each
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    <div className="account-order-card-footer">
                                        <div className="account-order-card-footer-left">
                                            <button
                                                type="button"
                                                className="account-btn-secondary"
                                                onClick={() => handleInvoiceDownload(ord)}
                                                disabled={downloadingInvoiceId === ord.orderId}
                                                title="Download official PDF invoice"
                                            >
                                                {downloadingInvoiceId === ord.orderId ? (
                                                    <>
                                                        <RefreshCw size={14} className="spin-icon" /> Downloading...
                                                    </>
                                                ) : (
                                                    <>
                                                        <Download size={14} /> Download Invoice
                                                    </>
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                className="account-btn-secondary"
                                                onClick={() => openTicketForm("order", orderId, `Help with Order #${orderId}`)}
                                                title="Need help with this order"
                                            >
                                                <HelpCircle size={14} /> Order Help
                                            </button>
                                        </div>

                                        <div className="account-order-card-footer-right">
                                            <button
                                                type="button"
                                                className="account-btn-primary"
                                                onClick={() => navigate(`/track-order/${orderId}`)}
                                            >
                                                <Truck size={14} /> Track Shipment
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    };

    // -------------------------------------------------------------
    // RENDER: REWARD POINTS & WALLET
    // -------------------------------------------------------------
    const renderRewards = () => {
        return (
            <div className="account-section-content">
                <div className="account-content-header">
                    <div>
                        <h2>Reward Points &amp; Wallet</h2>
                        <p>View your ShopKart coins balance, loyalty cashback, and redeem vouchers.</p>
                    </div>
                </div>

                {giftCardMessage.text && (
                    <div className={`account-alert-banner ${giftCardMessage.type}`}>
                        {giftCardMessage.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                        <span>{giftCardMessage.text}</span>
                    </div>
                )}

                {/* Balances Grid */}
                <div className="account-rewards-balance-grid">
                    <div className="account-rewards-hero-card coins">
                        <div className="account-rewards-hero-icon">
                            <Coins size={28} />
                        </div>
                        <span className="account-rewards-hero-label">Available Reward Coins</span>
                        <h3 className="account-rewards-hero-value">{rewardCoins.toLocaleString("en-IN")} <span>Coins</span></h3>
                        <p className="account-rewards-hero-desc">
                            Worth ₹{rewardCoins.toLocaleString("en-IN")} discount. Automatically usable during checkout.
                        </p>
                    </div>

                    <div className="account-rewards-hero-card wallet">
                        <div className="account-rewards-hero-icon">
                            <Wallet size={28} />
                        </div>
                        <span className="account-rewards-hero-label">ShopKart Wallet Balance</span>
                        <h3 className="account-rewards-hero-value">₹{walletBalance.toLocaleString("en-IN")}</h3>
                        <div className="account-rewards-breakdown-pills">
                            <span>Cashback: ₹{walletBreakdown.cashback}</span>
                            <span>Store Credit: ₹{walletBreakdown.storeCredit}</span>
                            <span>Bonus: ₹{walletBreakdown.promoCredit}</span>
                        </div>
                    </div>
                </div>

                {/* How it works info */}
                <div className="account-section-card">
                    <h3 className="account-card-title">How Rewards Work on ShopKart</h3>
                    <p className="account-card-desc">Honest, transparent loyalty rules applied to every verified purchase.</p>

                    <div className="account-reward-rules-grid">
                        <div className="account-reward-rule-item">
                            <span className="account-reward-step">1</span>
                            <div>
                                <strong>Earn 5% on Every Order</strong>
                                <p>Receive 5% value back in reward coins on all paid purchases once dispatched.</p>
                            </div>
                        </div>

                        <div className="account-reward-rule-item">
                            <span className="account-reward-step">2</span>
                            <div>
                                <strong>1 Coin = ₹1 Rupee</strong>
                                <p>No hidden conversion ratios. 100 coins equal exactly ₹100 instant discount.</p>
                            </div>
                        </div>

                        <div className="account-reward-rule-item">
                            <span className="account-reward-step">3</span>
                            <div>
                                <strong>No Expiry for Active Shoppers</strong>
                                <p>Your coins remain valid indefinitely as long as you log in once every 12 months.</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Redeem Gift Card / Voucher */}
                <div className="account-section-card">
                    <div className="account-card-header-row">
                        <div>
                            <h3 className="account-card-title">Redeem Gift Card or Promo Voucher</h3>
                            <p className="account-card-desc">Enter your 16-character code or promotional voucher (e.g. SHOP500).</p>
                        </div>
                    </div>

                    <div className="account-voucher-input-row">
                        <input
                            type="text"
                            className="account-input voucher"
                            placeholder="Enter Gift Card / Voucher Code"
                            value={giftCardCode}
                            onChange={(e) => setGiftCardCode(e.target.value.toUpperCase())}
                        />
                        <button
                            type="button"
                            className="account-btn-primary"
                            onClick={handleGiftCardRedeem}
                        >
                            <Gift size={15} /> Apply Voucher
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    // -------------------------------------------------------------
    // RENDER: ACCOUNT SECURITY
    // -------------------------------------------------------------
    const renderSecurity = () => {
        return (
            <div className="account-section-content">
                <div className="account-content-header">
                    <div>
                        <h2>Account Security</h2>
                        <p>Manage your password, login safeguards, and active security sessions.</p>
                    </div>
                </div>

                {passwordMessage.text && (
                    <div className={`account-alert-banner ${passwordMessage.type}`}>
                        {passwordMessage.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                        <span>{passwordMessage.text}</span>
                    </div>
                )}

                {/* Change Password Card */}
                <form onSubmit={handlePasswordSubmit} className="account-section-card">
                    <div className="account-card-header-row">
                        <div>
                            <h3 className="account-card-title">Change Account Password</h3>
                            <p className="account-card-desc">Use a strong, unique password to safeguard your account.</p>
                        </div>
                        <KeyRound size={22} className="account-header-icon" />
                    </div>

                    <div className="account-form-grid">
                        <div className="account-form-group full-width">
                            <label htmlFor="currentPassword">Current Password</label>
                            <div className="account-input-with-toggle">
                                <input
                                    id="currentPassword"
                                    name="currentPassword"
                                    type={showPassword.current ? "text" : "password"}
                                    className="account-input"
                                    placeholder="Enter current password"
                                    value={passwordForm.currentPassword}
                                    onChange={handlePasswordChange}
                                    required
                                />
                                <button
                                    type="button"
                                    className="account-eye-btn"
                                    onClick={() => setShowPassword((p) => ({ ...p, current: !p.current }))}
                                >
                                    {showPassword.current ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>

                        <div className="account-form-group">
                            <label htmlFor="newPassword">New Password (min 6 characters)</label>
                            <div className="account-input-with-toggle">
                                <input
                                    id="newPassword"
                                    name="newPassword"
                                    type={showPassword.next ? "text" : "password"}
                                    className="account-input"
                                    placeholder="Enter new password"
                                    value={passwordForm.newPassword}
                                    onChange={handlePasswordChange}
                                    required
                                />
                                <button
                                    type="button"
                                    className="account-eye-btn"
                                    onClick={() => setShowPassword((p) => ({ ...p, next: !p.next }))}
                                >
                                    {showPassword.next ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>

                        <div className="account-form-group">
                            <label htmlFor="confirmPassword">Confirm New Password</label>
                            <div className="account-input-with-toggle">
                                <input
                                    id="confirmPassword"
                                    name="confirmPassword"
                                    type={showPassword.confirm ? "text" : "password"}
                                    className="account-input"
                                    placeholder="Re-enter new password"
                                    value={passwordForm.confirmPassword}
                                    onChange={handlePasswordChange}
                                    required
                                />
                                <button
                                    type="button"
                                    className="account-eye-btn"
                                    onClick={() => setShowPassword((p) => ({ ...p, confirm: !p.confirm }))}
                                >
                                    {showPassword.confirm ? <EyeOff size={16} /> : <Eye size={16} />}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="account-password-helper">
                        <Link to="/forgot-password" className="account-forgot-link">
                            Forgot your current password? Reset via OTP &rarr;
                        </Link>
                    </div>

                    <div className="account-form-actions">
                        <button
                            type="submit"
                            className="account-btn-primary"
                            disabled={passwordLoading}
                        >
                            {passwordLoading ? (
                                <>
                                    <RefreshCw size={15} className="spin-icon" /> Updating Password...
                                </>
                            ) : (
                                <>
                                    <Lock size={15} /> Update Password
                                </>
                            )}
                        </button>
                    </div>
                </form>

                {/* 2FA & Session Security Card */}
                <div className="account-section-card">
                    <div className="account-card-header-row">
                        <div>
                            <h3 className="account-card-title">Two-Factor Authentication (2FA)</h3>
                            <p className="account-card-desc">Require OTP verification upon signing in to an unrecognized device.</p>
                        </div>
                        <ShieldCheck size={22} className="account-header-icon" />
                    </div>

                    <div className="account-security-toggle-row">
                        <div className="account-security-toggle-meta">
                            <strong>WhatsApp &amp; SMS OTP Verification</strong>
                            <span>When enabled, you will receive a secure 6-digit one-time code whenever you log in.</span>
                        </div>
                        <label className="account-switch">
                            <input
                                type="checkbox"
                                checked={twoFactorEnabled}
                                onChange={toggle2FA}
                            />
                            <span className="slider round"></span>
                        </label>
                    </div>
                </div>

                {/* Active Session & Device Card */}
                <div className="account-section-card">
                    <div className="account-card-header-row">
                        <div>
                            <h3 className="account-card-title">Active Login Session</h3>
                            <p className="account-card-desc">Your current browser session and authentication token state.</p>
                        </div>
                        <Smartphone size={22} className="account-header-icon" />
                    </div>

                    <div className="account-session-info-box">
                        <div className="account-session-icon">
                            <Smartphone size={20} />
                        </div>
                        <div className="account-session-meta">
                            <strong>Current Device &bull; Web Browser</strong>
                            <span>Encrypted JWT Bearer Session &bull; Verified User: {profile.email}</span>
                        </div>
                        <button
                            type="button"
                            className="account-btn-danger"
                            onClick={handleLogout}
                        >
                            <LogOut size={14} /> Sign Out
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    // -------------------------------------------------------------
    // RENDER: CUSTOMER SUPPORT
    // -------------------------------------------------------------
    const renderSupport = () => {
        return (
            <div className="account-section-content">
                <div className="account-content-header-with-action">
                    <div>
                        <h2>Customer Support &amp; Helpdesk</h2>
                        <p>Open support tickets, chat with our team, and resolve order or delivery inquiries.</p>
                    </div>
                    <button
                        type="button"
                        className="account-btn-primary"
                        onClick={() => openTicketForm()}
                    >
                        <Plus size={16} /> Create Support Ticket
                    </button>
                </div>

                {/* Support Category Cards */}
                <div className="account-support-categories-grid">
                    {supportTypes.slice(0, 4).map((type) => {
                        const Icon = type.icon;
                        return (
                            <div
                                key={type.id}
                                className="account-support-type-card"
                                onClick={() => openTicketForm(type.id, "", type.title)}
                            >
                                <div className="account-support-type-icon">
                                    <Icon size={20} />
                                </div>
                                <h4>{type.title}</h4>
                                <p>{type.description}</p>
                                <span className="account-support-type-link">
                                    Open ticket &rarr;
                                </span>
                            </div>
                        );
                    })}
                </div>

                {/* My Tickets List */}
                <div className="account-section-card">
                    <div className="account-card-header-row">
                        <div>
                            <h3 className="account-card-title">My Support Tickets</h3>
                            <p className="account-card-desc">Review existing tickets and customer service updates.</p>
                        </div>
                    </div>

                    {supportTickets.length === 0 ? (
                        <div className="account-empty-state-box mini">
                            <Headphones size={32} className="account-empty-icon" />
                            <p>No support tickets filed yet. If you ever need help, we're here for you 24/7.</p>
                        </div>
                    ) : (
                        <div className="account-tickets-list">
                            {supportTickets.map((tkt) => (
                                <div key={tkt.id} className="account-ticket-row">
                                    <div className="account-ticket-info">
                                        <div className="account-ticket-top">
                                            <span className="account-ticket-id">#{tkt.id}</span>
                                            <span className="account-ticket-type">{tkt.typeName || tkt.type}</span>
                                            <span className={`account-ticket-status ${tkt.status.toLowerCase()}`}>
                                                {tkt.status}
                                            </span>
                                        </div>
                                        <h4 className="account-ticket-subject">{tkt.subject}</h4>
                                        <p className="account-ticket-snippet">{tkt.description}</p>
                                        <span className="account-ticket-date">Filed on {tkt.date}</span>
                                    </div>
                                    <div className="account-ticket-actions">
                                        <button
                                            type="button"
                                            className="account-btn-secondary"
                                            onClick={() => {
                                                alert(`Ticket #${tkt.id} details: ${tkt.description}`);
                                            }}
                                        >
                                            View Details
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Create Ticket Modal */}
                {showTicketForm && (
                    <div className="account-modal-backdrop" onClick={() => setShowTicketForm(false)}>
                        <div className="account-modal-window" onClick={(e) => e.stopPropagation()}>
                            <div className="account-modal-header">
                                <h3>File a Support Ticket</h3>
                                <button
                                    type="button"
                                    className="account-modal-close"
                                    onClick={() => setShowTicketForm(false)}
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            <form onSubmit={handleCreateTicket} className="account-modal-form">
                                <div className="account-form-grid">
                                    <div className="account-form-group">
                                        <label>Issue Category <span className="req">*</span></label>
                                        <select
                                            className="account-input"
                                            value={ticketForm.type}
                                            onChange={(e) => setTicketForm({ ...ticketForm, type: e.target.value })}
                                            required
                                        >
                                            <option value="">Select category...</option>
                                            {supportTypes.map((t) => (
                                                <option key={t.id} value={t.id}>{t.title}</option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="account-form-group">
                                        <label>Associated Order ID (Optional)</label>
                                        <input
                                            type="text"
                                            className="account-input"
                                            placeholder="e.g. SK10024"
                                            value={ticketForm.orderId}
                                            onChange={(e) => setTicketForm({ ...ticketForm, orderId: e.target.value })}
                                        />
                                    </div>

                                    <div className="account-form-group full-width">
                                        <label>Subject <span className="req">*</span></label>
                                        <input
                                            type="text"
                                            className="account-input"
                                            placeholder="Brief summary of your inquiry"
                                            value={ticketForm.subject}
                                            onChange={(e) => setTicketForm({ ...ticketForm, subject: e.target.value })}
                                            required
                                        />
                                    </div>

                                    <div className="account-form-group full-width">
                                        <label>Description &amp; Details <span className="req">*</span></label>
                                        <textarea
                                            className="account-input textarea"
                                            rows={4}
                                            placeholder="Please describe the issue in detail..."
                                            value={ticketForm.description}
                                            onChange={(e) => setTicketForm({ ...ticketForm, description: e.target.value })}
                                            required
                                        ></textarea>
                                    </div>
                                </div>

                                <div className="account-modal-actions">
                                    <button
                                        type="button"
                                        className="account-btn-secondary"
                                        onClick={() => setShowTicketForm(false)}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="account-btn-primary"
                                    >
                                        Submit Ticket
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        );
    };

    // -------------------------------------------------------------
    // SECTION DISPATCHER
    // -------------------------------------------------------------
    const renderActiveContent = () => {
        switch (activeSection) {
            case "overview":
                return renderOverview();
            case "profile":
                return renderProfile();
            case "addresses":
                return renderAddresses();
            case "orders":
                return renderOrders();
            case "rewards":
                return renderRewards();
            case "security":
                return renderSecurity();
            case "support":
                return renderSupport();
            default:
                return renderOverview();
        }
    };

    return (
        <div className="account-page">
            <CustomerHeader active="account" />

            <div className="account-container">
                <div className="account-page-header">
                    <div>
                        <h1>My Account Dashboard</h1>
                        <p>Manage your orders, profile, saved addresses, reward coins, and security settings.</p>
                    </div>
                </div>

                <div className="account-layout">
                    {/* Desktop Sidebar & Mobile Segmented Bar */}
                    <aside className="account-sidebar">
                        <div className="account-sidebar-profile">
                            <div className="account-avatar">
                                {profile.name
                                    ? profile.name.charAt(0).toUpperCase()
                                    : profile.email
                                        ? profile.email.charAt(0).toUpperCase()
                                        : "U"}
                            </div>
                            <div className="account-sidebar-profile-text">
                                <strong>{profile.name || "ShopKart Customer"}</strong>
                                <span>{profile.email || "Verified Shopper"}</span>
                            </div>
                        </div>

                        <nav className="account-sidebar-nav" aria-label="Customer account navigation">
                            {navItems.map((item) => {
                                const Icon = item.icon;

                                if (item.isExternalLink) {
                                    return (
                                        <Link
                                            key={item.id}
                                            to={item.href}
                                            className="account-sidebar-link"
                                        >
                                            <Icon size={18} />
                                            <span className="account-sidebar-link-text">{item.label}</span>
                                            {item.badge != null && (
                                                <span className="account-nav-badge">{item.badge}</span>
                                            )}
                                            <ChevronRight size={14} className="account-nav-arrow" />
                                        </Link>
                                    );
                                }

                                if (item.isAction) {
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            className="account-sidebar-link logout"
                                            onClick={item.onClick}
                                        >
                                            <Icon size={18} />
                                            <span className="account-sidebar-link-text">{item.label}</span>
                                        </button>
                                    );
                                }

                                const isActive = activeSection === item.id;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        className={`account-sidebar-link ${isActive ? "active" : ""}`}
                                        onClick={() => setActiveSection(item.id)}
                                        aria-current={isActive ? "page" : undefined}
                                    >
                                        <Icon size={18} />
                                        <span className="account-sidebar-link-text">{item.label}</span>
                                        {item.badge != null && (
                                            <span className="account-nav-badge">{item.badge}</span>
                                        )}
                                        <ChevronRight size={14} className="account-nav-arrow" />
                                    </button>
                                );
                            })}
                        </nav>
                    </aside>

                    {/* Main Content Area */}
                    <main className="account-main">
                        {renderActiveContent()}
                    </main>
                </div>
            </div>

            {/* Standard ShopKart Footer */}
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
                            <h4 className="home-footer-col-title">Help &amp; Support</h4>
                            <ul className="home-footer-links">
                                <li><Link to="/account" className="home-footer-link">My Account Dashboard</Link></li>
                                <li><Link to="/cart" className="home-footer-link">Shopping Cart</Link></li>
                                <li><Link to="/wishlist" className="home-footer-link">Saved Wishlist</Link></li>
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
                                <li><Link to="/login" className="home-footer-link">Customer Sign In</Link></li>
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

export default Account;
