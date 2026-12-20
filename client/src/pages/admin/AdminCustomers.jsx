import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    Users,
    Search,
    Shield,
    ShieldAlert,
    ShoppingBag,
    Phone,
    Mail,
    MapPin,
    Calendar,
    ChevronLeft,
    ChevronRight,
    Send,
    ExternalLink,
    AlertCircle,
    CheckCircle2,
    X,
    MessageSquare,
    Copy,
    Check,
    ArrowUpDown,
    RotateCcw,
} from "lucide-react";
import API_BASE_URL from "../../config/api";
import {
    getAdminAuthHeader,
    getOrderAmount,
    getOrderId,
    readOrders,
} from "../../utils_admin";
import {
    getCustomerChatThreads,
    getCustomerChatCount,
    sendAdminMessage,
    subscribeToChat,
    subscribeToAllChats,
    playChatChime,
    startChatPolling,
    stopChatPolling,
} from "../../services/customerServiceChat";

function AdminCustomers() {
    const navigate = useNavigate();
    const [customers, setCustomers] = useState([]);
    const [orders, setOrders] = useState([]);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("All");
    const [sortOption, setSortOption] = useState("orders_desc");
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(10);
    const [error, setError] = useState("");
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [detailTab, setDetailTab] = useState("profile"); // profile, orders, support

    // Status change confirmation modal state
    const [statusConfirmModal, setStatusConfirmModal] = useState({
        isOpen: false,
        customer: null,
        targetStatus: "Active",
    });

    // Chat state inside details
    const [selectedChatKey, setSelectedChatKey] = useState("");
    const [adminChatMessage, setAdminChatMessage] = useState("");
    const [chatSending, setChatSending] = useState(false);
    const [chatError, setChatError] = useState("");
    const [, setChatRefreshCounter] = useState(0);
    const [copiedEmail, setCopiedEmail] = useState("");
    const chatEndRef = useRef(null);

    const load = useCallback(async () => {
        try {
            const savedCustomers = JSON.parse(
                localStorage.getItem("shopkartCustomers") || "[]"
            );
            const savedOrders = readOrders();

            setCustomers(Array.isArray(savedCustomers) ? savedCustomers : []);
            setOrders(Array.isArray(savedOrders) ? savedOrders : []);
            setError("");

            // Asynchronously sync with MongoDB server
            fetch(`${API_BASE_URL}/api/auth/customers`, {
                headers: { ...getAdminAuthHeader() }
            })
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    const serverCustomers = Array.isArray(data?.customers)
                        ? data.customers
                        : Array.isArray(data?.users)
                        ? data.users
                        : [];

                    if (serverCustomers.length === 0) return;

                    const mergedMap = new Map();
                    // Local customers first
                    (Array.isArray(savedCustomers) ? savedCustomers : []).forEach((c) => {
                        const key = String(c.email || c.phone || c.id || c._id || "").toLowerCase();
                        if (key) mergedMap.set(key, c);
                    });

                    // Server MongoDB users take precedence / supplement
                    serverCustomers.forEach((sc) => {
                        const key = String(sc.email || sc.phone || sc.id || sc._id || "").toLowerCase();
                        if (key) {
                            const existing = mergedMap.get(key) || {};
                            mergedMap.set(key, { ...existing, ...sc });
                        }
                    });

                    const merged = Array.from(mergedMap.values());
                    setCustomers(merged);
                    localStorage.setItem("shopkartCustomers", JSON.stringify(merged));
                })
                .catch((fetchErr) => {
                    console.warn("MongoDB customer sync warning:", fetchErr.message);
                });
        } catch (err) {
            console.error("Admin Customers load error:", err);
            setError("Unable to load customers. Please try again.");
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(load, 0);

        const handleUpdate = () => {
            load();
        };

        window.addEventListener("shopkart-orders-updated", handleUpdate);
        window.addEventListener("shopkart-customers-updated", handleUpdate);
        window.addEventListener("storage", handleUpdate);

        return () => {
            clearTimeout(timer);
            window.removeEventListener("shopkart-orders-updated", handleUpdate);
            window.removeEventListener("shopkart-customers-updated", handleUpdate);
            window.removeEventListener("storage", handleUpdate);
        };
    }, [load]);

    /*
     * Build customer records aggregated from registered users and orders.
     */
    const rows = useMemo(() => {
        const customerMap = new Map();

        const normalizeEmail = (value) =>
            String(value || "")
                .trim()
                .toLowerCase();

        const normalizePhone = (value) =>
            String(value || "").replace(/\D/g, "");

        // 1. Registered customers
        customers.forEach((customer, index) => {
            const email = normalizeEmail(customer.email);
            const phone = normalizePhone(customer.phone);

            const key =
                email ||
                phone ||
                String(customer.id || customer._id || `cust-reg-${index}`);

            customerMap.set(key, {
                ...customer,
                id:
                    customer.id ||
                    customer._id ||
                    email ||
                    phone ||
                    `cust-reg-${index}`,
                name: customer.name || customer.fullName || "Customer",
                email: customer.email || "",
                phone: customer.phone || customer.mobileNumber || "",
                address: customer.address || "",
                city: customer.city || "",
                district: customer.district || "",
                state: customer.state || "",
                pincode: customer.pincode || "",
                joinDate: customer.joinDate || customer.createdAt || "",
                orders: 0,
                spent: 0,
                lastOrder: "",
                status: customer.status || customer.accountStatus || "Active",
                orderList: [],
            });
        });

        // 2. Orders customers
        orders.forEach((order, oIndex) => {
            const customer = order.customer || order.user || {};

            const email = normalizeEmail(
                customer.email || order.customerEmail || order.email
            );
            const phone = normalizePhone(
                customer.phone || order.customerPhone || order.phone
            );
            const name =
                customer.name ||
                order.customerName ||
                order.name ||
                "Customer";

            const key = email || phone || normalizeEmail(name) || `order-cust-${oIndex}`;

            let existing = customerMap.get(key);

            if (!existing) {
                existing = {
                    id: email || phone || `cust-order-${oIndex}`,
                    name,
                    email: customer.email || order.customerEmail || order.email || "",
                    phone: customer.phone || order.customerPhone || order.phone || "",
                    address: customer.address || order.shippingAddress?.address || "",
                    city: customer.city || order.shippingAddress?.city || "",
                    district: customer.district || "",
                    state: customer.state || order.shippingAddress?.state || "",
                    pincode: customer.pincode || order.shippingAddress?.pincode || "",
                    joinDate: order.createdAt || "",
                    orders: 0,
                    spent: 0,
                    lastOrder: "",
                    status: "Active",
                    orderList: [],
                };
                customerMap.set(key, existing);
            }

            existing.orders += 1;
            existing.spent += Number(getOrderAmount(order)) || 0;

            const orderDate =
                order.createdAt || order.orderDate || order.date || "";

            if (
                orderDate &&
                (!existing.lastOrder || new Date(orderDate) > new Date(existing.lastOrder))
            ) {
                existing.lastOrder = orderDate;
            }

            existing.orderList.push(order);

            // Fill missing customer fields
            if (!existing.name || existing.name === "Customer") {
                existing.name = name;
            }
            if (!existing.email && email) {
                existing.email = email;
            }
            if (!existing.phone && phone) {
                existing.phone = phone;
            }
            if (!existing.address && customer.address) {
                existing.address = customer.address;
            }
            if (!existing.city && customer.city) {
                existing.city = customer.city;
            }
            if (!existing.pincode && customer.pincode) {
                existing.pincode = customer.pincode;
            }
        });

        return Array.from(customerMap.values());
    }, [customers, orders]);

    /*
     * KPI Aggregate Metrics
     */
    const stats = useMemo(() => {
        const totalCustomers = rows.length;
        const activeCount = rows.filter((r) => r.status !== "Blocked").length;
        const blockedCount = rows.filter((r) => r.status === "Blocked").length;
        const repeatBuyers = rows.filter((r) => r.orders >= 2).length;
        const totalRevenue = rows.reduce((sum, r) => sum + (Number(r.spent) || 0), 0);
        const avgSpent = totalCustomers > 0 ? Math.round(totalRevenue / totalCustomers) : 0;

        return {
            totalCustomers,
            activeCount,
            blockedCount,
            repeatBuyers,
            totalRevenue,
            avgSpent,
        };
    }, [rows]);

    /*
     * Filter & Search
     */
    const filteredRows = useMemo(() => {
        return rows.filter((customer) => {
            const q = search.trim().toLowerCase();

            const matchesSearch =
                !q ||
                [
                    customer.name,
                    customer.email,
                    customer.phone,
                    customer.city,
                    customer.id,
                ].some((value) =>
                    String(value || "")
                        .toLowerCase()
                        .includes(q)
                );

            let matchesFilter = true;
            if (filter === "Active") {
                matchesFilter = customer.status !== "Blocked";
            } else if (filter === "Blocked") {
                matchesFilter = customer.status === "Blocked";
            } else if (filter === "With Orders") {
                matchesFilter = customer.orders > 0;
            } else if (filter === "Repeat Buyers") {
                matchesFilter = customer.orders >= 2;
            }

            return matchesSearch && matchesFilter;
        });
    }, [rows, search, filter]);

    /*
     * Sorting
     */
    const sortedRows = useMemo(() => {
        return [...filteredRows].sort((a, b) => {
            if (sortOption === "orders_desc") {
                return (b.orders || 0) - (a.orders || 0);
            }
            if (sortOption === "orders_asc") {
                return (a.orders || 0) - (b.orders || 0);
            }
            if (sortOption === "spent_desc") {
                return (b.spent || 0) - (a.spent || 0);
            }
            if (sortOption === "spent_asc") {
                return (a.spent || 0) - (b.spent || 0);
            }
            if (sortOption === "name_asc") {
                return String(a.name || "").localeCompare(String(b.name || ""));
            }
            if (sortOption === "name_desc") {
                return String(b.name || "").localeCompare(String(a.name || ""));
            }
            if (sortOption === "recent_activity") {
                const dateA = a.lastOrder ? new Date(a.lastOrder).getTime() : 0;
                const dateB = b.lastOrder ? new Date(b.lastOrder).getTime() : 0;
                return dateB - dateA;
            }
            return 0;
        });
    }, [filteredRows, sortOption]);

    /*
     * Pagination
     */
    const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedRows = useMemo(() => {
        const start = (safePage - 1) * pageSize;
        return sortedRows.slice(start, start + pageSize);
    }, [sortedRows, safePage, pageSize]);

    /*
     * Copy email helper
     */
    const handleCopyEmail = (email, e) => {
        if (e) e.stopPropagation();
        if (!email) return;
        navigator.clipboard?.writeText(email);
        setCopiedEmail(email);
        setTimeout(() => setCopiedEmail(""), 2000);
    };

    /*
     * Confirmation Modal: Trigger status change
     */
    const handleRequestStatusChange = (customer, newStatus, e) => {
        if (e) e.stopPropagation();
        setStatusConfirmModal({
            isOpen: true,
            customer,
            targetStatus: newStatus,
        });
    };

    /*
     * Execute confirmed status update (persists to MongoDB + updates local cache)
     */
    const handleConfirmStatusChange = async () => {
        const { customer, targetStatus } = statusConfirmModal;
        if (!customer) return;

        const targetId = customer._id || customer.id || customer.email;
        try {
            const res = await fetch(`${API_BASE_URL}/api/auth/customers/${encodeURIComponent(targetId)}/status`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    ...getAdminAuthHeader(),
                },
                body: JSON.stringify({ status: targetStatus }),
            });
            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                setError(errData.message || `Failed to update customer status (${res.status}).`);
                setStatusConfirmModal({ isOpen: false, customer: null, targetStatus: "Active" });
                return;
            }
        } catch (err) {
            setError(err.message || "Network error updating customer status.");
            setStatusConfirmModal({ isOpen: false, customer: null, targetStatus: "Active" });
            return;
        }

        const updated = customers.map((item, index) => {
            const itemId =
                item._id ||
                item.id ||
                item.email ||
                index;

            return String(itemId) === String(targetId) || String(item.id) === String(customer.id)
                ? { ...item, status: targetStatus, accountStatus: targetStatus }
                : item;
        });

        const exists = updated.some((item, index) => {
            const itemId =
                item._id ||
                item.id ||
                item.email ||
                index;

            return String(itemId) === String(targetId) || String(item.id) === String(customer.id);
        });

        let finalCustomers = updated;
        if (!exists) {
            finalCustomers = [
                ...updated,
                {
                    id: customer.id,
                    _id: customer._id,
                    name: customer.name || "Customer",
                    email: customer.email || "",
                    phone: customer.phone || "",
                    address: customer.address || "",
                    city: customer.city || "",
                    pincode: customer.pincode || "",
                    status: targetStatus,
                    accountStatus: targetStatus,
                },
            ];
        }

        setCustomers(finalCustomers);
        localStorage.setItem("shopkartCustomers", JSON.stringify(finalCustomers));
        window.dispatchEvent(new Event("shopkart-customers-updated"));

        if (selectedCustomer && (String(selectedCustomer.id) === String(customer.id) || String(selectedCustomer._id) === String(customer._id))) {
            setSelectedCustomer({
                ...selectedCustomer,
                status: targetStatus,
                accountStatus: targetStatus,
            });
        }

        setStatusConfirmModal({
            isOpen: false,
            customer: null,
            targetStatus: "Active",
        });
    };

    /*
     * Open / Close customer details
     */
    const openCustomer = (customer, defaultTab = "profile") => {
        setSelectedCustomer(customer);
        setDetailTab(defaultTab);
        setChatError("");
    };

    const closeCustomer = () => {
        setSelectedCustomer(null);
    };

    /*
     * Chat Thread handling inside Customer Details
     */
    const customerChatThreads = selectedCustomer
        ? getCustomerChatThreads(selectedCustomer)
        : [];

    const activeChatKey =
        selectedChatKey && customerChatThreads.some((t) => t.key === selectedChatKey)
            ? selectedChatKey
            : customerChatThreads[0]?.key || "";

    const activeThread =
        customerChatThreads.find((t) => t.key === activeChatKey) ||
        customerChatThreads[0] ||
        null;

    const activeMessages = activeThread?.messages || [];

    useEffect(() => {
        if (!activeChatKey) return;
        const unsubscribe = subscribeToChat(activeChatKey, (_updatedMessages, newMsg) => {
            setChatRefreshCounter((c) => c + 1);
            if (newMsg && newMsg.sender === "customer") {
                playChatChime("message");
            }
        });

        let stopPoll = () => {};
        if (selectedCustomer && detailTab === "support") {
            stopPoll = startChatPolling(activeChatKey, (_updatedMessages, newMsg) => {
                setChatRefreshCounter((c) => c + 1);
                if (newMsg && newMsg.sender === "customer") {
                    playChatChime("message");
                }
            }, 2500);
        } else {
            stopChatPolling(activeChatKey);
        }

        return () => {
            unsubscribe();
            stopPoll();
            stopChatPolling(activeChatKey);
        };
    }, [activeChatKey, selectedCustomer, detailTab]);

    useEffect(() => {
        const unsubscribeAll = subscribeToAllChats(() => {
            setChatRefreshCounter((c) => c + 1);
        });
        return () => unsubscribeAll();
    }, []);

    useEffect(() => {
        if (selectedCustomer && detailTab === "support" && chatEndRef.current) {
            chatEndRef.current.scrollIntoView({ behavior: "smooth" });
        }
    }, [activeChatKey, activeMessages.length, selectedCustomer, detailTab]);

    const handleSendCustomerChat = async (e) => {
        if (e) e.preventDefault();
        const text = adminChatMessage.trim();
        if (!text || !activeChatKey || chatSending) return;

        setChatSending(true);
        setChatError("");

        try {
            const sent = sendAdminMessage({
                chatKey: activeChatKey,
                message: text,
                adminName: "Store Admin",
            });

            if (sent) {
                setAdminChatMessage(""); // clear draft on success
                setChatRefreshCounter((c) => c + 1);
            } else {
                setChatError("Failed to deliver message. Your draft has been preserved.");
            }
        } catch (err) {
            console.error("Error sending admin chat:", err);
            setChatError("Network error while sending message. Please try again.");
        } finally {
            setChatSending(false);
        }
    };

    const quickReplies = [
        "Hello! How can I assist you with your ShopKart orders today?",
        "Your order has been verified and will be dispatched promptly.",
        "We have received your support request and are processing the solution.",
        "Your request has been successfully resolved. Thank you for choosing ShopKart!",
    ];

    /*
     * Format helpers
     */
    const formatAmount = (amount) => {
        return Number(amount || 0).toLocaleString("en-IN");
    };

    const formatDate = (value) => {
        if (!value) return "—";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return "—";
        return date.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    /*
     * ========================================================
     * CUSTOMER DETAILS VIEW (ORGANIZED VIEW)
     * ========================================================
     */
    if (selectedCustomer) {
        const customerInitial = String(selectedCustomer.name || "C")
            .trim()
            .charAt(0)
            .toUpperCase();

        const avgOrderVal =
            selectedCustomer.orders > 0
                ? Math.round(selectedCustomer.spent / selectedCustomer.orders)
                : 0;

        return (
            <div className="admin-page">
                {/* Back & Breadcrumb Bar */}
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "14px",
                        marginBottom: "20px",
                        flexWrap: "wrap",
                    }}
                >
                    <button
                        type="button"
                        className="admin-customer-action-btn"
                        onClick={closeCustomer}
                        style={{ padding: "8px 16px" }}
                    >
                        <ChevronLeft size={16} />
                        Back to Customers
                    </button>

                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <button
                            type="button"
                            className="admin-customer-action-btn"
                            onClick={() => {
                                navigate(
                                    `/admin/support?search=${encodeURIComponent(
                                        selectedCustomer.email || selectedCustomer.name
                                    )}`
                                );
                            }}
                            title="Open this customer in Support Desk"
                        >
                            <ExternalLink size={14} />
                            Open in Support Desk
                        </button>
                    </div>
                </div>

                {/* Customer Profile Header Banner */}
                <div className="admin-customer-detail-header">
                    <div className="admin-customer-detail-hero">
                        <div className="admin-customer-detail-avatar">
                            {customerInitial}
                        </div>

                        <div className="admin-customer-detail-title-group">
                            <h1>
                                {selectedCustomer.name || "Customer"}
                                <span
                                    className={`admin-customer-status-badge ${
                                        selectedCustomer.status === "Blocked"
                                            ? "blocked"
                                            : "active"
                                    }`}
                                >
                                    {selectedCustomer.status === "Blocked" ? (
                                        <ShieldAlert size={12} />
                                    ) : (
                                        <Shield size={12} />
                                    )}
                                    {selectedCustomer.status || "Active"}
                                </span>
                            </h1>

                            <p>
                                {selectedCustomer.email && (
                                    <span>
                                        <Mail size={13} /> {selectedCustomer.email}
                                    </span>
                                )}
                                {selectedCustomer.phone && (
                                    <span>
                                        <Phone size={13} /> +91 {selectedCustomer.phone}
                                    </span>
                                )}
                                {selectedCustomer.city && (
                                    <span>
                                        <MapPin size={13} /> {selectedCustomer.city}
                                    </span>
                                )}
                            </p>
                        </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
                        <button
                            type="button"
                            className="admin-customer-action-btn"
                            onClick={(e) =>
                                handleRequestStatusChange(
                                    selectedCustomer,
                                    selectedCustomer.status === "Blocked"
                                        ? "Active"
                                        : "Blocked",
                                    e
                                )
                            }
                        >
                            {selectedCustomer.status === "Blocked" ? (
                                <>
                                    <CheckCircle2 size={14} color="#059669" />
                                    Unblock Customer
                                </>
                            ) : (
                                <>
                                    <ShieldAlert size={14} color="#dc2626" />
                                    Block Customer
                                </>
                            )}
                        </button>
                    </div>
                </div>

                {/* 4 Metric KPI Cards */}
                <div className="admin-customer-kpi-grid">
                    <div className="admin-customer-kpi-card">
                        <div className="admin-customer-kpi-content">
                            <span className="admin-customer-kpi-label">Orders Placed</span>
                            <span className="admin-customer-kpi-value">{selectedCustomer.orders}</span>
                            <span className="admin-customer-kpi-sub">
                                {selectedCustomer.orders === 1 ? "Single order" : "Total orders"}
                            </span>
                        </div>
                        <div className="admin-customer-kpi-icon-wrap blue">
                            <ShoppingBag size={20} />
                        </div>
                    </div>

                    <div className="admin-customer-kpi-card">
                        <div className="admin-customer-kpi-content">
                            <span className="admin-customer-kpi-label">Lifetime Spend</span>
                            <span className="admin-customer-kpi-value">
                                ₹{formatAmount(selectedCustomer.spent)}
                            </span>
                            <span className="admin-customer-kpi-sub">Gross customer value</span>
                        </div>
                        <div className="admin-customer-kpi-icon-wrap emerald">
                            <span style={{ fontSize: "18px", fontWeight: 800 }}>₹</span>
                        </div>
                    </div>

                    <div className="admin-customer-kpi-card">
                        <div className="admin-customer-kpi-content">
                            <span className="admin-customer-kpi-label">Avg Order Value</span>
                            <span className="admin-customer-kpi-value">
                                ₹{formatAmount(avgOrderVal)}
                            </span>
                            <span className="admin-customer-kpi-sub">Per transaction</span>
                        </div>
                        <div className="admin-customer-kpi-icon-wrap amber">
                            <ArrowUpDown size={20} />
                        </div>
                    </div>

                    <div className="admin-customer-kpi-card">
                        <div className="admin-customer-kpi-content">
                            <span className="admin-customer-kpi-label">Last Order</span>
                            <span className="admin-customer-kpi-value" style={{ fontSize: "18px" }}>
                                {formatDate(selectedCustomer.lastOrder)}
                            </span>
                            <span className="admin-customer-kpi-sub">
                                {selectedCustomer.email ? "Registered User" : "Guest Checkout"}
                            </span>
                        </div>
                        <div className="admin-customer-kpi-icon-wrap purple">
                            <Calendar size={20} />
                        </div>
                    </div>
                </div>

                {/* Navigation Tabs */}
                <div className="admin-customer-detail-tabs">
                    <button
                        type="button"
                        className={`admin-customer-detail-tab ${
                            detailTab === "profile" ? "active" : ""
                        }`}
                        onClick={() => setDetailTab("profile")}
                    >
                        <Users size={16} />
                        Profile & Addresses
                    </button>

                    <button
                        type="button"
                        className={`admin-customer-detail-tab ${
                            detailTab === "orders" ? "active" : ""
                        }`}
                        onClick={() => setDetailTab("orders")}
                    >
                        <ShoppingBag size={16} />
                        Order History ({selectedCustomer.orders})
                    </button>

                    <button
                        type="button"
                        className={`admin-customer-detail-tab ${
                            detailTab === "support" ? "active" : ""
                        }`}
                        onClick={() => setDetailTab("support")}
                    >
                        <MessageSquare size={16} />
                        Support & Inquiries ({activeMessages.length})
                    </button>
                </div>

                {/* TAB 1: PROFILE & ADDRESSES */}
                {detailTab === "profile" && (
                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
                            gap: "20px",
                        }}
                    >
                        <div className="admin-customer-profile-card">
                            <h2 style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>
                                Basic Profile Information
                            </h2>
                            <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "#64748b" }}>
                                Identity and communication records
                            </p>

                            <div className="admin-customer-profile-grid">
                                <div className="admin-customer-profile-item">
                                    <span className="admin-customer-profile-label">
                                        <Users size={12} /> Full Name
                                    </span>
                                    <span className="admin-customer-profile-val">
                                        {selectedCustomer.name || "Customer"}
                                    </span>
                                </div>

                                <div className="admin-customer-profile-item">
                                    <span className="admin-customer-profile-label">
                                        <Mail size={12} /> Email Address
                                    </span>
                                    <span className="admin-customer-profile-val">
                                        {selectedCustomer.email || "—"}
                                    </span>
                                </div>

                                <div className="admin-customer-profile-item">
                                    <span className="admin-customer-profile-label">
                                        <Phone size={12} /> Phone Number
                                    </span>
                                    <span className="admin-customer-profile-val">
                                        {selectedCustomer.phone ? `+91 ${selectedCustomer.phone}` : "—"}
                                    </span>
                                </div>

                                <div className="admin-customer-profile-item">
                                    <span className="admin-customer-profile-label">
                                        <Calendar size={12} /> Customer Since
                                    </span>
                                    <span className="admin-customer-profile-val">
                                        {selectedCustomer.joinDate
                                            ? formatDate(selectedCustomer.joinDate)
                                            : "Active Customer"}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="admin-customer-profile-card">
                            <h2 style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>
                                Delivery Address
                            </h2>
                            <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "#64748b" }}>
                                Default shipping destination on file
                            </p>

                            <div
                                style={{
                                    marginTop: "16px",
                                    padding: "16px",
                                    background: "#f8fafc",
                                    border: "1px solid #e2e8f0",
                                    borderRadius: "10px",
                                    lineHeight: "1.7",
                                    color: "#334155",
                                    fontSize: "13.5px",
                                }}
                            >
                                <div
                                    style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: "6px",
                                        fontWeight: 700,
                                        color: "#0f172a",
                                        marginBottom: "6px",
                                    }}
                                >
                                    <MapPin size={15} color="#2563eb" />
                                    <span>Saved Address</span>
                                </div>

                                {selectedCustomer.address ? (
                                    <div>
                                        <div>{selectedCustomer.address}</div>
                                        <div>
                                            {[
                                                selectedCustomer.city,
                                                selectedCustomer.district,
                                                selectedCustomer.state,
                                                selectedCustomer.pincode,
                                            ]
                                                .filter(Boolean)
                                                .join(", ")}
                                        </div>
                                    </div>
                                ) : (
                                    <span style={{ color: "#94a3b8" }}>
                                        No shipping address on record for this customer.
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* TAB 2: ORDER HISTORY */}
                {detailTab === "orders" && (
                    <div className="admin-panel">
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "12px",
                                marginBottom: "16px",
                                flexWrap: "wrap",
                            }}
                        >
                            <div>
                                <h2 style={{ margin: 0, fontSize: "16px" }}>Order History</h2>
                                <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "#64748b" }}>
                                    All purchases placed with this customer identity
                                </p>
                            </div>
                            <span
                                style={{
                                    padding: "6px 12px",
                                    borderRadius: "8px",
                                    background: "#eff6ff",
                                    color: "#2563eb",
                                    fontSize: "12px",
                                    fontWeight: 700,
                                }}
                            >
                                {selectedCustomer.orders} Total Orders
                            </span>
                        </div>

                        {selectedCustomer.orderList?.length > 0 ? (
                            <div className="admin-table-wrapper">
                                <table className="admin-table">
                                    <thead>
                                        <tr>
                                            <th>Order ID</th>
                                            <th>Date</th>
                                            <th>Amount</th>
                                            <th>Payment</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {selectedCustomer.orderList.map((order, idx) => {
                                            const oid = getOrderId(order) || `order-${idx}`;
                                            return (
                                                <tr key={oid}>
                                                    <td>
                                                        <strong style={{ color: "#1e293b" }}>#{oid}</strong>
                                                    </td>
                                                    <td>
                                                        {formatDate(
                                                            order.createdAt ||
                                                                order.orderDate ||
                                                                order.date
                                                        )}
                                                    </td>
                                                    <td>
                                                        <strong style={{ color: "#0f172a" }}>
                                                            ₹{formatAmount(getOrderAmount(order))}
                                                        </strong>
                                                    </td>
                                                    <td>
                                                        <span
                                                            style={{
                                                                textTransform: "uppercase",
                                                                fontSize: "11.5px",
                                                                fontWeight: 700,
                                                            }}
                                                        >
                                                            {order.paymentMethod || "COD"}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span
                                                            style={{
                                                                display: "inline-flex",
                                                                padding: "4px 10px",
                                                                borderRadius: "999px",
                                                                fontSize: "11.5px",
                                                                fontWeight: 700,
                                                                background: "#f1f5f9",
                                                                color: "#334155",
                                                            }}
                                                        >
                                                            {order.orderStatus || order.status || "Placed"}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <Link
                                                            to={`/admin/orders/${encodeURIComponent(oid)}`}
                                                            className="admin-customer-action-btn"
                                                            style={{ padding: "4px 10px", fontSize: "11.5px" }}
                                                        >
                                                            View Details <ExternalLink size={12} />
                                                        </Link>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="admin-empty-state">
                                <ShoppingBag size={36} color="#94a3b8" />
                                <h3>No orders on record</h3>
                                <p>This customer has not placed any orders yet.</p>
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 3: SUPPORT & LIVE INQUIRIES */}
                {detailTab === "support" && (
                    <div className="admin-panel">
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "12px",
                                marginBottom: "16px",
                                flexWrap: "wrap",
                            }}
                        >
                            <div>
                                <h2 style={{ margin: 0, fontSize: "16px" }}>
                                    Customer Support Conversations
                                </h2>
                                <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "#64748b" }}>
                                    Live message history with {selectedCustomer.name || "Customer"}
                                </p>
                            </div>

                            <button
                                type="button"
                                className="admin-customer-action-btn"
                                onClick={() =>
                                    navigate(
                                        `/admin/support?search=${encodeURIComponent(
                                            selectedCustomer.email || selectedCustomer.name
                                        )}`
                                    )
                                }
                            >
                                <ExternalLink size={14} />
                                Open in Dedicated Support Desk
                            </button>
                        </div>

                        {/* Thread Switcher if multiple */}
                        {customerChatThreads.length > 1 && (
                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "8px",
                                    flexWrap: "wrap",
                                    marginBottom: "16px",
                                    padding: "10px 14px",
                                    background: "#f8fafc",
                                    borderRadius: "10px",
                                    border: "1px solid #e2e8f0",
                                }}
                            >
                                <span
                                    style={{
                                        fontSize: "12px",
                                        fontWeight: 700,
                                        color: "#64748b",
                                        marginRight: "4px",
                                    }}
                                >
                                    Select Inquiry Thread:
                                </span>
                                {customerChatThreads.map((thread) => {
                                    const isSelected = thread.key === activeChatKey;
                                    return (
                                        <button
                                            key={thread.key}
                                            type="button"
                                            onClick={() => setSelectedChatKey(thread.key)}
                                            style={{
                                                border: isSelected
                                                    ? "1px solid #2563eb"
                                                    : "1px solid #cbd5e1",
                                                background: isSelected ? "#2563eb" : "#ffffff",
                                                color: isSelected ? "#ffffff" : "#334155",
                                                padding: "6px 12px",
                                                borderRadius: "8px",
                                                fontSize: "12px",
                                                fontWeight: 700,
                                                cursor: "pointer",
                                                display: "inline-flex",
                                                alignItems: "center",
                                                gap: "6px",
                                            }}
                                        >
                                            {thread.title}
                                            <span
                                                style={{
                                                    padding: "1px 6px",
                                                    borderRadius: "999px",
                                                    background: isSelected
                                                        ? "rgba(255, 255, 255, 0.28)"
                                                        : "#f1f5f9",
                                                    color: isSelected ? "#ffffff" : "#64748b",
                                                    fontSize: "10px",
                                                }}
                                            >
                                                {thread.messages?.length || 0}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {/* Message Feed Container */}
                        <div
                            style={{
                                background: "#f8fafc",
                                border: "1px solid #e2e8f0",
                                borderRadius: "12px",
                                padding: "18px",
                                minHeight: "260px",
                                maxHeight: "360px",
                                overflowY: "auto",
                                display: "flex",
                                flexDirection: "column",
                                gap: "12px",
                            }}
                        >
                            {activeMessages.length === 0 ? (
                                <div
                                    style={{
                                        display: "flex",
                                        flexDirection: "column",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        minHeight: "200px",
                                        color: "#94a3b8",
                                        textAlign: "center",
                                        padding: "20px",
                                    }}
                                >
                                    <MessageSquare size={36} color="#94a3b8" />
                                    <strong style={{ color: "#475569", fontSize: "14px", marginTop: "8px" }}>
                                        No messages in this inquiry thread yet
                                    </strong>
                                    <p style={{ fontSize: "12.5px", margin: "4px 0 0", maxWidth: "400px" }}>
                                        Type a message below to connect with {selectedCustomer.name || "Customer"}.
                                    </p>
                                </div>
                            ) : (
                                activeMessages.map((msg, idx) => {
                                    const isAdmin = msg.sender === "support" || msg.sender === "admin";
                                    const isAi = msg.sender === "assistant" || msg.sender === "ai";
                                    return (
                                        <div
                                            key={msg.id || idx}
                                            style={{
                                                display: "flex",
                                                flexDirection: "column",
                                                alignItems: isAdmin ? "flex-end" : "flex-start",
                                                maxWidth: "80%",
                                                alignSelf: isAdmin ? "flex-end" : "flex-start",
                                            }}
                                        >
                                            <div
                                                style={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    gap: "6px",
                                                    marginBottom: "3px",
                                                    fontSize: "11px",
                                                    fontWeight: 700,
                                                    color: isAdmin ? "#2563eb" : isAi ? "#7c3aed" : "#475569",
                                                }}
                                            >
                                                <span>
                                                    {isAdmin
                                                        ? "Store Admin (You)"
                                                        : isAi
                                                        ? "ShopKart Assistant"
                                                        : msg.customerName || selectedCustomer.name || "Customer"}
                                                </span>
                                                <span style={{ color: "#94a3b8", fontWeight: 400 }}>
                                                    {msg.createdAt
                                                        ? new Date(msg.createdAt).toLocaleTimeString("en-IN", {
                                                              hour: "2-digit",
                                                              minute: "2-digit",
                                                          })
                                                        : ""}
                                                </span>
                                            </div>

                                            <div
                                                style={{
                                                    padding: "10px 14px",
                                                    borderRadius: isAdmin
                                                        ? "14px 14px 3px 14px"
                                                        : "14px 14px 14px 3px",
                                                    background: isAdmin
                                                        ? "#12396b"
                                                        : isAi
                                                        ? "#f5f3ff"
                                                        : "#ffffff",
                                                    color: isAdmin ? "#ffffff" : "#1e293b",
                                                    border: isAdmin
                                                        ? "none"
                                                        : isAi
                                                        ? "1px solid #ddd6fe"
                                                        : "1px solid #e2e8f0",
                                                    fontSize: "13.5px",
                                                    lineHeight: "1.5",
                                                    wordBreak: "break-word",
                                                    boxShadow: "0 2px 4px rgba(0,0,0,0.03)",
                                                }}
                                            >
                                                {msg.message || msg.text}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={chatEndRef} />
                        </div>

                        {/* Error state alert */}
                        {chatError && (
                            <div
                                style={{
                                    marginTop: "10px",
                                    padding: "8px 12px",
                                    borderRadius: "8px",
                                    background: "#fef2f2",
                                    border: "1px solid #fecaca",
                                    color: "#b91c1c",
                                    fontSize: "12.5px",
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "6px",
                                }}
                            >
                                <AlertCircle size={14} />
                                <span>{chatError}</span>
                            </div>
                        )}

                        {/* Quick Reply Pills */}
                        <div style={{ marginTop: "12px" }}>
                            <div
                                style={{
                                    fontSize: "11px",
                                    fontWeight: 700,
                                    color: "#64748b",
                                    marginBottom: "6px",
                                    textTransform: "uppercase",
                                    letterSpacing: "0.04em",
                                }}
                            >
                                Quick Responses:
                            </div>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                                {quickReplies.map((qr) => (
                                    <button
                                        key={qr}
                                        type="button"
                                        onClick={() => setAdminChatMessage(qr)}
                                        style={{
                                            background: "#eff6ff",
                                            border: "1px solid #bfdbfe",
                                            color: "#1d4ed8",
                                            padding: "5px 10px",
                                            borderRadius: "6px",
                                            fontSize: "12px",
                                            fontWeight: 600,
                                            cursor: "pointer",
                                        }}
                                    >
                                        {qr}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Composer Form */}
                        <form
                            onSubmit={handleSendCustomerChat}
                            style={{
                                display: "flex",
                                gap: "10px",
                                marginTop: "12px",
                                alignItems: "center",
                            }}
                        >
                            <input
                                type="text"
                                className="admin-customer-search-input"
                                value={adminChatMessage}
                                onChange={(e) => setAdminChatMessage(e.target.value)}
                                placeholder={`Reply to ${selectedCustomer.name || "Customer"}...`}
                                disabled={chatSending}
                                style={{ padding: "0 14px", height: "42px" }}
                            />

                            <button
                                type="submit"
                                className="admin-customer-action-btn primary"
                                disabled={!adminChatMessage.trim() || chatSending}
                                style={{
                                    height: "42px",
                                    padding: "0 18px",
                                    opacity: !adminChatMessage.trim() || chatSending ? 0.6 : 1,
                                    cursor: !adminChatMessage.trim() || chatSending ? "not-allowed" : "pointer",
                                }}
                            >
                                {chatSending ? (
                                    <span>Sending...</span>
                                ) : (
                                    <>
                                        <span>Send Reply</span>
                                        <Send size={14} />
                                    </>
                                )}
                            </button>
                        </form>
                    </div>
                )}

                {/* Status Change Confirmation Modal */}
                {statusConfirmModal.isOpen && (
                    <div
                        className="admin-confirm-overlay"
                        onClick={() =>
                            setStatusConfirmModal({
                                isOpen: false,
                                customer: null,
                                targetStatus: "Active",
                            })
                        }
                    >
                        <div
                            className="admin-confirm-modal"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div
                                style={{
                                    display: "flex",
                                    alignItems: "center",
                                    gap: "10px",
                                    marginBottom: "14px",
                                }}
                            >
                                <div
                                    style={{
                                        width: "36px",
                                        height: "36px",
                                        borderRadius: "10px",
                                        background:
                                            statusConfirmModal.targetStatus === "Blocked"
                                                ? "#fee2e2"
                                                : "#ecfdf5",
                                        color:
                                            statusConfirmModal.targetStatus === "Blocked"
                                                ? "#dc2626"
                                                : "#059669",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                    }}
                                >
                                    {statusConfirmModal.targetStatus === "Blocked" ? (
                                        <ShieldAlert size={20} />
                                    ) : (
                                        <CheckCircle2 size={20} />
                                    )}
                                </div>
                                <h3 style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>
                                    Confirm Account Status Change
                                </h3>
                            </div>

                            <p
                                style={{
                                    margin: "0 0 16px",
                                    fontSize: "13.5px",
                                    lineHeight: "1.5",
                                    color: "#475569",
                                }}
                            >
                                Are you sure you want to change the account status of{" "}
                                <strong>
                                    {statusConfirmModal.customer?.name || "this customer"}
                                </strong>{" "}
                                to{" "}
                                <strong
                                    style={{
                                        color:
                                            statusConfirmModal.targetStatus === "Blocked"
                                                ? "#dc2626"
                                                : "#059669",
                                    }}
                                >
                                    {statusConfirmModal.targetStatus}
                                </strong>
                                ?
                            </p>

                            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                                <button
                                    type="button"
                                    className="admin-customer-action-btn"
                                    onClick={() =>
                                        setStatusConfirmModal({
                                            isOpen: false,
                                            customer: null,
                                            targetStatus: "Active",
                                        })
                                    }
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    className={`admin-customer-action-btn ${
                                        statusConfirmModal.targetStatus === "Blocked" ? "" : "primary"
                                    }`}
                                    style={
                                        statusConfirmModal.targetStatus === "Blocked"
                                            ? {
                                                  background: "#dc2626",
                                                  color: "#ffffff",
                                                  borderColor: "#dc2626",
                                              }
                                            : {}
                                    }
                                    onClick={handleConfirmStatusChange}
                                >
                                    Confirm Status Change
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        );
    }

    /*
     * ========================================================
     * MAIN CUSTOMER LISTING PAGE
     * ========================================================
     */
    return (
        <div className="admin-page">
            {/* Page Header */}
            <div className="admin-page-header">
                <div>
                    <h1>Customer Management</h1>
                    <p>
                        Directory of registered users, purchasing accounts, and support histories
                    </p>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <button
                        type="button"
                        className="admin-customer-action-btn"
                        onClick={load}
                        title="Reload customer database"
                    >
                        <RotateCcw size={14} />
                        Refresh
                    </button>
                    <div className="admin-order-total">
                        {rows.length} {rows.length === 1 ? "Customer" : "Customers"}
                    </div>
                </div>
            </div>

            {error && (
                <div
                    style={{
                        padding: "12px 16px",
                        borderRadius: "10px",
                        background: "#fef2f2",
                        border: "1px solid #fecaca",
                        color: "#b91c1c",
                        fontSize: "13.5px",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        marginBottom: "20px",
                    }}
                >
                    <AlertCircle size={16} />
                    <span>{error}</span>
                </div>
            )}

            {/* KPI Summary Cards */}
            <div className="admin-customer-kpi-grid">
                <div className="admin-customer-kpi-card">
                    <div className="admin-customer-kpi-content">
                        <span className="admin-customer-kpi-label">Total Customers</span>
                        <span className="admin-customer-kpi-value">{stats.totalCustomers}</span>
                        <span className="admin-customer-kpi-sub">Registered & guest profiles</span>
                    </div>
                    <div className="admin-customer-kpi-icon-wrap blue">
                        <Users size={20} />
                    </div>
                </div>

                <div className="admin-customer-kpi-card">
                    <div className="admin-customer-kpi-content">
                        <span className="admin-customer-kpi-label">Active Accounts</span>
                        <span className="admin-customer-kpi-value">{stats.activeCount}</span>
                        <span className="admin-customer-kpi-sub">In good standing</span>
                    </div>
                    <div className="admin-customer-kpi-icon-wrap emerald">
                        <Shield size={20} />
                    </div>
                </div>

                <div className="admin-customer-kpi-card">
                    <div className="admin-customer-kpi-content">
                        <span className="admin-customer-kpi-label">Repeat Buyers</span>
                        <span className="admin-customer-kpi-value">{stats.repeatBuyers}</span>
                        <span className="admin-customer-kpi-sub">2+ orders placed</span>
                    </div>
                    <div className="admin-customer-kpi-icon-wrap amber">
                        <ShoppingBag size={20} />
                    </div>
                </div>

                <div className="admin-customer-kpi-card">
                    <div className="admin-customer-kpi-content">
                        <span className="admin-customer-kpi-label">Lifetime Spend</span>
                        <span className="admin-customer-kpi-value">
                            ₹{formatAmount(stats.totalRevenue)}
                        </span>
                        <span className="admin-customer-kpi-sub">
                            ₹{formatAmount(stats.avgSpent)} avg/customer
                        </span>
                    </div>
                    <div className="admin-customer-kpi-icon-wrap purple">
                        <span style={{ fontSize: "18px", fontWeight: 800 }}>₹</span>
                    </div>
                </div>
            </div>

            {/* Search, Filter & Sort Toolbar */}
            <div className="admin-customer-toolbar">
                <div className="admin-customer-toolbar-row">
                    <div className="admin-customer-search-box">
                        <Search size={16} />
                        <input
                            type="text"
                            className="admin-customer-search-input"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by name, email, phone, city, or ID..."
                        />
                        {search && (
                            <button
                                type="button"
                                onClick={() => setSearch("")}
                                style={{
                                    position: "absolute",
                                    right: "12px",
                                    border: "none",
                                    background: "transparent",
                                    cursor: "pointer",
                                    color: "#94a3b8",
                                }}
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <div className="admin-customer-sort-group">
                        <span className="admin-customer-sort-label">Sort by:</span>
                        <select
                            className="admin-customer-select"
                            value={sortOption}
                            onChange={(e) => setSortOption(e.target.value)}
                        >
                            <option value="orders_desc">Orders (High to Low)</option>
                            <option value="orders_asc">Orders (Low to High)</option>
                            <option value="spent_desc">Spend (High to Low)</option>
                            <option value="spent_asc">Spend (Low to High)</option>
                            <option value="recent_activity">Recent Activity</option>
                            <option value="name_asc">Name (A - Z)</option>
                            <option value="name_desc">Name (Z - A)</option>
                        </select>

                        <select
                            className="admin-customer-select"
                            value={pageSize}
                            onChange={(e) => {
                                setPageSize(Number(e.target.value));
                                setCurrentPage(1);
                            }}
                            title="Rows per page"
                        >
                            <option value={10}>10 per page</option>
                            <option value={25}>25 per page</option>
                            <option value={50}>50 per page</option>
                        </select>
                    </div>
                </div>

                <div className="admin-customer-toolbar-row">
                    <div className="admin-customer-filter-pills">
                        {[
                            { key: "All", label: `All (${rows.length})` },
                            { key: "Active", label: `Active (${stats.activeCount})` },
                            { key: "Blocked", label: `Blocked (${stats.blockedCount})` },
                            { key: "With Orders", label: "With Orders" },
                            { key: "Repeat Buyers", label: `Repeat (${stats.repeatBuyers})` },
                        ].map((item) => (
                            <button
                                key={item.key}
                                type="button"
                                className={`admin-customer-pill ${
                                    filter === item.key ? "active" : ""
                                }`}
                                onClick={() => {
                                    setFilter(item.key);
                                    setCurrentPage(1);
                                }}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>

                    <span style={{ fontSize: "12.5px", color: "#64748b" }}>
                        Showing <strong>{paginatedRows.length}</strong> of{" "}
                        <strong>{sortedRows.length}</strong> results
                    </span>
                </div>
            </div>

            {/* Desktop Table */}
            <div className="admin-panel admin-customer-table-desktop">
                {paginatedRows.length === 0 ? (
                    <div className="admin-empty-state">
                        <Users size={36} color="#94a3b8" />
                        <h3>No customers match your criteria</h3>
                        <p>Try adjusting your search terms or filter selection.</p>
                    </div>
                ) : (
                    <div className="admin-table-wrapper">
                        <table className="admin-table">
                            <thead>
                                <tr>
                                    <th>Customer</th>
                                    <th>Contact Info</th>
                                    <th>Location</th>
                                    <th>Orders</th>
                                    <th>Total Spent</th>
                                    <th>Last Order</th>
                                    <th>Status</th>
                                    <th style={{ textAlign: "right" }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedRows.map((cust) => {
                                    const chatCount = getCustomerChatCount(cust);
                                    const initial = String(cust.name || "C")
                                        .trim()
                                        .charAt(0)
                                        .toUpperCase();

                                    return (
                                        <tr key={cust.id}>
                                            {/* Customer Avatar & Name */}
                                            <td>
                                                <div className="admin-customer-info-cell">
                                                    <div className="admin-customer-avatar">
                                                        {initial}
                                                    </div>
                                                    <div className="admin-customer-name-group">
                                                        <span className="admin-customer-name-text">
                                                            {cust.name || "Customer"}
                                                        </span>
                                                        <span className="admin-customer-id-text">
                                                            {cust.email ? "Registered" : "Guest"}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            {/* Contact Info */}
                                            <td>
                                                <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                                                    {cust.email ? (
                                                        <div
                                                            style={{
                                                                display: "flex",
                                                                alignItems: "center",
                                                                gap: "5px",
                                                                fontSize: "12.5px",
                                                            }}
                                                        >
                                                            <span>{cust.email}</span>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => handleCopyEmail(cust.email, e)}
                                                                style={{
                                                                    border: "none",
                                                                    background: "transparent",
                                                                    cursor: "pointer",
                                                                    color: "#94a3b8",
                                                                    padding: 0,
                                                                }}
                                                                title="Copy email"
                                                            >
                                                                {copiedEmail === cust.email ? (
                                                                    <Check size={12} color="#059669" />
                                                                ) : (
                                                                    <Copy size={12} />
                                                                )}
                                                            </button>
                                                        </div>
                                                    ) : (
                                                        <span style={{ color: "#94a3b8" }}>—</span>
                                                    )}
                                                    {cust.phone ? (
                                                        <span style={{ fontSize: "11.5px", color: "#64748b" }}>
                                                            +91 {cust.phone}
                                                        </span>
                                                    ) : null}
                                                </div>
                                            </td>

                                            {/* Location */}
                                            <td>
                                                {cust.city ? (
                                                    <span style={{ fontSize: "13px" }}>
                                                        {cust.city}
                                                        {cust.pincode ? ` (${cust.pincode})` : ""}
                                                    </span>
                                                ) : (
                                                    <span style={{ color: "#94a3b8" }}>—</span>
                                                )}
                                            </td>

                                            {/* Orders Count */}
                                            <td>
                                                <span
                                                    style={{
                                                        display: "inline-flex",
                                                        padding: "3px 9px",
                                                        borderRadius: "999px",
                                                        background: cust.orders > 0 ? "#eff6ff" : "#f1f5f9",
                                                        color: cust.orders > 0 ? "#2563eb" : "#64748b",
                                                        fontSize: "12px",
                                                        fontWeight: 700,
                                                    }}
                                                >
                                                    {cust.orders} {cust.orders === 1 ? "order" : "orders"}
                                                </span>
                                            </td>

                                            {/* Spent */}
                                            <td>
                                                <strong style={{ color: "#0f172a" }}>
                                                    ₹{formatAmount(cust.spent)}
                                                </strong>
                                            </td>

                                            {/* Last Order Date */}
                                            <td>
                                                <span style={{ fontSize: "12.5px", color: "#475569" }}>
                                                    {formatDate(cust.lastOrder)}
                                                </span>
                                            </td>

                                            {/* Status Badge */}
                                            <td>
                                                <span
                                                    className={`admin-customer-status-badge ${
                                                        cust.status === "Blocked" ? "blocked" : "active"
                                                    }`}
                                                >
                                                    {cust.status === "Blocked" ? "● Blocked" : "● Active"}
                                                </span>
                                            </td>

                                            {/* Actions */}
                                            <td style={{ textAlign: "right" }}>
                                                <div
                                                    style={{
                                                        display: "flex",
                                                        alignItems: "center",
                                                        justifyContent: "flex-end",
                                                        gap: "6px",
                                                        flexWrap: "wrap",
                                                    }}
                                                >
                                                    <button
                                                        type="button"
                                                        className="admin-customer-action-btn primary"
                                                        onClick={() => openCustomer(cust, "profile")}
                                                    >
                                                        Details
                                                    </button>

                                                    <button
                                                        type="button"
                                                        className="admin-customer-action-btn"
                                                        onClick={() => openCustomer(cust, "support")}
                                                        title="Customer Support Chat"
                                                    >
                                                        <MessageSquare size={13} />
                                                        {chatCount > 0 && <span>{chatCount}</span>}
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

            {/* Mobile Card List (Screen width < 768px) */}
            <div className="admin-customer-mobile-list">
                {paginatedRows.length === 0 ? (
                    <div className="admin-empty-state">
                        <Users size={32} color="#94a3b8" />
                        <h3>No customers match criteria</h3>
                    </div>
                ) : (
                    paginatedRows.map((cust) => {
                        const initial = String(cust.name || "C")
                            .trim()
                            .charAt(0)
                            .toUpperCase();
                        const chatCount = getCustomerChatCount(cust);

                        return (
                            <div key={cust.id} className="admin-customer-mobile-card">
                                <div className="admin-customer-mobile-header">
                                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                        <div className="admin-customer-avatar">
                                            {initial}
                                        </div>
                                        <div>
                                            <strong style={{ fontSize: "14px", color: "#0f172a" }}>
                                                {cust.name || "Customer"}
                                            </strong>
                                            <div style={{ fontSize: "11.5px", color: "#64748b" }}>
                                                {cust.email || cust.phone || "Guest Customer"}
                                            </div>
                                        </div>
                                    </div>

                                    <span
                                        className={`admin-customer-status-badge ${
                                            cust.status === "Blocked" ? "blocked" : "active"
                                        }`}
                                    >
                                        {cust.status === "Blocked" ? "Blocked" : "Active"}
                                    </span>
                                </div>

                                <div className="admin-customer-mobile-grid">
                                    <div className="admin-customer-mobile-grid-item">
                                        <span className="admin-customer-mobile-grid-label">Orders</span>
                                        <span className="admin-customer-mobile-grid-val">{cust.orders}</span>
                                    </div>
                                    <div className="admin-customer-mobile-grid-item">
                                        <span className="admin-customer-mobile-grid-label">Total Spent</span>
                                        <span className="admin-customer-mobile-grid-val">
                                            ₹{formatAmount(cust.spent)}
                                        </span>
                                    </div>
                                    <div className="admin-customer-mobile-grid-item">
                                        <span className="admin-customer-mobile-grid-label">Location</span>
                                        <span className="admin-customer-mobile-grid-val">
                                            {cust.city || "—"}
                                        </span>
                                    </div>
                                    <div className="admin-customer-mobile-grid-item">
                                        <span className="admin-customer-mobile-grid-label">Last Order</span>
                                        <span className="admin-customer-mobile-grid-val">
                                            {formatDate(cust.lastOrder)}
                                        </span>
                                    </div>
                                </div>

                                <div style={{ display: "flex", gap: "8px" }}>
                                    <button
                                        type="button"
                                        className="admin-customer-action-btn primary"
                                        style={{ flex: 1, justifyContent: "center" }}
                                        onClick={() => openCustomer(cust, "profile")}
                                    >
                                        View Details
                                    </button>

                                    <button
                                        type="button"
                                        className="admin-customer-action-btn"
                                        onClick={() => openCustomer(cust, "support")}
                                    >
                                        <MessageSquare size={14} />
                                        {chatCount > 0 && <span>{chatCount}</span>}
                                    </button>
                                </div>
                            </div>
                        );
                    })
                )}
            </div>

            {/* Pagination Bar */}
            {totalPages > 1 && (
                <div
                    style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginTop: "16px",
                        padding: "12px 16px",
                        background: "#ffffff",
                        borderRadius: "12px",
                        border: "1px solid #e2e8f0",
                        flexWrap: "wrap",
                        gap: "10px",
                    }}
                >
                    <span style={{ fontSize: "13px", color: "#64748b" }}>
                        Page <strong>{currentPage}</strong> of <strong>{totalPages}</strong>
                    </span>

                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <button
                            type="button"
                            className="admin-customer-action-btn"
                            disabled={currentPage === 1}
                            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                            style={{
                                opacity: currentPage === 1 ? 0.5 : 1,
                                cursor: currentPage === 1 ? "not-allowed" : "pointer",
                            }}
                        >
                            <ChevronLeft size={16} />
                            Previous
                        </button>

                        <button
                            type="button"
                            className="admin-customer-action-btn"
                            disabled={currentPage === totalPages}
                            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                            style={{
                                opacity: currentPage === totalPages ? 0.5 : 1,
                                cursor: currentPage === totalPages ? "not-allowed" : "pointer",
                            }}
                        >
                            Next
                            <ChevronRight size={16} />
                        </button>
                    </div>
                </div>
            )}

            {/* Status Change Confirmation Modal */}
            {statusConfirmModal.isOpen && (
                <div
                    className="admin-confirm-overlay"
                    onClick={() =>
                        setStatusConfirmModal({
                            isOpen: false,
                            customer: null,
                            targetStatus: "Active",
                        })
                    }
                >
                    <div
                        className="admin-confirm-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "10px",
                                marginBottom: "14px",
                            }}
                        >
                            <div
                                style={{
                                    width: "36px",
                                    height: "36px",
                                    borderRadius: "10px",
                                    background:
                                        statusConfirmModal.targetStatus === "Blocked"
                                            ? "#fee2e2"
                                            : "#ecfdf5",
                                    color:
                                        statusConfirmModal.targetStatus === "Blocked"
                                            ? "#dc2626"
                                            : "#059669",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                }}
                            >
                                {statusConfirmModal.targetStatus === "Blocked" ? (
                                    <ShieldAlert size={20} />
                                ) : (
                                    <CheckCircle2 size={20} />
                                )}
                            </div>
                            <h3 style={{ margin: 0, fontSize: "16px", color: "#0f172a" }}>
                                Confirm Account Status Change
                            </h3>
                        </div>

                        <p
                            style={{
                                margin: "0 0 16px",
                                fontSize: "13.5px",
                                lineHeight: "1.5",
                                color: "#475569",
                            }}
                        >
                            Are you sure you want to change the account status of{" "}
                            <strong>
                                {statusConfirmModal.customer?.name || "this customer"}
                            </strong>{" "}
                            to{" "}
                            <strong
                                style={{
                                    color:
                                        statusConfirmModal.targetStatus === "Blocked"
                                            ? "#dc2626"
                                            : "#059669",
                                }}
                            >
                                {statusConfirmModal.targetStatus}
                            </strong>
                            ?
                        </p>

                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                            <button
                                type="button"
                                className="admin-customer-action-btn"
                                onClick={() =>
                                    setStatusConfirmModal({
                                        isOpen: false,
                                        customer: null,
                                        targetStatus: "Active",
                                    })
                                }
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className={`admin-customer-action-btn ${
                                    statusConfirmModal.targetStatus === "Blocked" ? "" : "primary"
                                }`}
                                style={
                                    statusConfirmModal.targetStatus === "Blocked"
                                        ? {
                                              background: "#dc2626",
                                              color: "#ffffff",
                                              borderColor: "#dc2626",
                                          }
                                        : {}
                                }
                                onClick={handleConfirmStatusChange}
                            >
                                Confirm Status Change
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminCustomers;