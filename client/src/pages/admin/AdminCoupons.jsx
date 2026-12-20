import { useEffect, useMemo, useState } from "react";
import {
    Ticket,
    Plus,
    Search,
    Edit2,
    Trash2,
    CheckCircle2,
    AlertCircle,
    X,
    Calendar,
    Percent,
    IndianRupee,
    Copy,
    Check,
    RefreshCw,
    ToggleLeft,
    ToggleRight
} from "lucide-react";
import API_BASE_URL from "../../config/api";
import { getAdminAuthHeader } from "../../utils_admin";

const emptyCoupon = {
    code: "",
    description: "",
    discountType: "percentage",
    discountValue: "",
    minimumOrder: "",
    maximumDiscount: "",
    startDate: "",
    endDate: "",
    usageLimit: "",
    status: "Active",
};

function formatDate(val) {
    if (!val) return "No expiry";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return "No expiry";
    return d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
}

function formatDateForInput(val) {
    if (!val) return "";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return "";
    return d.toISOString().split("T")[0];
}

function AdminCoupons() {
    const [coupons, setCoupons] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [typeFilter, setTypeFilter] = useState("All");

    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [form, setForm] = useState(emptyCoupon);
    const [formErrors, setFormErrors] = useState({});
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [deleteModal, setDeleteModal] = useState(null); // { id, code }
    const [copiedCode, setCopiedCode] = useState(null);
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: '' }

    const loadCoupons = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE_URL}/api/coupons`);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data.coupons)) {
                    setCoupons(data.coupons);
                    localStorage.setItem("shopkartCoupons", JSON.stringify(data.coupons));
                    setLoading(false);
                    return;
                }
            }
        } catch (err) {
            console.warn("Could not fetch coupons from API:", err.message);
        }

        // Fallback to local storage
        try {
            const saved = localStorage.getItem("shopkartCoupons");
            if (saved) {
                setCoupons(JSON.parse(saved));
            }
        } catch (e) {
            console.error("Local coupon read error:", e);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            loadCoupons();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    // KPI Metrics from real data
    const metrics = useMemo(() => {
        let activeCount = 0;
        let totalUsed = 0;
        let sumDiscount = 0;
        let expiredCount = 0;

        const now = new Date();

        coupons.forEach((c) => {
            const isExpired = c.endDate && new Date(c.endDate) < now;
            const isAct = c.status === "Active" && !isExpired;

            if (isAct) activeCount++;
            if (isExpired) expiredCount++;
            totalUsed += Number(c.usedCount || 0);
            sumDiscount += Number(c.discountValue || 0);
        });

        const avgDiscount = coupons.length > 0 ? Math.round(sumDiscount / coupons.length) : 0;

        return {
            total: coupons.length,
            activeCount,
            totalUsed,
            expiredCount,
            avgDiscount,
        };
    }, [coupons]);

    // Filter coupons
    const filteredCoupons = useMemo(() => {
        const now = new Date();

        return coupons.filter((c) => {
            const code = String(c.code || "").toUpperCase();
            const desc = String(c.description || "").toLowerCase();
            const q = search.trim().toLowerCase();
            const matchesSearch = !q || code.includes(search.trim().toUpperCase()) || desc.includes(q);

            const isExpired = c.endDate && new Date(c.endDate) < now;
            let currentStatus = c.status || "Active";
            if (isExpired) currentStatus = "Expired";

            let matchesStatus = true;
            if (statusFilter === "Active") matchesStatus = currentStatus === "Active";
            else if (statusFilter === "Inactive") matchesStatus = currentStatus === "Inactive";
            else if (statusFilter === "Expired") matchesStatus = isExpired;

            let matchesType = true;
            if (typeFilter !== "All") {
                matchesType = c.discountType === typeFilter;
            }

            return matchesSearch && matchesStatus && matchesType;
        });
    }, [coupons, search, statusFilter, typeFilter]);

    // Copy code helper
    const handleCopyCode = (code) => {
        if (!code) return;
        navigator.clipboard.writeText(code).then(() => {
            setCopiedCode(code);
            setTimeout(() => setCopiedCode(null), 2000);
        }).catch(() => {});
    };

    // Form validation
    const validateForm = () => {
        const errors = {};
        if (!form.code.trim()) {
            errors.code = "Coupon code is required.";
        } else if (!/^[A-Za-z0-9_-]{3,20}$/.test(form.code.trim())) {
            errors.code = "Code must be 3-20 alphanumeric characters (e.g. WELCOME10).";
        }

        const discVal = Number(form.discountValue);
        if (!form.discountValue || Number.isNaN(discVal) || discVal <= 0) {
            errors.discountValue = "Discount value must be greater than 0.";
        } else if (form.discountType === "percentage" && discVal > 100) {
            errors.discountValue = "Percentage discount cannot exceed 100%.";
        }

        if (form.minimumOrder && Number(form.minimumOrder) < 0) {
            errors.minimumOrder = "Minimum order amount cannot be negative.";
        }

        if (form.maximumDiscount && Number(form.maximumDiscount) < 0) {
            errors.maximumDiscount = "Maximum discount amount cannot be negative.";
        }

        if (form.startDate && form.endDate && new Date(form.startDate) > new Date(form.endDate)) {
            errors.endDate = "Expiry date must be after the start date.";
        }

        if (form.usageLimit && Number(form.usageLimit) < 0) {
            errors.usageLimit = "Usage limit cannot be negative.";
        }

        setFormErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleFormSubmit = async (e) => {
        e.preventDefault();
        if (!validateForm()) return;

        setIsSubmitting(true);
        const payload = {
            code: form.code.trim().toUpperCase(),
            description: form.description.trim(),
            discountType: form.discountType,
            discountValue: Number(form.discountValue) || 0,
            minimumOrder: Number(form.minimumOrder) || 0,
            maximumDiscount: form.discountType === "percentage" ? (Number(form.maximumDiscount) || 0) : 0,
            startDate: form.startDate ? new Date(form.startDate) : null,
            endDate: form.endDate ? new Date(form.endDate) : null,
            usageLimit: Number(form.usageLimit) || 0,
            status: form.status,
            active: form.status === "Active",
        };

        try {
            if (editingId) {
                // Update
                const res = await fetch(`${API_BASE_URL}/api/coupons/${editingId}`, {
                    method: "PUT",
                    headers: { "Content-Type": "application/json", ...getAdminAuthHeader() },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    throw new Error(data.message || `Server returned ${res.status} while updating coupon`);
                }
                if (data.success && data.coupon) {
                    const updatedList = coupons.map((c) =>
                        (c.id === editingId || c._id === editingId) ? { ...c, ...data.coupon, id: data.coupon._id || editingId } : c
                    );
                    setCoupons(updatedList);
                    localStorage.setItem("shopkartCoupons", JSON.stringify(updatedList));
                }
                setFeedback({ type: "success", message: `Coupon "${payload.code}" updated successfully.` });
            } else {
                // Create
                const res = await fetch(`${API_BASE_URL}/api/coupons`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json", ...getAdminAuthHeader() },
                    body: JSON.stringify(payload),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    throw new Error(data.message || `Server returned ${res.status} while creating coupon`);
                }
                const newCoupon = (data.success && data.coupon)
                    ? { ...data.coupon, id: data.coupon._id }
                    : { ...payload, id: `coupon-${Date.now()}`, usedCount: 0, createdAt: new Date().toISOString() };

                const updatedList = [newCoupon, ...coupons];
                setCoupons(updatedList);
                localStorage.setItem("shopkartCoupons", JSON.stringify(updatedList));
                setFeedback({ type: "success", message: `Coupon "${payload.code}" created successfully.` });
            }

            window.dispatchEvent(new Event("shopkart-coupons-updated"));
            setShowForm(false);
            setEditingId(null);
            setForm(emptyCoupon);
            setTimeout(() => setFeedback(null), 4000);
        } catch (err) {
            console.error("Save coupon error:", err);
            setFeedback({ type: "error", message: err.message || "Failed to save coupon to server." });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEdit = (c) => {
        setEditingId(c.id || c._id);
        setForm({
            code: c.code || "",
            description: c.description || "",
            discountType: c.discountType || "percentage",
            discountValue: c.discountValue ?? "",
            minimumOrder: c.minimumOrder ?? "",
            maximumDiscount: c.maximumDiscount ?? "",
            startDate: formatDateForInput(c.startDate),
            endDate: formatDateForInput(c.endDate),
            usageLimit: c.usageLimit ?? "",
            status: c.status || "Active",
        });
        setFormErrors({});
        setShowForm(true);
    };

    const toggleCouponStatus = async (coupon) => {
        const id = coupon.id || coupon._id;
        const newStatus = coupon.status === "Active" ? "Inactive" : "Active";

        try {
            const res = await fetch(`${API_BASE_URL}/api/coupons/${id}`, {
                method: "PUT",
                headers: { "Content-Type": "application/json", ...getAdminAuthHeader() },
                body: JSON.stringify({ status: newStatus, active: newStatus === "Active" }),
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                setFeedback({ type: "error", message: errData.message || `Failed to update coupon "${coupon.code}".` });
                return;
            }
        } catch (err) {
            setFeedback({ type: "error", message: err.message || `Network error updating coupon "${coupon.code}".` });
            return;
        }

        const updated = coupons.map((c) =>
            (c.id === id || c._id === id) ? { ...c, status: newStatus, active: newStatus === "Active" } : c
        );
        setCoupons(updated);
        localStorage.setItem("shopkartCoupons", JSON.stringify(updated));
        window.dispatchEvent(new Event("shopkart-coupons-updated"));

        setFeedback({
            type: "success",
            message: `Coupon "${coupon.code}" is now ${newStatus}.`,
        });
        setTimeout(() => setFeedback(null), 3000);
    };

    const confirmDeleteCoupon = async () => {
        if (!deleteModal) return;
        const { id, code } = deleteModal;

        try {
            const res = await fetch(`${API_BASE_URL}/api/coupons/${id}`, {
                method: "DELETE",
                headers: { ...getAdminAuthHeader() },
            });
            if (!res.ok && res.status !== 404) {
                const errData = await res.json().catch(() => ({}));
                setDeleteModal(null);
                setFeedback({ type: "error", message: errData.message || `Failed to delete coupon "${code}".` });
                return;
            }
        } catch (err) {
            setDeleteModal(null);
            setFeedback({ type: "error", message: err.message || `Network error deleting coupon "${code}".` });
            return;
        }

        const updated = coupons.filter((c) => c.id !== id && c._id !== id);
        setCoupons(updated);
        localStorage.setItem("shopkartCoupons", JSON.stringify(updated));
        window.dispatchEvent(new Event("shopkart-coupons-updated"));

        setDeleteModal(null);
        setFeedback({ type: "success", message: `Coupon "${code}" has been deleted.` });
        setTimeout(() => setFeedback(null), 3500);
    };

    return (
        <div className="admin-page">
            {/* Header */}
            <div className="admin-page-header">
                <div>
                    <h1>Coupons & Promotional Discounts</h1>
                    <p>Create, manage, and configure active discount codes and redemption rules.</p>
                </div>
                <div style={{ display: "flex", gap: "10px" }}>
                    <button
                        type="button"
                        className="admin-secondary-button"
                        onClick={loadCoupons}
                        style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                        title="Reload coupons from database"
                    >
                        <RefreshCw size={15} />
                        <span>Refresh</span>
                    </button>
                    <button
                        type="button"
                        className="admin-primary-button"
                        onClick={() => {
                            setForm(emptyCoupon);
                            setFormErrors({});
                            setEditingId(null);
                            setShowForm(true);
                        }}
                        style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                    >
                        <Plus size={16} />
                        <span>Create Coupon</span>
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

            {/* KPI Stat Cards */}
            <div
                className="admin-stats-grid"
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                    gap: "14px",
                    marginBottom: "22px",
                }}
            >
                <div className="admin-stat-card" style={{ borderLeft: "4px solid #10b981" }}>
                    <p>Active Coupons</p>
                    <h2>{metrics.activeCount}</h2>
                    <span style={{ fontSize: "12px", color: "#059669" }}>
                        Ready for customer redemption
                    </span>
                </div>

                <div className="admin-stat-card" style={{ borderLeft: "4px solid #2563eb" }}>
                    <p>Total Redemptions</p>
                    <h2>{metrics.totalUsed.toLocaleString("en-IN")}</h2>
                    <span style={{ fontSize: "12px", color: "#64748b" }}>
                        Applied on verified orders
                    </span>
                </div>

                <div className="admin-stat-card" style={{ borderLeft: "4px solid #f59e0b" }}>
                    <p>Average Discount Value</p>
                    <h2>{metrics.avgDiscount}%</h2>
                    <span style={{ fontSize: "12px", color: "#d97706" }}>
                        Across promotional campaigns
                    </span>
                </div>

                <div className="admin-stat-card" style={{ borderLeft: "4px solid #64748b" }}>
                    <p>Expired / Inactive</p>
                    <h2>{metrics.total - metrics.activeCount}</h2>
                    <span style={{ fontSize: "12px", color: "#64748b" }}>
                        Historical coupon records
                    </span>
                </div>
            </div>

            {/* Search and Filters */}
            <div className="admin-panel" style={{ padding: "16px 20px", marginBottom: "20px" }}>
                <div
                    style={{
                        display: "flex",
                        gap: "12px",
                        alignItems: "center",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                    }}
                >
                    <div style={{ display: "flex", gap: "10px", flex: 1, minWidth: "280px", flexWrap: "wrap" }}>
                        <div style={{ position: "relative", width: "100%", maxWidth: "320px" }}>
                            <Search
                                size={16}
                                style={{
                                    position: "absolute",
                                    left: "12px",
                                    top: "50%",
                                    transform: "translateY(-50%)",
                                    color: "#94a3b8",
                                }}
                            />
                            <input
                                type="text"
                                className="admin-input"
                                placeholder="Search coupon code or description..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                style={{ paddingLeft: "36px", height: "40px", width: "100%" }}
                            />
                        </div>

                        <select
                            className="admin-select"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            style={{ height: "40px", minWidth: "140px" }}
                        >
                            <option value="All">All Statuses</option>
                            <option value="Active">Active Only</option>
                            <option value="Inactive">Inactive Only</option>
                            <option value="Expired">Expired</option>
                        </select>

                        <select
                            className="admin-select"
                            value={typeFilter}
                            onChange={(e) => setTypeFilter(e.target.value)}
                            style={{ height: "40px", minWidth: "150px" }}
                        >
                            <option value="All">All Discount Types</option>
                            <option value="percentage">Percentage (%)</option>
                            <option value="fixed">Flat Amount (₹)</option>
                        </select>
                    </div>

                    <div style={{ fontSize: "13px", color: "#64748b", fontWeight: 600 }}>
                        Showing {filteredCoupons.length} of {coupons.length} coupons
                    </div>
                </div>
            </div>

            {/* Coupons Table */}
            <div className="admin-panel">
                {loading ? (
                    <div style={{ padding: "40px 20px", textAlign: "center", color: "#64748b" }}>
                        <RefreshCw size={28} className="animate-spin" style={{ margin: "0 auto 10px" }} />
                        <p>Loading promotional coupons...</p>
                    </div>
                ) : filteredCoupons.length === 0 ? (
                    <div className="admin-empty-state" style={{ padding: "48px 20px", textAlign: "center" }}>
                        <Ticket size={40} color="#94a3b8" style={{ marginBottom: "12px" }} />
                        <h3 style={{ margin: "0 0 6px", color: "#1e293b" }}>No coupons found</h3>
                        <p style={{ margin: "0 0 16px", color: "#64748b", fontSize: "13.5px" }}>
                            {search || statusFilter !== "All" || typeFilter !== "All"
                                ? "Try adjusting your search criteria or filter options."
                                : "Create your first promotional discount code to get started."}
                        </p>
                        <button
                            type="button"
                            className="admin-primary-button"
                            onClick={() => {
                                setForm(emptyCoupon);
                                setEditingId(null);
                                setShowForm(true);
                            }}
                        >
                            Create First Coupon
                        </button>
                    </div>
                ) : (
                    <div className="admin-table-container">
                        <table className="admin-table" style={{ width: "100%", fontSize: "13.5px" }}>
                            <thead>
                                <tr>
                                    <th>Coupon Code</th>
                                    <th>Discount Type & Value</th>
                                    <th>Min. Order</th>
                                    <th>Redemptions / Limit</th>
                                    <th>Validity Period</th>
                                    <th>Status</th>
                                    <th style={{ textAlign: "right" }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredCoupons.map((c) => {
                                    const id = c.id || c._id;
                                    const now = new Date();
                                    const isExpired = c.endDate && new Date(c.endDate) < now;
                                    const isActive = c.status === "Active" && !isExpired;
                                    const isPercentage = c.discountType === "percentage";

                                    return (
                                        <tr key={id}>
                                            <td>
                                                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                                    <span
                                                        style={{
                                                            fontFamily: "monospace",
                                                            fontWeight: 800,
                                                            fontSize: "14px",
                                                            color: "#1e293b",
                                                            background: "#f1f5f9",
                                                            padding: "4px 8px",
                                                            borderRadius: "6px",
                                                            border: "1px dashed #cbd5e1",
                                                            letterSpacing: "0.5px",
                                                        }}
                                                    >
                                                        {c.code}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCopyCode(c.code)}
                                                        style={{
                                                            background: "none",
                                                            border: "none",
                                                            cursor: "pointer",
                                                            color: copiedCode === c.code ? "#10b981" : "#94a3b8",
                                                            padding: "2px",
                                                        }}
                                                        title="Copy code to clipboard"
                                                    >
                                                        {copiedCode === c.code ? <Check size={14} /> : <Copy size={14} />}
                                                    </button>
                                                </div>
                                                {c.description && (
                                                    <small
                                                        style={{
                                                            color: "#64748b",
                                                            display: "block",
                                                            marginTop: "3px",
                                                            maxWidth: "240px",
                                                            whiteSpace: "nowrap",
                                                            overflow: "hidden",
                                                            textOverflow: "ellipsis",
                                                        }}
                                                    >
                                                        {c.description}
                                                    </small>
                                                )}
                                            </td>
                                            <td>
                                                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                                    <span
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: "3px",
                                                            fontWeight: 700,
                                                            color: isPercentage ? "#7c3aed" : "#059669",
                                                            background: isPercentage ? "#f5f3ff" : "#ecfdf5",
                                                            padding: "3px 8px",
                                                            borderRadius: "6px",
                                                        }}
                                                    >
                                                        {isPercentage ? <Percent size={13} /> : <IndianRupee size={13} />}
                                                        <span>
                                                            {isPercentage ? `${c.discountValue}% OFF` : `₹${Number(c.discountValue).toLocaleString("en-IN")} OFF`}
                                                        </span>
                                                    </span>
                                                </div>
                                                {isPercentage && Number(c.maximumDiscount) > 0 && (
                                                    <small style={{ color: "#64748b", display: "block", marginTop: "2px" }}>
                                                        Up to ₹{Number(c.maximumDiscount).toLocaleString("en-IN")}
                                                    </small>
                                                )}
                                            </td>
                                            <td>
                                                <span style={{ fontWeight: 600, color: "#334155" }}>
                                                    {Number(c.minimumOrder) > 0 ? `₹${Number(c.minimumOrder).toLocaleString("en-IN")}` : "No minimum"}
                                                </span>
                                            </td>
                                            <td>
                                                <div style={{ fontWeight: 600, color: "#1e293b" }}>
                                                    {Number(c.usedCount || 0).toLocaleString("en-IN")}{" "}
                                                    <span style={{ color: "#94a3b8", fontWeight: 400 }}>
                                                        / {Number(c.usageLimit) > 0 ? Number(c.usageLimit).toLocaleString("en-IN") : "∞"}
                                                    </span>
                                                </div>
                                                {Number(c.usageLimit) > 0 && (
                                                    <div
                                                        style={{
                                                            width: "80px",
                                                            height: "4px",
                                                            background: "#f1f5f9",
                                                            borderRadius: "999px",
                                                            overflow: "hidden",
                                                            marginTop: "4px",
                                                        }}
                                                    >
                                                        <div
                                                            style={{
                                                                width: `${Math.min(100, Math.round((Number(c.usedCount || 0) / Number(c.usageLimit)) * 100))}%`,
                                                                height: "100%",
                                                                background: "#2563eb",
                                                            }}
                                                        />
                                                    </div>
                                                )}
                                            </td>
                                            <td>
                                                <div style={{ display: "flex", alignItems: "center", gap: "4px", color: isExpired ? "#ef4444" : "#475569" }}>
                                                    <Calendar size={13} />
                                                    <span>{formatDate(c.endDate)}</span>
                                                </div>
                                                {c.startDate && (
                                                    <small style={{ color: "#94a3b8", display: "block" }}>
                                                        From: {formatDate(c.startDate)}
                                                    </small>
                                                )}
                                            </td>
                                            <td>
                                                <span
                                                    style={{
                                                        fontSize: "11px",
                                                        fontWeight: 700,
                                                        padding: "4px 9px",
                                                        borderRadius: "999px",
                                                        background: isActive ? "#ecfdf5" : isExpired ? "#fef2f2" : "#f1f5f9",
                                                        color: isActive ? "#059669" : isExpired ? "#dc2626" : "#64748b",
                                                        border: `1px solid ${isActive ? "#a7f3d0" : isExpired ? "#fecaca" : "#e2e8f0"}`,
                                                    }}
                                                >
                                                    {isExpired ? "Expired" : c.status || "Active"}
                                                </span>
                                            </td>
                                            <td style={{ textAlign: "right" }}>
                                                <div style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleCouponStatus(c)}
                                                        style={{
                                                            background: "none",
                                                            border: "none",
                                                            cursor: "pointer",
                                                            color: isActive ? "#10b981" : "#94a3b8",
                                                            padding: "4px",
                                                        }}
                                                        title={isActive ? "Deactivate coupon" : "Activate coupon"}
                                                    >
                                                        {isActive ? <ToggleRight size={22} color="#10b981" /> : <ToggleLeft size={22} color="#94a3b8" />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="admin-table-action-btn"
                                                        onClick={() => handleEdit(c)}
                                                        title="Edit coupon configuration"
                                                    >
                                                        <Edit2 size={14} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="admin-table-action-btn delete"
                                                        onClick={() => setDeleteModal({ id, code: c.code })}
                                                        title="Delete coupon"
                                                    >
                                                        <Trash2 size={14} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Create / Edit Coupon Modal */}
            {showForm && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(15, 23, 42, 0.6)",
                        backdropFilter: "blur(2px)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 9999,
                        padding: "16px",
                    }}
                    role="dialog"
                    aria-modal="true"
                >
                    <div
                        style={{
                            background: "#ffffff",
                            borderRadius: "16px",
                            width: "100%",
                            maxWidth: "560px",
                            maxHeight: "90vh",
                            overflowY: "auto",
                            boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1)",
                            border: "1px solid #e2e8f0",
                        }}
                    >
                        <div
                            style={{
                                padding: "18px 22px",
                                borderBottom: "1px solid #e2e8f0",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                            }}
                        >
                            <h3 style={{ margin: 0, fontSize: "17px", color: "#0f172a" }}>
                                {editingId ? "Edit Coupon" : "Create New Coupon"}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setShowForm(false)}
                                style={{ background: "none", border: "none", color: "#64748b", cursor: "pointer" }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleFormSubmit} style={{ padding: "20px 22px" }}>
                            {/* Code & Type */}
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "14px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Coupon Code *
                                    </label>
                                    <input
                                        type="text"
                                        className="admin-input"
                                        placeholder="e.g. FESTIVE20"
                                        value={form.code}
                                        onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                                        style={{ textTransform: "uppercase", fontWeight: 700 }}
                                    />
                                    {formErrors.code && (
                                        <span style={{ fontSize: "11.5px", color: "#dc2626", marginTop: "3px", display: "block" }}>
                                            {formErrors.code}
                                        </span>
                                    )}
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Discount Type *
                                    </label>
                                    <select
                                        className="admin-select"
                                        value={form.discountType}
                                        onChange={(e) => setForm({ ...form, discountType: e.target.value })}
                                    >
                                        <option value="percentage">Percentage Discount (%)</option>
                                        <option value="fixed">Flat Amount Discount (₹)</option>
                                    </select>
                                </div>
                            </div>

                            {/* Description */}
                            <div style={{ marginBottom: "14px" }}>
                                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                    Campaign Description
                                </label>
                                <input
                                    type="text"
                                    className="admin-input"
                                    placeholder="e.g. 20% off on premium electronics and accessories"
                                    value={form.description}
                                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                                />
                            </div>

                            {/* Discount Value & Max Discount */}
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "14px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Discount Value ({form.discountType === "percentage" ? "%" : "₹"}) *
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        className="admin-input"
                                        placeholder={form.discountType === "percentage" ? "e.g. 15" : "e.g. 500"}
                                        value={form.discountValue}
                                        onChange={(e) => setForm({ ...form, discountValue: e.target.value })}
                                    />
                                    {formErrors.discountValue && (
                                        <span style={{ fontSize: "11.5px", color: "#dc2626", marginTop: "3px", display: "block" }}>
                                            {formErrors.discountValue}
                                        </span>
                                    )}
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Minimum Order Amount (₹)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        className="admin-input"
                                        placeholder="e.g. 999 (0 for none)"
                                        value={form.minimumOrder}
                                        onChange={(e) => setForm({ ...form, minimumOrder: e.target.value })}
                                    />
                                    {formErrors.minimumOrder && (
                                        <span style={{ fontSize: "11.5px", color: "#dc2626", marginTop: "3px", display: "block" }}>
                                            {formErrors.minimumOrder}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Max Discount & Usage Limit */}
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "14px" }}>
                                {form.discountType === "percentage" && (
                                    <div>
                                        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                            Max Discount Cap (₹)
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            className="admin-input"
                                            placeholder="e.g. 1000 (0 for no cap)"
                                            value={form.maximumDiscount}
                                            onChange={(e) => setForm({ ...form, maximumDiscount: e.target.value })}
                                        />
                                    </div>
                                )}

                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Total Usage Limit
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        className="admin-input"
                                        placeholder="e.g. 1000 (0 for unlimited)"
                                        value={form.usageLimit}
                                        onChange={(e) => setForm({ ...form, usageLimit: e.target.value })}
                                    />
                                </div>
                            </div>

                            {/* Validity Dates */}
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px", marginBottom: "14px" }}>
                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Start Date
                                    </label>
                                    <input
                                        type="date"
                                        className="admin-input"
                                        value={form.startDate}
                                        onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                                    />
                                </div>

                                <div>
                                    <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                        Expiry Date
                                    </label>
                                    <input
                                        type="date"
                                        className="admin-input"
                                        value={form.endDate}
                                        onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                                    />
                                    {formErrors.endDate && (
                                        <span style={{ fontSize: "11.5px", color: "#dc2626", marginTop: "3px", display: "block" }}>
                                            {formErrors.endDate}
                                        </span>
                                    )}
                                </div>
                            </div>

                            {/* Status */}
                            <div style={{ marginBottom: "20px" }}>
                                <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#334155", marginBottom: "6px" }}>
                                    Initial Status
                                </label>
                                <select
                                    className="admin-select"
                                    value={form.status}
                                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                                >
                                    <option value="Active">Active (Immediately Redeemable)</option>
                                    <option value="Inactive">Inactive (Disabled)</option>
                                </select>
                            </div>

                            {/* Actions */}
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", borderTop: "1px solid #e2e8f0", paddingTop: "16px" }}>
                                <button
                                    type="button"
                                    className="admin-secondary-button"
                                    onClick={() => setShowForm(false)}
                                    disabled={isSubmitting}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="admin-primary-button"
                                    disabled={isSubmitting}
                                >
                                    {isSubmitting ? "Saving..." : editingId ? "Save Changes" : "Create Coupon"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Consequential Delete Confirmation Modal */}
            {deleteModal && (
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
                            Delete Coupon Code
                        </h3>
                        <p style={{ margin: "0 0 20px", color: "#475569", fontSize: "13.5px", lineHeight: 1.5 }}>
                            Are you sure you want to permanently delete coupon <strong>&ldquo;{deleteModal.code}&rdquo;</strong>? Customers will no longer be able to redeem this code at checkout.
                        </p>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                            <button
                                type="button"
                                className="admin-secondary-button"
                                onClick={() => setDeleteModal(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="admin-primary-button"
                                style={{ background: "#dc2626" }}
                                onClick={confirmDeleteCoupon}
                            >
                                Delete Coupon
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminCoupons;