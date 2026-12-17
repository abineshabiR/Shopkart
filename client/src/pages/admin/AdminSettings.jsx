import { useEffect, useState } from "react";
import {
    Store,
    ShoppingCart,
    Truck,
    CreditCard,
    Bell,
    Shield,
    Save,
    RotateCcw,
    CheckCircle2,
    AlertCircle,
    X
} from "lucide-react";

const SETTINGS_STORAGE_KEY = "shopkartAdminSettings";

const DEFAULT_SETTINGS = {
    store: {
        name: "ShopKart",
        email: "support@shopkart.in",
        phone: "1800-202-9898",
        address: "ShopKart Towers, Tech Park, Outer Ring Road, Bengaluru, Karnataka 560103",
        currency: "INR (₹)",
        gstNumber: "29AABCS1429B1Z8",
    },
    order: {
        cancellationWindow: "Before shipment",
        deliveryOption: "Standard Delivery (3-5 business days)",
        freeShippingThreshold: 999,
        allowGuestCheckout: true,
    },
    shipment: {
        defaultCarrier: "BlueDart Express",
        estimatedDelivery: "3-7 business days",
        trackingEnabled: true,
        autoWaybill: true,
    },
    payment: {
        cod: true,
        upi: true,
        card: true,
        netbanking: true,
    },
    notifications: {
        newOrder: true,
        orderCancelled: true,
        paymentReceived: true,
        lowStock: true,
        supportRequests: true,
        reviewSubmitted: true,
    },
    admin: {
        name: "Administrator",
        email: "admin@shopkart.com",
        role: "Store Super Admin",
        sessionTimeout: "8 hours",
    },
};

function loadSettingsFromStorage() {
    try {
        const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (!saved) return DEFAULT_SETTINGS;
        const parsed = JSON.parse(saved);
        return {
            ...DEFAULT_SETTINGS,
            ...parsed,
            store: { ...DEFAULT_SETTINGS.store, ...(parsed.store || {}) },
            order: { ...DEFAULT_SETTINGS.order, ...(parsed.order || {}) },
            shipment: { ...DEFAULT_SETTINGS.shipment, ...(parsed.shipment || {}) },
            payment: { ...DEFAULT_SETTINGS.payment, ...(parsed.payment || {}) },
            notifications: { ...DEFAULT_SETTINGS.notifications, ...(parsed.notifications || {}) },
            admin: { ...DEFAULT_SETTINGS.admin, ...(parsed.admin || {}) },
        };
    } catch {
        return DEFAULT_SETTINGS;
    }
}

function AdminSettings() {
    const [settings, setSettings] = useState(() => loadSettingsFromStorage());
    const [activeSection, setActiveSection] = useState("store");
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: '' }
    const [errors, setErrors] = useState({});
    const [isSaving, setIsSaving] = useState(false);
    const [showResetModal, setShowResetModal] = useState(false);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSettings(loadSettingsFromStorage());
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const updateField = (section, field, value) => {
        setSettings((prev) => ({
            ...prev,
            [section]: {
                ...prev[section],
                [field]: value,
            },
        }));
        if (errors[`${section}.${field}`]) {
            setErrors((prev) => {
                const next = { ...prev };
                delete next[`${section}.${field}`];
                return next;
            });
        }
    };

    const validate = () => {
        const errs = {};
        if (!settings.store.name.trim()) {
            errs["store.name"] = "Store name cannot be empty.";
        }
        if (!settings.store.email.trim() || !/^\S+@\S+\.\S+$/.test(settings.store.email)) {
            errs["store.email"] = "Please enter a valid store support email.";
        }
        if (!settings.store.phone.trim()) {
            errs["store.phone"] = "Helpline phone number is required.";
        }
        if (settings.order.freeShippingThreshold < 0) {
            errs["order.freeShippingThreshold"] = "Threshold cannot be negative.";
        }
        if (!settings.admin.email.trim() || !/^\S+@\S+\.\S+$/.test(settings.admin.email)) {
            errs["admin.email"] = "Please enter a valid administrator email.";
        }

        setErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const handleSave = () => {
        if (!validate()) {
            setFeedback({ type: "error", message: "Please correct the highlighted validation errors." });
            return;
        }

        setIsSaving(true);
        try {
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
            window.dispatchEvent(new Event("shopkart-settings-updated"));
            setFeedback({ type: "success", message: "Store settings saved and applied successfully." });
        } catch (err) {
            console.error("Save settings error:", err);
            setFeedback({ type: "error", message: "Failed to persist settings." });
        } finally {
            setIsSaving(false);
            setTimeout(() => setFeedback(null), 4000);
        }
    };

    const handleReset = () => {
        setSettings(DEFAULT_SETTINGS);
        localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(DEFAULT_SETTINGS));
        window.dispatchEvent(new Event("shopkart-settings-updated"));
        setShowResetModal(false);
        setErrors({});
        setFeedback({ type: "success", message: "Settings restored to system factory defaults." });
        setTimeout(() => setFeedback(null), 4000);
    };

    const sections = [
        { id: "store", label: "Store Information", icon: Store, desc: "Branding, business address, and contact details" },
        { id: "order", label: "Order & Checkout", icon: ShoppingCart, desc: "Cancellation windows and checkout parameters" },
        { id: "shipment", label: "Shipping & Delivery", icon: Truck, desc: "Carrier partners and tracking configuration" },
        { id: "payment", label: "Payment Gateways", icon: CreditCard, desc: "Enable or disable supported payment channels" },
        { id: "notifications", label: "Notification Triggers", icon: Bell, desc: "Configure administrative alert notifications" },
        { id: "admin", label: "Admin Profile & Security", icon: Shield, desc: "Admin contact and credential session settings" },
    ];

    return (
        <div className="admin-page">
            {/* Header */}
            <div className="admin-page-header">
                <div>
                    <h1>Store Administration Settings</h1>
                    <p>Configure store operations, fulfillment partners, payment channels, and alert preferences.</p>
                </div>
                <div style={{ display: "flex", gap: "10px" }}>
                    <button
                        type="button"
                        className="admin-secondary-button"
                        onClick={() => setShowResetModal(true)}
                        style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                        title="Restore system default settings"
                    >
                        <RotateCcw size={15} />
                        <span>Defaults</span>
                    </button>
                    <button
                        type="button"
                        className="admin-primary-button"
                        onClick={handleSave}
                        disabled={isSaving}
                        style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                    >
                        <Save size={16} />
                        <span>{isSaving ? "Saving..." : "Save Settings"}</span>
                    </button>
                </div>
            </div>

            {/* Feedback Alert */}
            {feedback && (
                <div
                    style={{
                        padding: "12px 16px",
                        borderRadius: "10px",
                        marginBottom: "18px",
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        background: feedback.type === "success" ? "#ecfdf5" : "#fef2f2",
                        border: `1px solid ${feedback.type === "success" ? "#a7f3d0" : "#fecaca"}`,
                        color: feedback.type === "success" ? "#065f46" : "#991b1b",
                        fontSize: "13.5px",
                        fontWeight: 600,
                    }}
                >
                    {feedback.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                    <span style={{ flex: 1 }}>{feedback.message}</span>
                    <button
                        type="button"
                        onClick={() => setFeedback(null)}
                        style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", padding: 0 }}
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* Main Settings Layout (Sidebar Navigation + Form Panel) */}
            <div
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                    gap: "22px",
                    alignItems: "start",
                }}
            >
                {/* Left Navigation Menu */}
                <div
                    className="admin-panel"
                    style={{
                        padding: "12px",
                        display: "flex",
                        flexDirection: "column",
                        gap: "4px",
                    }}
                >
                    {sections.map((sec) => {
                        const Icon = sec.icon;
                        const isCurrent = activeSection === sec.id;
                        return (
                            <button
                                key={sec.id}
                                type="button"
                                onClick={() => setActiveSection(sec.id)}
                                style={{
                                    display: "flex",
                                    alignItems: "flex-start",
                                    gap: "12px",
                                    padding: "12px 14px",
                                    borderRadius: "10px",
                                    border: "none",
                                    background: isCurrent ? "#eff6ff" : "transparent",
                                    color: isCurrent ? "#1d4ed8" : "#334155",
                                    textAlign: "left",
                                    cursor: "pointer",
                                    transition: "background 0.15s ease",
                                }}
                            >
                                <Icon size={18} style={{ marginTop: "2px", color: isCurrent ? "#2563eb" : "#64748b" }} />
                                <div>
                                    <strong style={{ display: "block", fontSize: "14px" }}>{sec.label}</strong>
                                    <span style={{ fontSize: "11.5px", color: isCurrent ? "#3b82f6" : "#64748b" }}>
                                        {sec.desc}
                                    </span>
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Right Settings Form Area */}
                <div className="admin-panel" style={{ padding: "24px", minWidth: 0, gridColumn: "span 2" }}>
                    {/* SECTION 1: STORE INFORMATION */}
                    {activeSection === "store" && (
                        <div>
                            <div style={{ paddingBottom: "16px", marginBottom: "20px", borderBottom: "1px solid #e2e8f0" }}>
                                <h3 style={{ margin: "0 0 4px", fontSize: "17px", color: "#0f172a" }}>Store Information</h3>
                                <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
                                    Basic store profile, legal identity, and customer support channels.
                                </p>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Store Name *
                                    </label>
                                    <input
                                        type="text"
                                        className="admin-input"
                                        value={settings.store.name}
                                        onChange={(e) => updateField("store", "name", e.target.value)}
                                    />
                                    {errors["store.name"] && <span style={{ color: "#dc2626", fontSize: "11.5px" }}>{errors["store.name"]}</span>}
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                                    <div>
                                        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                            Support Email *
                                        </label>
                                        <input
                                            type="email"
                                            className="admin-input"
                                            value={settings.store.email}
                                            onChange={(e) => updateField("store", "email", e.target.value)}
                                        />
                                        {errors["store.email"] && <span style={{ color: "#dc2626", fontSize: "11.5px" }}>{errors["store.email"]}</span>}
                                    </div>

                                    <div>
                                        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                            Helpline Phone *
                                        </label>
                                        <input
                                            type="text"
                                            className="admin-input"
                                            value={settings.store.phone}
                                            onChange={(e) => updateField("store", "phone", e.target.value)}
                                        />
                                        {errors["store.phone"] && <span style={{ color: "#dc2626", fontSize: "11.5px" }}>{errors["store.phone"]}</span>}
                                    </div>
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Business & Registered Office Address
                                    </label>
                                    <textarea
                                        className="admin-input"
                                        rows={3}
                                        value={settings.store.address}
                                        onChange={(e) => updateField("store", "address", e.target.value)}
                                    />
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                                    <div>
                                        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                            Primary Store Currency
                                        </label>
                                        <input
                                            type="text"
                                            className="admin-input"
                                            value={settings.store.currency}
                                            disabled
                                            style={{ background: "#f8fafc", color: "#64748b" }}
                                        />
                                    </div>

                                    <div>
                                        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                            GSTIN / Tax Identification Number
                                        </label>
                                        <input
                                            type="text"
                                            className="admin-input"
                                            value={settings.store.gstNumber}
                                            onChange={(e) => updateField("store", "gstNumber", e.target.value)}
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* SECTION 2: ORDER & CHECKOUT */}
                    {activeSection === "order" && (
                        <div>
                            <div style={{ paddingBottom: "16px", marginBottom: "20px", borderBottom: "1px solid #e2e8f0" }}>
                                <h3 style={{ margin: "0 0 4px", fontSize: "17px", color: "#0f172a" }}>Order & Checkout Settings</h3>
                                <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
                                    Configure order fulfillment windows and checkout rules.
                                </p>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Order Cancellation Window
                                    </label>
                                    <select
                                        className="admin-select"
                                        value={settings.order.cancellationWindow}
                                        onChange={(e) => updateField("order", "cancellationWindow", e.target.value)}
                                    >
                                        <option value="Before shipment">Allowed before order is dispatched (Recommended)</option>
                                        <option value="Within 2 hours">Within 2 hours of placement</option>
                                        <option value="Within 24 hours">Within 24 hours of placement</option>
                                        <option value="Not allowed">No self-service cancellations</option>
                                    </select>
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Default Delivery Speed Option
                                    </label>
                                    <select
                                        className="admin-select"
                                        value={settings.order.deliveryOption}
                                        onChange={(e) => updateField("order", "deliveryOption", e.target.value)}
                                    >
                                        <option value="Standard Delivery (3-5 business days)">Standard Delivery (3-5 business days)</option>
                                        <option value="Express Delivery (1-2 business days)">Express Delivery (1-2 business days)</option>
                                    </select>
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Free Shipping Minimum Cart Value (₹)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        className="admin-input"
                                        value={settings.order.freeShippingThreshold}
                                        onChange={(e) => updateField("order", "freeShippingThreshold", Number(e.target.value) || 0)}
                                    />
                                    {errors["order.freeShippingThreshold"] && (
                                        <span style={{ color: "#dc2626", fontSize: "11.5px" }}>{errors["order.freeShippingThreshold"]}</span>
                                    )}
                                </div>

                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        padding: "14px",
                                        background: "#f8fafc",
                                        borderRadius: "10px",
                                    }}
                                >
                                    <div>
                                        <strong style={{ fontSize: "13.5px", color: "#1e293b", display: "block" }}>
                                            Allow Guest Checkout
                                        </strong>
                                        <span style={{ fontSize: "12px", color: "#64748b" }}>
                                            Customers can complete orders with OTP verification without creating a password.
                                        </span>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={settings.order.allowGuestCheckout}
                                        onChange={(e) => updateField("order", "allowGuestCheckout", e.target.checked)}
                                        style={{ width: "18px", height: "18px", cursor: "pointer" }}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* SECTION 3: SHIPPING & LOGISTICS */}
                    {activeSection === "shipment" && (
                        <div>
                            <div style={{ paddingBottom: "16px", marginBottom: "20px", borderBottom: "1px solid #e2e8f0" }}>
                                <h3 style={{ margin: "0 0 4px", fontSize: "17px", color: "#0f172a" }}>Shipping & Delivery Partners</h3>
                                <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
                                    Default courier carriers and automated tracking preferences.
                                </p>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Preferred Logistics Carrier
                                    </label>
                                    <select
                                        className="admin-select"
                                        value={settings.shipment.defaultCarrier}
                                        onChange={(e) => updateField("shipment", "defaultCarrier", e.target.value)}
                                    >
                                        <option value="BlueDart Express">BlueDart Express</option>
                                        <option value="Delhivery Logistics">Delhivery Logistics</option>
                                        <option value="DTDC Courier">DTDC Courier</option>
                                        <option value="India Post Speed Post">India Post Speed Post</option>
                                        <option value="Shadowfax">Shadowfax</option>
                                    </select>
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Estimated Delivery Timeframe Label
                                    </label>
                                    <input
                                        type="text"
                                        className="admin-input"
                                        value={settings.shipment.estimatedDelivery}
                                        onChange={(e) => updateField("shipment", "estimatedDelivery", e.target.value)}
                                    />
                                </div>

                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        padding: "14px",
                                        background: "#f8fafc",
                                        borderRadius: "10px",
                                    }}
                                >
                                    <div>
                                        <strong style={{ fontSize: "13.5px", color: "#1e293b", display: "block" }}>
                                            Real-Time Tracking Links
                                        </strong>
                                        <span style={{ fontSize: "12px", color: "#64748b" }}>
                                            Include tracking AWB URL on customer order history and notification messages.
                                        </span>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={settings.shipment.trackingEnabled}
                                        onChange={(e) => updateField("shipment", "trackingEnabled", e.target.checked)}
                                        style={{ width: "18px", height: "18px", cursor: "pointer" }}
                                    />
                                </div>

                                <div
                                    style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        alignItems: "center",
                                        padding: "14px",
                                        background: "#f8fafc",
                                        borderRadius: "10px",
                                    }}
                                >
                                    <div>
                                        <strong style={{ fontSize: "13.5px", color: "#1e293b", display: "block" }}>
                                            Automatic Waybill Generation
                                        </strong>
                                        <span style={{ fontSize: "12px", color: "#64748b" }}>
                                            Generate airway bill numbers automatically upon marking an order as &ldquo;Shipped&rdquo;.
                                        </span>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={settings.shipment.autoWaybill}
                                        onChange={(e) => updateField("shipment", "autoWaybill", e.target.checked)}
                                        style={{ width: "18px", height: "18px", cursor: "pointer" }}
                                    />
                                </div>
                            </div>
                        </div>
                    )}

                    {/* SECTION 4: PAYMENT GATEWAYS */}
                    {activeSection === "payment" && (
                        <div>
                            <div style={{ paddingBottom: "16px", marginBottom: "20px", borderBottom: "1px solid #e2e8f0" }}>
                                <h3 style={{ margin: "0 0 4px", fontSize: "17px", color: "#0f172a" }}>Payment Channels</h3>
                                <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
                                    Enable or disable payment methods accepted during checkout.
                                </p>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                {[
                                    { key: "cod", label: "Cash on Delivery (COD)", desc: "Pay cash upon physical shipment arrival" },
                                    { key: "upi", label: "UPI & Instant QR", desc: "Google Pay, PhonePe, Paytm, and BHIM" },
                                    { key: "card", label: "Credit & Debit Cards", desc: "Visa, MasterCard, RuPay, and American Express" },
                                    { key: "netbanking", label: "Net Banking", desc: "Direct bank transfer for major Indian financial institutions" },
                                ].map((item) => (
                                    <div
                                        key={item.key}
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            padding: "14px",
                                            background: "#f8fafc",
                                            borderRadius: "10px",
                                            border: "1px solid #e2e8f0",
                                        }}
                                    >
                                        <div>
                                            <strong style={{ fontSize: "13.5px", color: "#1e293b", display: "block" }}>
                                                {item.label}
                                            </strong>
                                            <span style={{ fontSize: "12px", color: "#64748b" }}>{item.desc}</span>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(settings.payment[item.key])}
                                            onChange={(e) => updateField("payment", item.key, e.target.checked)}
                                            style={{ width: "18px", height: "18px", cursor: "pointer" }}
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* SECTION 5: NOTIFICATION TRIGGERS */}
                    {activeSection === "notifications" && (
                        <div>
                            <div style={{ paddingBottom: "16px", marginBottom: "20px", borderBottom: "1px solid #e2e8f0" }}>
                                <h3 style={{ margin: "0 0 4px", fontSize: "17px", color: "#0f172a" }}>Admin Notification Preferences</h3>
                                <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
                                    Manage events that trigger in-app alerts and header notification bell badges.
                                </p>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                                {[
                                    { key: "newOrder", label: "New Order Placed", desc: "Notify admin whenever a customer places an order" },
                                    { key: "orderCancelled", label: "Order Cancellation", desc: "Notify admin if an order is cancelled or refunded" },
                                    { key: "paymentReceived", label: "Payment Confirmed", desc: "Notify admin when digital payment is verified" },
                                    { key: "lowStock", label: "Low Inventory Warning", desc: "Notify admin when product stock reaches 5 units or below" },
                                    { key: "supportRequests", label: "Customer Support Message", desc: "Notify admin when customer sends a live support message" },
                                    { key: "reviewSubmitted", label: "New Product Feedback", desc: "Notify admin when customer submits product review" },
                                ].map((item) => (
                                    <div
                                        key={item.key}
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between",
                                            alignItems: "center",
                                            padding: "14px",
                                            background: "#f8fafc",
                                            borderRadius: "10px",
                                            border: "1px solid #e2e8f0",
                                        }}
                                    >
                                        <div>
                                            <strong style={{ fontSize: "13.5px", color: "#1e293b", display: "block" }}>
                                                {item.label}
                                            </strong>
                                            <span style={{ fontSize: "12px", color: "#64748b" }}>{item.desc}</span>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(settings.notifications[item.key])}
                                            onChange={(e) => updateField("notifications", item.key, e.target.checked)}
                                            style={{ width: "18px", height: "18px", cursor: "pointer" }}
                                        />
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* SECTION 6: ADMIN PROFILE & SECURITY */}
                    {activeSection === "admin" && (
                        <div>
                            <div style={{ paddingBottom: "16px", marginBottom: "20px", borderBottom: "1px solid #e2e8f0" }}>
                                <h3 style={{ margin: "0 0 4px", fontSize: "17px", color: "#0f172a" }}>Admin Profile & Security</h3>
                                <p style={{ margin: 0, color: "#64748b", fontSize: "13px" }}>
                                    Administrative session controls and operational identity.
                                </p>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Administrator Name
                                    </label>
                                    <input
                                        type="text"
                                        className="admin-input"
                                        value={settings.admin.name}
                                        onChange={(e) => updateField("admin", "name", e.target.value)}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Admin Security Email *
                                    </label>
                                    <input
                                        type="email"
                                        className="admin-input"
                                        value={settings.admin.email}
                                        onChange={(e) => updateField("admin", "email", e.target.value)}
                                    />
                                    {errors["admin.email"] && <span style={{ color: "#dc2626", fontSize: "11.5px" }}>{errors["admin.email"]}</span>}
                                </div>

                                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px" }}>
                                    <div>
                                        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                            Assigned Security Role
                                        </label>
                                        <input
                                            type="text"
                                            className="admin-input"
                                            value={settings.admin.role}
                                            disabled
                                            style={{ background: "#f8fafc", color: "#64748b" }}
                                        />
                                        <small style={{ color: "#64748b", display: "block", marginTop: "3px" }}>
                                            Protected by server-side authorization middleware
                                        </small>
                                    </div>

                                    <div>
                                        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                            Session Inactivity Timeout
                                        </label>
                                        <select
                                            className="admin-select"
                                            value={settings.admin.sessionTimeout}
                                            onChange={(e) => updateField("admin", "sessionTimeout", e.target.value)}
                                        >
                                            <option value="2 hours">2 hours</option>
                                            <option value="8 hours">8 hours (Standard)</option>
                                            <option value="24 hours">24 hours</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Reset Defaults Confirmation Modal */}
            {showResetModal && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(15, 23, 42, 0.7)",
                        backdropFilter: "blur(2px)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 10000,
                        padding: "16px",
                    }}
                    role="alertdialog"
                    aria-modal="true"
                >
                    <div
                        style={{
                            background: "#ffffff",
                            borderRadius: "14px",
                            padding: "24px",
                            maxWidth: "420px",
                            width: "100%",
                            boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
                        }}
                    >
                        <h3 style={{ margin: "0 0 10px", fontSize: "17px", color: "#0f172a" }}>
                            Reset All Settings?
                        </h3>
                        <p style={{ margin: "0 0 20px", color: "#475569", fontSize: "13.5px", lineHeight: 1.5 }}>
                            Are you sure you want to restore store settings to system defaults? Any custom shipping, notification, or store preferences will be overwritten.
                        </p>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                            <button
                                type="button"
                                className="admin-secondary-button"
                                onClick={() => setShowResetModal(false)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="admin-primary-button"
                                style={{ background: "#dc2626" }}
                                onClick={handleReset}
                            >
                                Reset Settings
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminSettings;
