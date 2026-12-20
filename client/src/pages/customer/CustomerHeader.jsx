import { useEffect, useState, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
    Search,
    ShoppingCart,
    Heart,
    Bell,
    User,
    Sun,
    Moon,
    X,
    Menu,
    ChevronDown,
    Package,
    Headphones,
    MapPin,
    Tag,
    Grid,
    LogOut,
    ArrowRight
} from "lucide-react";

import { getCustomerNotifications } from "../../utils/customerNotifications";
import { getCustomerCart, getCustomerWishlist, syncUserWishlistWithServer } from "../../utils/userStorage";
import { getProducts, clearProductsCache } from "../../api/products";
import { getInitialTheme, toggleTheme } from "../../utils/theme";
import { disconnectSupportSocket, getRoleAuthToken, getSupportSocket } from "../../services/socketClient";
import API_BASE_URL from "../../config/api";

import "./CustomerHeader.css";

const SEARCH_CATEGORIES = [
    "All",
    "Smartphones",
    "Laptops",
    "Headphones",
    "Audio",
    "Smart Watches",
    "Fashion",
    "Shoes",
    "Home Appliances",
    "Cameras",
    "Televisions",
    "Speakers",
    "Accessories"
];

function CustomerHeader({ active = "" }) {
    const location = useLocation();
    const navigate = useNavigate();

    // Search state
    const [search, setSearch] = useState("");
    const [searchCategory, setSearchCategory] = useState("All");

    // Live counts
    const [unreadNotifications, setUnreadNotifications] = useState(0);
    const [wishlistCount, setWishlistCount] = useState(0);
    const [cartCount, setCartCount] = useState(0);

    // Auth & User state
    const [currentUser, setCurrentUser] = useState(null);

    // Theme state
    const [currentTheme, setCurrentTheme] = useState(getInitialTheme());

    // Autocomplete state
    const [allProducts, setAllProducts] = useState([]);
    const [suggestions, setSuggestions] = useState([]);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const [selectedIndex, setSelectedIndex] = useState(-1);
    const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);

    // Menus & Drawers
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [accountMenuOpen, setAccountMenuOpen] = useState(false);

    const searchContainerRef = useRef(null);
    const accountDropdownRef = useRef(null);
    const accountTriggerRef = useRef(null);
    const hoverCloseTimeoutRef = useRef(null);
    const debounceTimerRef = useRef(null);

    // Sync theme
    useEffect(() => {
        const handleThemeChange = (e) => {
            if (e?.detail?.theme) {
                setCurrentTheme(e.detail.theme);
            }
        };

        window.addEventListener("shopkart-theme-changed", handleThemeChange);
        return () => window.removeEventListener("shopkart-theme-changed", handleThemeChange);
    }, []);

    // Load user state
    const refreshUser = () => {
        try {
            const token = localStorage.getItem("shopkartToken");
            const userStr = localStorage.getItem("shopkartUser");
            if (token && userStr) {
                const parsed = JSON.parse(userStr);
                setCurrentUser(parsed);
            } else {
                setCurrentUser(null);
            }
        } catch {
            setCurrentUser(null);
        }
    };

    // Load products catalogue for autocomplete
    useEffect(() => {
        let isMounted = true;
        getProducts()
            .then((products) => {
                if (isMounted && Array.isArray(products)) {
                    setAllProducts(products);
                }
            })
            .catch(() => {});

        return () => {
            isMounted = false;
        };
    }, []);

    // Close suggestions and account dropdown on outside click
    useEffect(() => {
        const handleClickOutside = (e) => {
            if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
                setShowSuggestions(false);
                setSelectedIndex(-1);
            }
            if (accountDropdownRef.current && !accountDropdownRef.current.contains(e.target)) {
                if (hoverCloseTimeoutRef.current) clearTimeout(hoverCloseTimeoutRef.current);
                setAccountMenuOpen(false);
            }
        };

        const handleEscapeKey = (e) => {
            if (e.key === "Escape") {
                setShowSuggestions(false);
                if (accountMenuOpen) {
                    if (hoverCloseTimeoutRef.current) clearTimeout(hoverCloseTimeoutRef.current);
                    setAccountMenuOpen(false);
                    accountTriggerRef.current?.focus();
                }
                setMobileMenuOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);
        document.addEventListener("keydown", handleEscapeKey);
        return () => {
            if (hoverCloseTimeoutRef.current) clearTimeout(hoverCloseTimeoutRef.current);
            document.removeEventListener("mousedown", handleClickOutside);
            document.removeEventListener("keydown", handleEscapeKey);
        };
    }, [accountMenuOpen]);

    const filterAndShow = (products, query, categoryFilter) => {
        const tokens = query.split(/\s+/).filter(Boolean);

        const matches = products.filter((p) => {
            // Category check if specific category is selected
            if (categoryFilter !== "All") {
                const prodCat = (p.category || "").toLowerCase();
                if (!prodCat.includes(categoryFilter.toLowerCase())) {
                    return false;
                }
            }

            const name = (p.name || p.productName || p.title || "").toLowerCase();
            const brand = (p.brand || "").toLowerCase();
            const category = (p.category || "").toLowerCase();
            const desc = (p.description || "").toLowerCase();

            const combined = `${name} ${brand} ${category} ${desc}`;
            return tokens.every((token) => combined.includes(token));
        });

        setSuggestions(matches.slice(0, 6));
        setShowSuggestions(true);
        setSelectedIndex(-1);
    };

    // Filter autocomplete suggestions with debouncing
    useEffect(() => {
        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
        }

        const query = search.trim().toLowerCase();

        if (!query) {
            setSuggestions([]);
            setShowSuggestions(false);
            setSelectedIndex(-1);
            return;
        }

        setIsLoadingSuggestions(true);

        debounceTimerRef.current = setTimeout(() => {
            if (!allProducts.length) {
                getProducts().then((prods) => {
                    if (Array.isArray(prods)) {
                        setAllProducts(prods);
                        filterAndShow(prods, query, searchCategory);
                    }
                    setIsLoadingSuggestions(false);
                }).catch(() => setIsLoadingSuggestions(false));
            } else {
                filterAndShow(allProducts, query, searchCategory);
                setIsLoadingSuggestions(false);
            }
        }, 220);

        return () => {
            if (debounceTimerRef.current) {
                clearTimeout(debounceTimerRef.current);
            }
        };
    }, [search, searchCategory, allProducts]);

    const refreshCounts = () => {
        refreshUser();

        // Refresh Notifications count
        try {
            const token = getRoleAuthToken("customer");
            if (token) {
                fetch(`${API_BASE_URL}/api/notifications/unread-count`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
                    .then((res) => (res.ok ? res.json() : null))
                    .then((data) => {
                        const rawCount = typeof data?.count === "number"
                            ? data.count
                            : (typeof data?.unreadCount === "number" ? data.unreadCount : null);
                        if (typeof rawCount === "number") {
                            setUnreadNotifications(rawCount);
                        } else {
                            const notifications = getCustomerNotifications();
                            setUnreadNotifications(
                                Array.isArray(notifications)
                                    ? notifications.filter((item) => !item.read && !item.isRead).length
                                    : 0
                            );
                        }
                    })
                    .catch(() => {
                        const notifications = getCustomerNotifications();
                        setUnreadNotifications(
                            Array.isArray(notifications)
                                ? notifications.filter((item) => !item.read && !item.isRead).length
                                : 0
                        );
                    });
            } else {
                const notifications = getCustomerNotifications();
                setUnreadNotifications(
                    Array.isArray(notifications)
                        ? notifications.filter((item) => !item.read && !item.isRead).length
                        : 0
                );
            }
        } catch {
            setUnreadNotifications(0);
        }

        // Refresh Wishlist count (account-scoped)
        try {
            const wishlist = getCustomerWishlist();
            setWishlistCount(Array.isArray(wishlist) ? wishlist.length : 0);
        } catch {
            setWishlistCount(0);
        }

        // Refresh Cart count (account-scoped)
        try {
            const cart = getCustomerCart();
            if (Array.isArray(cart)) {
                const total = cart.reduce(
                    (sum, item) => sum + (Number(item.quantity) || 1),
                    0
                );
                setCartCount(total);
            } else {
                setCartCount(0);
            }
        } catch {
            setCartCount(0);
        }
    };

    // Keep search input synced with URL
    useEffect(() => {
        const path = location.pathname;

        if (path !== "/search") {
            setSearch("");
            return;
        }

        const params = new URLSearchParams(location.search);
        setSearch(params.get("q") || "");
        const cat = params.get("category");
        if (cat && SEARCH_CATEGORIES.includes(cat)) {
            setSearchCategory(cat);
        } else {
            setSearchCategory("All");
        }
    }, [location.pathname, location.search]);

    // Listen for custom app events
    useEffect(() => {
        refreshCounts();
        syncUserWishlistWithServer().catch(() => {});

        const events = [
            "shopkart-customer-notifications-updated",
            "shopkartWishlistChanged",
            "shopkartCartChanged",
            "shopkartUserUpdated",
            "shopkartAuthChanged",
            "storage",
        ];

        const handleSyncEvent = (e) => {
            refreshCounts();
            if (e.type === "shopkartAuthChanged") {
                syncUserWishlistWithServer().catch(() => {});
            }
        };

        events.forEach((eventName) => {
            window.addEventListener(eventName, handleSyncEvent);
        });

        const custSocket = getSupportSocket("customer");
        const handleNotifSocket = () => {
            refreshCounts();
        };
        custSocket.on("notification:created", handleNotifSocket);
        custSocket.on("notification:updated", handleNotifSocket);

        return () => {
            custSocket.off("notification:created", handleNotifSocket);
            custSocket.off("notification:updated", handleNotifSocket);
            events.forEach((eventName) => {
                window.removeEventListener(eventName, handleSyncEvent);
            });
        };
    }, []);

    // Prevent body scroll when mobile menu is open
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

    const handleSearch = (event) => {
        if (event) event.preventDefault();

        const value = search.trim();
        setShowSuggestions(false);
        setMobileMenuOpen(false);

        const params = new URLSearchParams();
        if (value) params.set("q", value);
        if (searchCategory !== "All") params.set("category", searchCategory);

        const queryStr = params.toString();
        navigate(queryStr ? `/search?${queryStr}` : "/search");
    };

    const handleKeyDown = (e) => {
        if (!showSuggestions) return;

        if (e.key === "ArrowDown") {
            e.preventDefault();
            setSelectedIndex((prev) => (prev < suggestions.length - 1 ? prev + 1 : 0));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setSelectedIndex((prev) => (prev > 0 ? prev - 1 : suggestions.length - 1));
        } else if (e.key === "Enter") {
            if (selectedIndex >= 0 && selectedIndex < suggestions.length) {
                e.preventDefault();
                handleSelectSuggestion(suggestions[selectedIndex]);
            }
        } else if (e.key === "Escape") {
            setShowSuggestions(false);
            setSelectedIndex(-1);
        }
    };

    const handleSelectSuggestion = (product) => {
        setShowSuggestions(false);
        setSelectedIndex(-1);
        setMobileMenuOpen(false);
        const targetId = product.id || product.mongoId || product._id || product.productId;
        navigate(`/product/${targetId}`);
    };

    const clearSearch = () => {
        setSearch("");
        setShowSuggestions(false);
        setSelectedIndex(-1);

        if (location.pathname === "/search") {
            if (searchCategory !== "All") {
                navigate(`/search?category=${encodeURIComponent(searchCategory)}`);
            } else {
                navigate("/search");
            }
        }
    };

    const handleLogout = () => {
        if (hoverCloseTimeoutRef.current) clearTimeout(hoverCloseTimeoutRef.current);
        clearProductsCache();
        disconnectSupportSocket("customer");
        localStorage.removeItem("shopkartToken");
        localStorage.removeItem("shopkartCustomerToken");
        localStorage.removeItem("shopkartUser");
        localStorage.removeItem("shopkartLoggedIn");
        localStorage.removeItem("shopkartOrders");
        localStorage.removeItem("shopkartDeliveryAddresses");
        localStorage.removeItem("shopkartProfile");
        localStorage.removeItem("shopkartCommunicationPreferences");
        localStorage.removeItem("shopkartSupportTickets");
        try {
            sessionStorage.removeItem("shopkart_buynow_checkout");
            sessionStorage.removeItem("shopkart_pending_checkout");
        } catch {
            // ignore sessionStorage errors
        }
        setCurrentUser(null);
        setAccountMenuOpen(false);
        setMobileMenuOpen(false);
        window.dispatchEvent(new Event("shopkartAuthChanged"));
        window.dispatchEvent(new Event("shopkartUserUpdated"));
        window.dispatchEvent(new Event("shopkartCartChanged"));
        window.dispatchEvent(new Event("shopkartWishlistChanged"));
        window.dispatchEvent(new Event("shopkart-customer-notifications-updated"));
        navigate("/login");
    };

    const userFirstName = currentUser?.name
        ? currentUser.name.trim().split(" ")[0]
        : "";

    return (
        <header className="customer-header-wrapper">
            {/* =========================================================
                PRIMARY HEADER ROW (Amazon-inspired 3-zone layout)
            ========================================================= */}
            <div className="customer-header-primary">
                {/* 1. BRAND & MOBILE TOGGLE */}
                <div className="customer-header-left">
                    <button
                        type="button"
                        className="customer-header-mobile-toggle"
                        onClick={() => setMobileMenuOpen(true)}
                        aria-label="Open mobile navigation menu"
                    >
                        <Menu size={22} />
                    </button>

                    <Link to="/home" className="customer-header-brand" title="ShopKart Home">
                        <span className="brand-shop">Shop</span>
                        <span className="brand-kart">Kart</span>
                        <span className="brand-dot"></span>
                    </Link>

                    {/* Amazon-style Deliver-To location widget (desktop) */}
                    <Link
                        to={currentUser ? "/account" : "/login"}
                        className="customer-header-delivery-badge"
                        title="Delivery Location"
                    >
                        <MapPin size={15} className="delivery-pin-icon" />
                        <div className="delivery-text-wrap">
                            <span className="delivery-subtext">Deliver to</span>
                            <span className="delivery-location">
                                {currentUser?.city || "India"}
                            </span>
                        </div>
                    </Link>
                </div>

                {/* 2. PROMINENT SEARCH BAR WITH AUTOCOMPLETE */}
                <div className="customer-header-search-container" ref={searchContainerRef}>
                    <form className="customer-header-search-form" onSubmit={handleSearch}>
                        {/* Category Filter Selector */}
                        <div className="customer-header-search-category">
                            <select
                                value={searchCategory}
                                onChange={(e) => setSearchCategory(e.target.value)}
                                aria-label="Select search category"
                            >
                                {SEARCH_CATEGORIES.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>
                            <ChevronDown size={13} className="search-category-chevron" />
                        </div>

                        {/* Search Input */}
                        <input
                            type="text"
                            placeholder="Search products, brands and more..."
                            value={search}
                            onFocus={() => {
                                if (search.trim()) setShowSuggestions(true);
                            }}
                            onChange={(e) => setSearch(e.target.value)}
                            onKeyDown={handleKeyDown}
                            aria-autocomplete="list"
                            aria-expanded={showSuggestions}
                            aria-label="Search products, brands and more"
                        />

                        {/* Clear Input Button */}
                        {search && (
                            <button
                                type="button"
                                className="customer-header-search-clear"
                                onClick={clearSearch}
                                aria-label="Clear search input"
                            >
                                <X size={15} />
                            </button>
                        )}

                        {/* Search Action Button */}
                        <button
                            type="submit"
                            className="customer-header-search-btn"
                            aria-label="Search ShopKart"
                        >
                            <Search size={18} />
                        </button>
                    </form>

                    {/* Autocomplete Dropdown */}
                    {showSuggestions && (
                        <div className="customer-header-autocomplete-panel" role="listbox">
                            {isLoadingSuggestions ? (
                                <div className="autocomplete-loading-state">
                                    <span>Searching catalogue...</span>
                                </div>
                            ) : suggestions.length > 0 ? (
                                <>
                                    <div className="autocomplete-header-bar">
                                        <span>Matching Products</span>
                                        <span className="autocomplete-count-pill">
                                            {suggestions.length} results
                                        </span>
                                    </div>

                                    <div className="autocomplete-results-list">
                                        {suggestions.map((item, index) => {
                                            const imageUrl =
                                                item.image ||
                                                (Array.isArray(item.images) ? item.images[0] : "") ||
                                                "https://via.placeholder.com/60?text=ShopKart";

                                            const price = Number(item.price || item.discountPrice || 0);

                                            return (
                                                <div
                                                    key={item.id || item._id || index}
                                                    className={`autocomplete-suggestion-item ${
                                                        selectedIndex === index ? "active" : ""
                                                    }`}
                                                    role="option"
                                                    aria-selected={selectedIndex === index}
                                                    onMouseEnter={() => setSelectedIndex(index)}
                                                    onClick={() => handleSelectSuggestion(item)}
                                                >
                                                    <img
                                                        src={imageUrl}
                                                        alt={item.name}
                                                        className="autocomplete-item-img"
                                                        onError={(e) => {
                                                            e.target.src = "https://via.placeholder.com/60?text=ShopKart";
                                                        }}
                                                    />
                                                    <div className="autocomplete-item-info">
                                                        <div className="autocomplete-item-title">
                                                            {item.name || item.productName || item.title}
                                                        </div>
                                                        <div className="autocomplete-item-meta">
                                                            {item.category && (
                                                                <span className="autocomplete-tag-category">
                                                                    {item.category}
                                                                </span>
                                                            )}
                                                            {item.brand && (
                                                                <span className="autocomplete-tag-brand">
                                                                    {item.brand}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="autocomplete-item-price">
                                                        ₹{price.toLocaleString("en-IN")}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    <div
                                        className="autocomplete-footer-action"
                                        onClick={() => handleSearch()}
                                    >
                                        <span>View all results for &ldquo;{search}&rdquo;</span>
                                        <ArrowRight size={15} />
                                    </div>
                                </>
                            ) : (
                                <div className="autocomplete-empty-state">
                                    <p>No products found for &ldquo;{search}&rdquo;</p>
                                    <span>Try searching for Smartphones, Laptops, Audio, or Watches</span>
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* 3. USER ACTIONS & SHOPPING CONTROLS */}
                <div className="customer-header-actions">
                    {/* Theme Switcher Button */}
                    <button
                        type="button"
                        className="customer-header-action-btn theme-toggle-btn"
                        onClick={toggleTheme}
                        title={currentTheme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
                        aria-label={currentTheme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
                    >
                        {currentTheme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
                    </button>

                    {/* Account Flyout Button */}
                    <div
                        className="customer-header-account-wrapper"
                        ref={accountDropdownRef}
                        onMouseEnter={() => {
                            if (hoverCloseTimeoutRef.current) clearTimeout(hoverCloseTimeoutRef.current);
                            setAccountMenuOpen(true);
                        }}
                        onMouseLeave={() => {
                            hoverCloseTimeoutRef.current = setTimeout(() => {
                                setAccountMenuOpen(false);
                            }, 180);
                        }}
                    >
                        <button
                            ref={accountTriggerRef}
                            id="customer-account-trigger"
                            type="button"
                            className={`customer-header-account-btn ${active === "account" || accountMenuOpen ? "active" : ""}`}
                            onClick={(e) => {
                                e.preventDefault();
                                if (hoverCloseTimeoutRef.current) clearTimeout(hoverCloseTimeoutRef.current);
                                setAccountMenuOpen((prev) => !prev);
                            }}
                            aria-haspopup="menu"
                            aria-expanded={accountMenuOpen}
                            aria-controls="customer-account-dropdown-menu"
                            aria-label={currentUser ? `Account menu for ${currentUser.name || "Customer"}` : "Account and sign in menu"}
                        >
                            <User size={19} className="account-icon-desktop" />
                            <div className="account-btn-text">
                                <span className="account-greeting">
                                    {currentUser ? `Hello, ${userFirstName}` : "Hello, Sign In"}
                                </span>
                                <span className="account-title">
                                    Account &amp; Lists
                                    <ChevronDown size={12} className={`account-chevron ${accountMenuOpen ? "chevron-open" : ""}`} />
                                </span>
                            </div>
                        </button>

                        {/* Account Flyout Dropdown */}
                        {accountMenuOpen && (
                            <div
                                id="customer-account-dropdown-menu"
                                className="customer-header-account-dropdown"
                                role="menu"
                                aria-labelledby="customer-account-trigger"
                                onMouseEnter={() => {
                                    if (hoverCloseTimeoutRef.current) clearTimeout(hoverCloseTimeoutRef.current);
                                }}
                                onMouseLeave={() => {
                                    hoverCloseTimeoutRef.current = setTimeout(() => {
                                        setAccountMenuOpen(false);
                                    }, 180);
                                }}
                            >
                                {currentUser ? (
                                    <>
                                        <div className="account-dropdown-user-header">
                                            <div className="account-user-avatar">
                                                <span>{(currentUser.name || "Customer").charAt(0).toUpperCase()}</span>
                                            </div>
                                            <div className="account-user-meta">
                                                <strong className="account-user-name">{currentUser.name || "Customer"}</strong>
                                                <span className="account-user-email">{currentUser.email || ""}</span>
                                                <span className="account-user-badge">ShopKart Member</span>
                                            </div>
                                        </div>

                                        <div className="account-dropdown-links" role="group">
                                            <Link
                                                to="/account"
                                                onClick={() => setAccountMenuOpen(false)}
                                                className="account-dropdown-link"
                                                role="menuitem"
                                            >
                                                <User size={16} className="menu-icon" />
                                                <span>My Account</span>
                                            </Link>
                                            <Link
                                                to="/orders"
                                                onClick={() => setAccountMenuOpen(false)}
                                                className="account-dropdown-link"
                                                role="menuitem"
                                            >
                                                <Package size={16} className="menu-icon" />
                                                <span>My Orders</span>
                                            </Link>
                                            <Link
                                                to="/wishlist"
                                                onClick={() => setAccountMenuOpen(false)}
                                                className="account-dropdown-link"
                                                role="menuitem"
                                            >
                                                <Heart size={16} className="menu-icon" />
                                                <span>Wishlist</span>
                                            </Link>
                                            <Link
                                                to="/notifications"
                                                onClick={() => setAccountMenuOpen(false)}
                                                className="account-dropdown-link"
                                                role="menuitem"
                                            >
                                                <Bell size={16} className="menu-icon" />
                                                <span>Notifications</span>
                                            </Link>
                                            <Link
                                                to="/support"
                                                onClick={() => setAccountMenuOpen(false)}
                                                className="account-dropdown-link"
                                                role="menuitem"
                                            >
                                                <Headphones size={16} className="menu-icon" />
                                                <span>Help &amp; Support</span>
                                            </Link>
                                        </div>

                                        <div className="account-dropdown-footer">
                                            <button
                                                type="button"
                                                onClick={handleLogout}
                                                className="account-dropdown-logout-btn"
                                                role="menuitem"
                                            >
                                                <LogOut size={15} className="menu-icon" />
                                                <span>Sign Out</span>
                                            </button>
                                        </div>
                                    </>
                                ) : (
                                    <div className="account-dropdown-guest">
                                        <div className="account-guest-header">
                                            <strong>Your Account</strong>
                                            <p>Access orders, wishlist &amp; tailored recommendations</p>
                                        </div>
                                        <Link
                                            to="/login"
                                            className="account-dropdown-signin-btn"
                                            onClick={() => setAccountMenuOpen(false)}
                                            role="menuitem"
                                        >
                                            Sign In
                                        </Link>
                                        <p className="account-dropdown-new-user">
                                            New customer?{" "}
                                            <Link
                                                to="/register"
                                                onClick={() => setAccountMenuOpen(false)}
                                            >
                                                Start here.
                                            </Link>
                                        </p>
                                        <div className="account-guest-divider" />
                                        <div className="account-dropdown-links" role="group">
                                            <Link
                                                to="/support"
                                                onClick={() => setAccountMenuOpen(false)}
                                                className="account-dropdown-link"
                                                role="menuitem"
                                            >
                                                <Headphones size={16} className="menu-icon" />
                                                <span>Help &amp; Support</span>
                                            </Link>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Returns & Orders Shortcut */}
                    <Link
                        to="/orders"
                        className={`customer-header-action-btn orders-link ${active === "orders" ? "active" : ""}`}
                        title="Returns &amp; Orders"
                    >
                        <Package size={19} className="orders-icon-desktop" />
                        <div className="orders-btn-text">
                            <span className="orders-subtext">Returns</span>
                            <span className="orders-title">&amp; Orders</span>
                        </div>
                    </Link>

                    {/* Wishlist Link with Badge */}
                    <Link
                        to="/wishlist"
                        className={`customer-header-action-btn icon-badge-link ${active === "wishlist" ? "active" : ""}`}
                        title="Wishlist"
                        aria-label={`Wishlist, ${wishlistCount} items`}
                    >
                        <div className="icon-with-badge">
                            <Heart size={20} />
                            {wishlistCount > 0 && (
                                <span className="header-badge-pill count-wishlist">
                                    {wishlistCount > 99 ? "99+" : wishlistCount}
                                </span>
                            )}
                        </div>
                        <span className="action-btn-label">Wishlist</span>
                    </Link>

                    {/* Notifications Link with Badge */}
                    <Link
                        to="/notifications"
                        className={`customer-header-action-btn icon-badge-link ${active === "notifications" ? "active" : ""}`}
                        title="Notifications"
                        aria-label={`Notifications, ${unreadNotifications} unread`}
                    >
                        <div className="icon-with-badge">
                            <Bell size={20} />
                            {unreadNotifications > 0 && (
                                <span className="header-badge-pill count-alert">
                                    {unreadNotifications > 99 ? "99+" : unreadNotifications}
                                </span>
                            )}
                        </div>
                        <span className="action-btn-label">Alerts</span>
                    </Link>

                    {/* Shopping Cart Link with Badge */}
                    <Link
                        to="/cart"
                        className={`customer-header-action-btn cart-link ${active === "cart" ? "active" : ""}`}
                        title="Shopping Cart"
                        aria-label={`Cart, ${cartCount} items`}
                    >
                        <div className="cart-icon-wrapper">
                            <ShoppingCart size={22} />
                            <span className="cart-count-badge">
                                {cartCount > 99 ? "99+" : cartCount}
                            </span>
                        </div>
                        <span className="cart-label">Cart</span>
                    </Link>
                </div>
            </div>

            {/* =========================================================
                SECONDARY NAVIGATION ROW (Amazon-style Category Bar)
            ========================================================= */}
            <nav className="customer-header-subnav" aria-label="Secondary Navigation">
                <div className="subnav-container">
                    <button
                        type="button"
                        className="subnav-all-btn"
                        onClick={() => setMobileMenuOpen(true)}
                        title="All Departments & Navigation"
                        aria-label="All Departments and Navigation"
                    >
                        <Grid size={15} />
                        <span>All</span>
                    </button>

                    <div className="subnav-links-scroll">
                        <Link
                            to="/search"
                            className={`subnav-pill ${active === "home" && !location.search ? "active" : ""}`}
                        >
                            All Products
                        </Link>
                        <Link
                            to="/search?category=Smartphones"
                            className="subnav-pill"
                        >
                            Mobiles
                        </Link>
                        <Link
                            to="/search?category=Laptops"
                            className="subnav-pill"
                        >
                            Laptops
                        </Link>
                        <Link
                            to="/search?category=Audio"
                            className="subnav-pill"
                        >
                            Audio
                        </Link>
                        <Link
                            to={`/search?category=${encodeURIComponent("Smart Watches")}`}
                            className="subnav-pill"
                        >
                            Smart Watches
                        </Link>
                        <Link
                            to="/search?category=Fashion"
                            className="subnav-pill"
                        >
                            Fashion
                        </Link>
                        <Link
                            to="/search?deals=true"
                            className="subnav-pill subnav-deal"
                        >
                            <Tag size={13} className="subnav-deal-icon" />
                            <span>Today&apos;s Deals</span>
                        </Link>
                        <Link
                            to="/support"
                            className={`subnav-pill ${active === "support" ? "active" : ""}`}
                        >
                            <Headphones size={13} />
                            <span>Customer Service</span>
                        </Link>
                    </div>

                    <div className="subnav-tagline">
                        <span>Free delivery on orders over ₹499</span>
                    </div>
                </div>
            </nav>

            {/* =========================================================
                MOBILE NAVIGATION DRAWER (Slide-in responsive menu)
            ========================================================= */}
            {mobileMenuOpen && (
                <div
                    className="customer-header-drawer-overlay"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-hidden="true"
                >
                    <div
                        className="customer-header-drawer"
                        onClick={(e) => e.stopPropagation()}
                        role="dialog"
                        aria-modal="true"
                        aria-label="Navigation Menu"
                    >
                        {/* Drawer Header */}
                        <div className="drawer-header">
                            <div className="drawer-user-info">
                                <div className="drawer-avatar">
                                    <User size={22} />
                                </div>
                                <div className="drawer-greeting">
                                    <strong>
                                        {currentUser ? `Hello, ${userFirstName}` : "Hello, Sign In"}
                                    </strong>
                                    <span>
                                        {currentUser ? currentUser.email : "Welcome to ShopKart"}
                                    </span>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="drawer-close-btn"
                                onClick={() => setMobileMenuOpen(false)}
                                aria-label="Close menu"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Drawer Navigation Links */}
                        <div className="drawer-body">
                            {/* Account Shortcuts */}
                            <div className="drawer-section">
                                <div className="drawer-section-title">My Account &amp; Orders</div>
                                {currentUser ? (
                                    <>
                                        <Link
                                            to="/account"
                                            className="drawer-nav-item"
                                            onClick={() => setMobileMenuOpen(false)}
                                        >
                                            <User size={18} />
                                            <span>My Profile &amp; Addresses</span>
                                        </Link>
                                        <Link
                                            to="/orders"
                                            className="drawer-nav-item"
                                            onClick={() => setMobileMenuOpen(false)}
                                        >
                                            <Package size={18} />
                                            <span>My Orders &amp; Tracking</span>
                                        </Link>
                                    </>
                                ) : (
                                    <Link
                                        to="/login"
                                        className="drawer-signin-banner"
                                        onClick={() => setMobileMenuOpen(false)}
                                    >
                                        Sign In / Register
                                    </Link>
                                )}
                                <Link
                                    to="/wishlist"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <Heart size={18} />
                                    <span>Wishlist</span>
                                    {wishlistCount > 0 && (
                                        <span className="drawer-item-badge">{wishlistCount}</span>
                                    )}
                                </Link>
                                <Link
                                    to="/notifications"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <Bell size={18} />
                                    <span>Notifications</span>
                                    {unreadNotifications > 0 && (
                                        <span className="drawer-item-badge alert">{unreadNotifications}</span>
                                    )}
                                </Link>
                                <Link
                                    to="/cart"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <ShoppingCart size={18} />
                                    <span>Cart</span>
                                    {cartCount > 0 && (
                                        <span className="drawer-item-badge">{cartCount}</span>
                                    )}
                                </Link>
                            </div>

                            {/* Shop By Department */}
                            <div className="drawer-section">
                                <div className="drawer-section-title">Shop by Category</div>
                                <Link
                                    to="/search"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <Grid size={18} />
                                    <span>All Products</span>
                                </Link>
                                <Link
                                    to="/search?category=Smartphones"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <span>Smartphones &amp; Mobiles</span>
                                </Link>
                                <Link
                                    to="/search?category=Laptops"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <span>Laptops &amp; Computers</span>
                                </Link>
                                <Link
                                    to="/search?category=Audio"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <span>Audio &amp; Headphones</span>
                                </Link>
                                <Link
                                    to={`/search?category=${encodeURIComponent("Smart Watches")}`}
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <span>Smart Watches</span>
                                </Link>
                                <Link
                                    to="/search?category=Fashion"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <span>Fashion &amp; Apparel</span>
                                </Link>
                                <Link
                                    to="/search?deals=true"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <Tag size={18} />
                                    <span>Today&apos;s Deals</span>
                                </Link>
                            </div>

                            {/* Help & Settings */}
                            <div className="drawer-section">
                                <div className="drawer-section-title">Help &amp; Settings</div>
                                <Link
                                    to="/support"
                                    className="drawer-nav-item"
                                    onClick={() => setMobileMenuOpen(false)}
                                >
                                    <Headphones size={18} />
                                    <span>Customer Support</span>
                                </Link>
                                <button
                                    type="button"
                                    className="drawer-nav-item drawer-theme-btn"
                                    onClick={() => {
                                        toggleTheme();
                                    }}
                                >
                                    {currentTheme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
                                    <span>
                                        Theme: {currentTheme === "dark" ? "Dark Mode" : "Light Mode"}
                                    </span>
                                </button>
                                {currentUser && (
                                    <button
                                        type="button"
                                        className="drawer-nav-item drawer-logout-btn"
                                        onClick={handleLogout}
                                    >
                                        <LogOut size={18} />
                                        <span>Sign Out</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </header>
    );
}

export default CustomerHeader;
