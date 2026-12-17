import { useState, useEffect, useRef } from "react";
import API_BASE_URL from "../../config/api";
import { subscribeToAllChats } from "../../services/customerServiceChat";
import {
    NavLink,
    Outlet,
    useNavigate,
    useLocation,
    Link
} from "react-router-dom";

import {
    LayoutDashboard,
    Package,
    Tags,
    Boxes,
    ShoppingCart,
    Truck,
    Users,
    CreditCard,
    Bell,
    Star,
    Ticket,
    BarChart3,
    Settings,
    LogOut,
    Headphones,
    Menu,
    X,
    ExternalLink,
    Store,
    ChevronLeft,
    ChevronRight,
    ChevronDown,
    Shield
} from "lucide-react";

const navigationGroups = [
    {
        title: "Overview",
        items: [
            { name: "Dashboard", path: "/admin", icon: LayoutDashboard, exact: true }
        ]
    },
    {
        title: "Catalog & Stock",
        items: [
            { name: "Products", path: "/admin/products", icon: Package },
            { name: "Categories", path: "/admin/categories", icon: Tags },
            { name: "Inventory", path: "/admin/inventory", icon: Boxes }
        ]
    },
    {
        title: "Sales & Orders",
        items: [
            { name: "Orders", path: "/admin/orders", icon: ShoppingCart },
            { name: "Shipments", path: "/admin/shipments", icon: Truck },
            { name: "Payments", path: "/admin/payments", icon: CreditCard }
        ]
    },
    {
        title: "Customers & Service",
        items: [
            { name: "Customers", path: "/admin/customers", icon: Users },
            { name: "Customer Support", path: "/admin/support", icon: Headphones, badgeKey: "support" },
            { name: "Reviews", path: "/admin/reviews", icon: Star }
        ]
    },
    {
        title: "Marketing & Insights",
        items: [
            { name: "Coupons", path: "/admin/coupons", icon: Ticket },
            { name: "Reports", path: "/admin/reports", icon: BarChart3 }
        ]
    },
    {
        title: "System & Settings",
        items: [
            { name: "Notifications", path: "/admin/notifications", icon: Bell, badgeKey: "notifications" },
            { name: "Settings", path: "/admin/settings", icon: Settings }
        ]
    }
];

const getStoredPendingCounts = () => {
    try {
        const notifs = JSON.parse(
            localStorage.getItem("shopkartNotifications") || "[]"
        );
        const unread = Array.isArray(notifs)
            ? notifs.filter((n) => !n.read).length
            : 0;

        const requests = JSON.parse(
            localStorage.getItem("shopkartSupportRequests") || "[]"
        );
        const pendingReqs = Array.isArray(requests)
            ? requests.filter(
                  (r) => r.status === "Waiting for Admin" || !r.adminRead
              ).length
            : 0;

        return { unread, pendingReqs };
    } catch (err) {
        console.warn("Could not read badge counts from localStorage", err);
        return { unread: 0, pendingReqs: 0 };
    }
};

const getStoredAdminUser = () => {
    try {
        const saved = JSON.parse(localStorage.getItem("adminUser") || "{}");
        if (saved && typeof saved === "object") {
            return {
                name: saved.name || "Administrator",
                email: saved.email || "admin@shopkart.com",
                role: saved.role ? (saved.role === "admin" ? "Store Admin" : saved.role) : "Store Admin"
            };
        }
    } catch (err) {
        console.warn("Could not load stored adminUser", err);
    }
    return { name: "Administrator", email: "admin@shopkart.com", role: "Store Admin" };
};

const resolveRouteInfo = (pathname) => {
    for (const group of navigationGroups) {
        for (const item of group.items) {
            if (item.path === "/admin") {
                if (pathname === "/admin") {
                    return {
                        name: "Dashboard",
                        title: "ShopKart Operations",
                        group: group.title,
                        item
                    };
                }
            } else if (
                pathname === item.path ||
                pathname.startsWith(item.path + "/")
            ) {
                const isSubRoute =
                    pathname.startsWith(item.path + "/") &&
                    pathname !== item.path;
                let subLabel = "";
                if (isSubRoute) {
                    const rest = pathname.slice(item.path.length + 1);
                    subLabel = rest.includes("edit")
                        ? "Edit"
                        : rest.includes("new")
                        ? "Create"
                        : "Details";
                }
                return {
                    name: item.name,
                    title: isSubRoute ? `${item.name} / ${subLabel}` : item.name,
                    group: group.title,
                    subLabel,
                    item
                };
            }
        }
    }
    return { name: "Operations", title: "Admin Portal", group: "Portal", item: null };
};

function AdminLayout() {
    const navigate = useNavigate();
    const location = useLocation();
    const [pendingCount, setPendingCount] = useState(() => getStoredPendingCounts().unread);
    const [supportPendingCount, setSupportPendingCount] = useState(() => getStoredPendingCounts().pendingReqs);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [profileMenuOpen, setProfileMenuOpen] = useState(false);
    const [currentPath, setCurrentPath] = useState(location.pathname);
    const profileRef = useRef(null);

    // Close drawers and dropdowns on location changes
    if (location.pathname !== currentPath) {
        setCurrentPath(location.pathname);
        if (mobileMenuOpen) setMobileMenuOpen(false);
        if (profileMenuOpen) setProfileMenuOpen(false);
    }

    // Persist desktop sidebar collapse state in localStorage
    const [desktopCollapsed, setDesktopCollapsed] = useState(() => {
        try {
            return localStorage.getItem("shopkartAdminSidebarCollapsed") === "true";
        } catch (err) {
            console.warn("Could not read sidebar collapse state", err);
            return false;
        }
    });

    const toggleDesktopSidebar = () => {
        setDesktopCollapsed((prev) => {
            const next = !prev;
            try {
                localStorage.setItem("shopkartAdminSidebarCollapsed", String(next));
            } catch (err) {
                console.warn("Could not save sidebar preference", err);
            }
            return next;
        });
    };

    // Load admin user metadata
    const [adminUser] = useState(() => getStoredAdminUser());

    // Live sync for notification badges & support counts (local + backend)
    useEffect(() => {
        let isMounted = true;
        let inFlight = false;

        const updateBadges = async () => {
            const counts = getStoredPendingCounts();
            if (isMounted) {
                setSupportPendingCount(counts.pendingReqs);
            }

            // Sync unread notifications from MongoDB backend
            const token = localStorage.getItem("shopkartAdminToken") || localStorage.getItem("shopkartToken");
            if (!token || inFlight) return;

            inFlight = true;
            try {
                const response = await fetch(`${API_BASE_URL}/api/notifications/unread-count`, {
                    headers: { Authorization: `Bearer ${token}` },
                });
                if (response.ok && isMounted) {
                    const data = await response.json();
                    if (typeof data?.count === "number") {
                        setPendingCount(data.count);
                    }
                }
            } catch {
                // Silently fallback to local count if network fails temporarily
            } finally {
                inFlight = false;
            }
        };

        updateBadges();

        const events = [
            "shopkart-notifications-updated",
            "shopkart-support-requests-updated",
            "shopkartSupportChatUpdated",
            "storage",
        ];

        events.forEach((e) => window.addEventListener(e, updateBadges));
        const unsubscribe = subscribeToAllChats(updateBadges);

        // Periodic polling (every 4 seconds) to detect incoming customer messages in real time
        const intervalId = setInterval(updateBadges, 4000);

        return () => {
            isMounted = false;
            clearInterval(intervalId);
            events.forEach((e) =>
                window.removeEventListener(e, updateBadges)
            );
            unsubscribe();
        };
    }, []);

    // Handle Escape key to dismiss mobile drawer or profile menu
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === "Escape") {
                setMobileMenuOpen(false);
                setProfileMenuOpen(false);
            }
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

    // Handle outside clicks to close profile menu dropdown
    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (profileRef.current && !profileRef.current.contains(e.target)) {
                setProfileMenuOpen(false);
            }
        };
        if (profileMenuOpen) {
            document.addEventListener("mousedown", handleOutsideClick);
            document.addEventListener("touchstart", handleOutsideClick);
        }
        return () => {
            document.removeEventListener("mousedown", handleOutsideClick);
            document.removeEventListener("touchstart", handleOutsideClick);
        };
    }, [profileMenuOpen]);

    // Prevent body scroll when mobile drawer is open
    useEffect(() => {
        if (mobileMenuOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [mobileMenuOpen]);

    const handleLogout = () => {
        localStorage.removeItem("adminLoggedIn");
        localStorage.removeItem("adminAccess");
        localStorage.removeItem("shopkartAdminToken");
        localStorage.removeItem("adminUser");
        navigate("/admin/login");
    };

    // Calculate current route breadcrumbs & contextual heading
    const currentRouteInfo = resolveRouteInfo(location.pathname);

    return (
        <div
            className={`admin-layout ${mobileMenuOpen ? "sidebar-open" : ""} ${
                desktopCollapsed ? "sidebar-collapsed" : ""
            }`}
        >
            {/* Mobile backdrop overlay */}
            {mobileMenuOpen && (
                <div
                    className="admin-sidebar-overlay"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-hidden="true"
                />
            )}

            {/* =========================================
                SIDEBAR
            ========================================== */}
            <aside
                id="admin-sidebar"
                className={`admin-sidebar ${mobileMenuOpen ? "open" : ""} ${
                    desktopCollapsed ? "collapsed" : ""
                }`}
                aria-label="Admin Navigation"
            >
                {/* Sidebar Header / Brand */}
                <div className="admin-sidebar-header">
                    <Link
                        to="/admin"
                        className="admin-sidebar-brand"
                        title="ShopKart Operations Dashboard"
                    >
                        <div className="admin-sidebar-logo-emblem" aria-hidden="true">
                            SK
                        </div>
                        <div className="admin-sidebar-brand-text">
                            <span className="admin-brand-name">ShopKart</span>
                            <span className="admin-brand-sub">Operations</span>
                        </div>
                    </Link>

                    {/* Desktop sidebar collapse button */}
                    <button
                        type="button"
                        className="admin-sidebar-toggle-btn hide-on-mobile"
                        onClick={toggleDesktopSidebar}
                        title={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                        aria-label={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                    >
                        {desktopCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
                    </button>

                    {/* Mobile close button */}
                    <button
                        type="button"
                        className="admin-sidebar-close-btn"
                        onClick={() => setMobileMenuOpen(false)}
                        aria-label="Close navigation menu"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* Sidebar Navigation */}
                <nav
                    className="admin-sidebar-nav"
                    role="navigation"
                    aria-label="Administration menu"
                >
                    {navigationGroups.map((group) => (
                        <div key={group.title} className="admin-nav-group">
                            <div className="admin-nav-group-title">
                                <span>{group.title}</span>
                            </div>

                            <div className="admin-nav-group-items">
                                {group.items.map((item) => {
                                    const Icon = item.icon;
                                    const hasBadge =
                                        (item.badgeKey === "notifications" && pendingCount > 0) ||
                                        (item.badgeKey === "support" && supportPendingCount > 0);
                                    const badgeCount =
                                        item.badgeKey === "notifications"
                                            ? pendingCount > 99
                                                ? "99+"
                                                : pendingCount
                                            : supportPendingCount > 99
                                            ? "99+"
                                            : supportPendingCount;

                                    return (
                                        <NavLink
                                            key={item.path}
                                            to={item.path}
                                            end={item.exact}
                                            onClick={() => setMobileMenuOpen(false)}
                                            title={
                                                desktopCollapsed
                                                    ? `${item.name}${hasBadge ? ` (${badgeCount})` : ""}`
                                                    : undefined
                                            }
                                            className={({ isActive }) =>
                                                `admin-sidebar-link ${isActive ? "active" : ""}`
                                            }
                                        >
                                            <div className="admin-sidebar-link-icon">
                                                <Icon size={19} />
                                                {desktopCollapsed && hasBadge && (
                                                    <span
                                                        className={`admin-collapsed-dot ${
                                                            item.badgeKey === "support" ? "support" : ""
                                                        }`}
                                                    />
                                                )}
                                            </div>
                                            <span className="admin-sidebar-link-text">
                                                {item.name}
                                            </span>

                                            {!desktopCollapsed && hasBadge && (
                                                <span
                                                    className={`admin-nav-badge ${
                                                        item.badgeKey === "support" ? "support" : ""
                                                    }`}
                                                >
                                                    {badgeCount}
                                                </span>
                                            )}
                                        </NavLink>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>

                {/* Sidebar Footer with Logout */}
                <div className="admin-sidebar-footer">
                    <button
                        type="button"
                        className="admin-logout-button"
                        onClick={handleLogout}
                        title="Sign out of Admin Portal"
                        aria-label="Sign out of Admin Portal"
                    >
                        <LogOut size={18} />
                        <span className="admin-logout-text">Sign Out</span>
                    </button>
                </div>
            </aside>

            {/* =========================================
                MAIN WRAPPER
            ========================================== */}
            <div className="admin-main">
                {/* Header */}
                <header className="admin-header">
                    <div className="admin-header-left">
                        {/* Mobile drawer hamburger button */}
                        <button
                            type="button"
                            className="admin-mobile-menu-btn"
                            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                            aria-label="Open navigation menu"
                            aria-expanded={mobileMenuOpen}
                        >
                            <Menu size={22} />
                        </button>

                        {/* Desktop sidebar toggle button */}
                        <button
                            type="button"
                            className="admin-desktop-menu-btn hide-on-mobile"
                            onClick={toggleDesktopSidebar}
                            title={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                            aria-label={desktopCollapsed ? "Expand sidebar" : "Collapse sidebar"}
                        >
                            <Menu size={20} />
                        </button>

                        {/* Context Breadcrumbs & Title */}
                        <div className="admin-header-titles">
                            <nav className="admin-breadcrumbs" aria-label="Breadcrumb">
                                <Link to="/admin" className="breadcrumb-link">
                                    Admin
                                </Link>
                                <span className="breadcrumb-separator">/</span>
                                <span className="breadcrumb-group hide-on-mobile">
                                    {currentRouteInfo.group}
                                </span>
                                <span className="breadcrumb-separator hide-on-mobile">/</span>
                                <span className="breadcrumb-current">
                                    {currentRouteInfo.name}
                                </span>
                                {currentRouteInfo.subLabel && (
                                    <>
                                        <span className="breadcrumb-separator">/</span>
                                        <span className="breadcrumb-sub">
                                            {currentRouteInfo.subLabel}
                                        </span>
                                    </>
                                )}
                            </nav>
                            <h1 className="admin-header-title">
                                {currentRouteInfo.title}
                            </h1>
                        </div>
                    </div>

                    <div className="admin-header-right">
                        {/* Live Customer Storefront Shortcut */}
                        <a
                            href="/home"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="admin-storefront-link"
                            title="View Customer Storefront in new tab"
                        >
                            <Store size={16} />
                            <span className="hide-on-mobile">Live Store</span>
                            <ExternalLink size={13} className="hide-on-mobile" />
                        </a>

                        {/* Customer Support Shortcut */}
                        <Link
                            to="/admin/support"
                            className="admin-header-icon-btn"
                            title="Customer Support Hub"
                            aria-label={`Customer Support${
                                supportPendingCount > 0 ? ` (${supportPendingCount} pending)` : ""
                            }`}
                        >
                            <Headphones size={18} />
                            {supportPendingCount > 0 && (
                                <span className="admin-icon-badge support">
                                    {supportPendingCount > 9 ? "9+" : supportPendingCount}
                                </span>
                            )}
                        </Link>

                        {/* System Notifications Shortcut */}
                        <Link
                            to="/admin/notifications"
                            className="admin-header-icon-btn"
                            title="System Notifications"
                            aria-label={`Notifications${
                                pendingCount > 0 ? ` (${pendingCount} unread)` : ""
                            }`}
                        >
                            <Bell size={18} />
                            {pendingCount > 0 && (
                                <span className="admin-icon-badge">
                                    {pendingCount > 9 ? "9+" : pendingCount}
                                </span>
                            )}
                        </Link>

                        {/* Profile Account Menu with Dropdown */}
                        <div className="admin-profile-container" ref={profileRef}>
                            <button
                                type="button"
                                className={`admin-profile-trigger ${profileMenuOpen ? "active" : ""}`}
                                onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                                aria-expanded={profileMenuOpen}
                                aria-haspopup="true"
                                aria-label="Admin account menu"
                            >
                                <div className="admin-profile-avatar">
                                    {adminUser.name.charAt(0).toUpperCase()}
                                    <span
                                        className="admin-status-dot"
                                        title="Active Administrator Session"
                                    />
                                </div>
                                <div className="admin-profile-info hide-on-mobile">
                                    <span className="admin-profile-name">
                                        {adminUser.name}
                                    </span>
                                    <span className="admin-profile-role">
                                        {adminUser.role}
                                    </span>
                                </div>
                                <ChevronDown
                                    size={14}
                                    className="admin-profile-chevron hide-on-mobile"
                                />
                            </button>

                            {/* Accessible Profile Dropdown Menu */}
                            {profileMenuOpen && (
                                <div className="admin-profile-dropdown" role="menu">
                                    <div className="admin-dropdown-header">
                                        <div className="admin-dropdown-user-name">
                                            {adminUser.name}
                                        </div>
                                        <div className="admin-dropdown-user-email">
                                            {adminUser.email}
                                        </div>
                                        <div className="admin-dropdown-user-badge">
                                            <Shield size={12} />
                                            <span>{adminUser.role}</span>
                                        </div>
                                    </div>

                                    <div className="admin-dropdown-divider" />

                                    <div className="admin-dropdown-links">
                                        <Link
                                            to="/admin/settings"
                                            className="admin-dropdown-item"
                                            onClick={() => setProfileMenuOpen(false)}
                                            role="menuitem"
                                        >
                                            <Settings size={15} />
                                            <span>Store Settings</span>
                                        </Link>

                                        <Link
                                            to="/admin/support"
                                            className="admin-dropdown-item"
                                            onClick={() => setProfileMenuOpen(false)}
                                            role="menuitem"
                                        >
                                            <Headphones size={15} />
                                            <span>Support Center</span>
                                        </Link>

                                        <a
                                            href="/home"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="admin-dropdown-item"
                                            onClick={() => setProfileMenuOpen(false)}
                                            role="menuitem"
                                        >
                                            <Store size={15} />
                                            <span>Customer Storefront</span>
                                            <ExternalLink
                                                size={12}
                                                style={{ marginLeft: "auto", opacity: 0.6 }}
                                            />
                                        </a>
                                    </div>

                                    <div className="admin-dropdown-divider" />

                                    <button
                                        type="button"
                                        className="admin-dropdown-item logout"
                                        onClick={() => {
                                            setProfileMenuOpen(false);
                                            handleLogout();
                                        }}
                                        role="menuitem"
                                    >
                                        <LogOut size={15} />
                                        <span>Sign Out</span>
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* Main Content Area */}
                <section className="admin-content">
                    <Outlet />
                </section>
            </div>
        </div>
    );
}

export default AdminLayout;