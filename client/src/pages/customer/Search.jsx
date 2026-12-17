import {
    useEffect,
    useMemo,
    useState,
    useRef,
} from "react";

import {
    Link,
    useLocation,
    useNavigate,
} from "react-router-dom";

import {
    ChevronRight,
    ChevronLeft,
    SlidersHorizontal,
    X,
    RotateCcw,
    Check,
    Search as SearchIcon,
    ShieldCheck,
    Lock,
    Headphones,
    ArrowRight,
    ChevronUp,
    Filter,
} from "lucide-react";

import {
    getProducts,
    getCachedProducts,
} from "../../api/products";

import {
    getCustomerCart,
    saveCustomerCart,
    getCustomerWishlist,
    saveCustomerWishlist,
    getItemKey,
} from "../../utils/userStorage";

import { showToast } from "../../components/common/Toast";
import CustomerHeader from "./CustomerHeader";
import ProductCard from "../../components/customer/ProductCard";

import "./ProductListing.css";
import "./HomeFooter.css";

const ITEMS_PER_PAGE = 24;

const PRICE_PRESETS = [
    { label: "Under ₹1,000", min: "", max: "1000" },
    { label: "₹1,000 - ₹5,000", min: "1000", max: "5000" },
    { label: "₹5,000 - ₹20,000", min: "5000", max: "20000" },
    { label: "Over ₹20,000", min: "20000", max: "" },
];

function Search() {
    const location = useLocation();
    const navigate = useNavigate();
    const gridTopRef = useRef(null);

    // =========================================================
    // URL PARAMETERS
    // =========================================================
    const searchParams = new URLSearchParams(location.search);

    const queryFromUrl = searchParams.get("q") || "";
    const selectedCategory = searchParams.get("category") || "All";
    const selectedBrand = searchParams.get("brand") || "All";
    const minPrice = searchParams.get("minPrice") || "";
    const maxPrice = searchParams.get("maxPrice") || "";
    const minRating = searchParams.get("rating") || "0";
    const availability = searchParams.get("availability") || "All";
    const sortBy = searchParams.get("sort") || "default";
    const pageParam = Number(searchParams.get("page")) || 1;

    // =========================================================
    // STATE
    // =========================================================
    const [products, setProducts] = useState(() => getCachedProducts() || []);
    const [loading, setLoading] = useState(() => !getCachedProducts());
    const [loadError, setLoadError] = useState(null);

    // Mobile filter drawer state
    const [showMobileFilters, setShowMobileFilters] = useState(false);

    // Price input states
    const [priceMinInput, setPriceMinInput] = useState(minPrice);
    const [priceMaxInput, setPriceMaxInput] = useState(maxPrice);

    // Sync price inputs when URL changes
    useEffect(() => {
        setPriceMinInput(minPrice);
        setPriceMaxInput(maxPrice);
    }, [minPrice, maxPrice]);

    // Keep last search query parameters in sessionStorage
    useEffect(() => {
        if (location.search && location.search !== "?") {
            sessionStorage.setItem("shopkart_last_search", location.search);
        }
    }, [location.search]);

    // Restore scroll position when returning from product details
    useEffect(() => {
        const savedScrollY =
            location.state?.searchScrollY ??
            Number(sessionStorage.getItem("shopkart_search_scroll_y") || 0);

        if (savedScrollY > 0) {
            requestAnimationFrame(() => {
                window.scrollTo({ top: savedScrollY, behavior: "instant" });
            });
        }
    }, [location.state]);

    // Prevent body scroll when mobile filter drawer is open
    useEffect(() => {
        if (showMobileFilters) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [showMobileFilters]);

    // Wishlist sync state
    const [wishlistItems, setWishlistItems] = useState(() => {
        try {
            return getCustomerWishlist();
        } catch (error) {
            console.error("Unable to read wishlist:", error);
            return [];
        }
    });

    useEffect(() => {
        const syncWishlist = () => {
            try {
                const saved = getCustomerWishlist();
                setWishlistItems(Array.isArray(saved) ? saved : []);
            } catch (error) {
                console.error("Unable to sync wishlist:", error);
                setWishlistItems([]);
            }
        };

        window.addEventListener("shopkartWishlistChanged", syncWishlist);
        window.addEventListener("shopkartAuthChanged", syncWishlist);
        window.addEventListener("storage", syncWishlist);
        return () => {
            window.removeEventListener("shopkartWishlistChanged", syncWishlist);
            window.removeEventListener("shopkartAuthChanged", syncWishlist);
            window.removeEventListener("storage", syncWishlist);
        };
    }, []);

    // =========================================================
    // LOAD PRODUCTS FROM MONGODB API
    // =========================================================
    const fetchCatalog = async () => {
        try {
            if (!getCachedProducts()) {
                setLoading(true);
            }
            setLoadError(null);
            const items = await getProducts();
            setProducts(Array.isArray(items) ? items : []);
        } catch (error) {
            console.error("Unable to load products from MongoDB:", error);
            setLoadError("Failed to connect to the product catalogue. Please check your connection.");
            setProducts([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCatalog();
    }, []);

    // =========================================================
    // DYNAMIC CATEGORY AND BRAND LISTS
    // =========================================================
    const { allCategories, categoryCounts, allBrands, brandCounts } = useMemo(() => {
        const catMap = {};
        const brMap = {};

        for (const p of products) {
            const c = p.category ? String(p.category).trim() : null;
            if (c) {
                catMap[c] = (catMap[c] || 0) + 1;
            }
            const b = p.brand ? String(p.brand).trim() : null;
            if (b) {
                brMap[b] = (brMap[b] || 0) + 1;
            }
        }

        const sortedCats = Object.keys(catMap).sort();
        const sortedBrands = Object.keys(brMap).sort();

        return {
            allCategories: ["All", ...sortedCats],
            categoryCounts: catMap,
            allBrands: ["All", ...sortedBrands],
            brandCounts: brMap,
        };
    }, [products]);

    // =========================================================
    // FILTER PRODUCTS
    // =========================================================
    const filteredProducts = useMemo(() => {
        const searchText = queryFromUrl.toLowerCase().trim();
        const minimumPrice = minPrice === "" ? 0 : Number(minPrice);
        const maximumPrice = maxPrice === "" ? Infinity : Number(maxPrice);
        const minimumRating = Number(minRating) || 0;

        const result = products.filter((product) => {
            const productName = String(product.name || product.productName || product.title || "");
            const productCategory = String(product.category || "");
            const productBrand = String(product.brand || "");
            const productDescription = String(product.description || "");
            const productSku = String(product.sku || "");
            const productPrice = Number(product.price) || 0;
            const productRating = Number(product.rating) || 0;
            const productStock = Number(product.stock) || 0;

            // Search with synonyms and tokenization
            const offerTagsText = Array.isArray(product.offerTags) ? product.offerTags.join(" ") : "";
            const specsText =
                product.specifications && typeof product.specifications === "object"
                    ? Object.values(product.specifications)
                          .map((val) => (typeof val === "object" ? JSON.stringify(val) : String(val)))
                          .join(" ")
                    : "";

            const categorySynonyms = productCategory.toLowerCase().includes("smartphone")
                ? "mobile phone smartphone cellphone 5g mobile"
                : productCategory.toLowerCase().includes("headphone")
                ? "headset earphones earbuds airpods headphones audio sound"
                : "";

            const searchTarget = [
                productName,
                productCategory,
                productBrand,
                productDescription,
                productSku,
                offerTagsText,
                specsText,
                categorySynonyms,
            ]
                .join(" ")
                .toLowerCase();

            const queryTokens = searchText.split(/\s+/).filter(Boolean);
            const matchesSearch =
                queryTokens.length === 0 ||
                queryTokens.every((token) => {
                    if (searchTarget.includes(token)) return true;
                    if (token === "mobile" || token === "mobiles") {
                        return searchTarget.includes("mobile") || searchTarget.includes("smartphone");
                    }
                    if (token === "laptop" || token === "laptops") {
                        return searchTarget.includes("laptop") || searchTarget.includes("computer");
                    }
                    if (token === "earbuds" || token === "airpods" || token === "headphones" || token === "headset") {
                        return searchTarget.includes("headphone") || searchTarget.includes("audio") || searchTarget.includes("earphone");
                    }
                    return false;
                });

            // Category matching (supports umbrella categories like Electronics, Home, Audio)
            const normSelectedCategory = selectedCategory.trim().toLowerCase();
            const normProductCategory = productCategory.trim().toLowerCase();

            const ELECTRONICS_CATEGORIES = [
                "electronics",
                "smartphones",
                "laptops",
                "headphones",
                "cameras",
                "televisions",
                "speakers",
                "smart watches",
                "tablets",
                "audio",
                "gaming",
            ];

            const matchesCategory =
                selectedCategory === "All" ||
                (normSelectedCategory === "electronics"
                    ? ELECTRONICS_CATEGORIES.includes(normProductCategory)
                    : normSelectedCategory === "home"
                    ? normProductCategory === "home" || normProductCategory === "home appliances" || normProductCategory === "kitchen"
                    : normSelectedCategory === "audio"
                    ? normProductCategory === "audio" || normProductCategory === "headphones" || normProductCategory === "speakers"
                    : normProductCategory === normSelectedCategory);

            // Brand matching
            const matchesBrand =
                selectedBrand === "All" ||
                productBrand.trim().toLowerCase() === selectedBrand.trim().toLowerCase();

            // Price matching
            const matchesPrice = productPrice >= minimumPrice && productPrice <= maximumPrice;

            // Rating matching
            const matchesRating = productRating >= minimumRating;

            // Stock / Availability matching
            const matchesAvailability =
                availability === "All" ||
                (availability === "In Stock" && productStock > 0) ||
                (availability === "Out of Stock" && productStock <= 0);

            return (
                matchesSearch &&
                matchesCategory &&
                matchesBrand &&
                matchesPrice &&
                matchesRating &&
                matchesAvailability
            );
        });

        // =====================================================
        // SORTING
        // =====================================================
        if (sortBy === "price-low") {
            result.sort((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
        } else if (sortBy === "price-high") {
            result.sort((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
        } else if (sortBy === "rating") {
            result.sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
        } else if (sortBy === "name") {
            result.sort((a, b) => String(a.name || "").localeCompare(String(b.name || "")));
        } else if (sortBy === "default" && searchText) {
            // Default with search: Relevance
            const queryTokens = searchText.split(/\s+/).filter(Boolean);
            result.sort((a, b) => {
                const nameA = String(a.name || a.productName || a.title || "").toLowerCase();
                const nameB = String(b.name || b.productName || b.title || "").toLowerCase();

                const aHasExact = nameA.includes(searchText);
                const bHasExact = nameB.includes(searchText);
                if (aHasExact && !bHasExact) return -1;
                if (!aHasExact && bHasExact) return 1;

                const aStarts = queryTokens.some((t) => nameA.startsWith(t));
                const bStarts = queryTokens.some((t) => nameB.startsWith(t));
                if (aStarts && !bStarts) return -1;
                if (!aStarts && bStarts) return 1;

                return (Number(b.rating) || 0) - (Number(a.rating) || 0);
            });
        }

        return result;
    }, [
        products,
        queryFromUrl,
        selectedCategory,
        selectedBrand,
        minPrice,
        maxPrice,
        minRating,
        availability,
        sortBy,
    ]);

    // =========================================================
    // PAGINATION
    // =========================================================
    const totalPages = Math.ceil(filteredProducts.length / ITEMS_PER_PAGE);
    const currentPage = Math.min(Math.max(1, pageParam), totalPages || 1);

    const paginatedProducts = useMemo(() => {
        const start = (currentPage - 1) * ITEMS_PER_PAGE;
        return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
    }, [filteredProducts, currentPage]);

    // =========================================================
    // ACTIVE FILTER COUNT & PILLS
    // =========================================================
    const activeFilters = useMemo(() => {
        const list = [];
        if (queryFromUrl) {
            list.push({ key: "q", label: `Search: "${queryFromUrl}"` });
        }
        if (selectedCategory !== "All") {
            list.push({ key: "category", label: `Category: ${selectedCategory}` });
        }
        if (selectedBrand !== "All") {
            list.push({ key: "brand", label: `Brand: ${selectedBrand}` });
        }
        if (minPrice || maxPrice) {
            const minStr = minPrice ? `₹${Number(minPrice).toLocaleString("en-IN")}` : "₹0";
            const maxStr = maxPrice ? `₹${Number(maxPrice).toLocaleString("en-IN")}` : "Above";
            list.push({ key: "price", label: `Price: ${minStr} - ${maxStr}` });
        }
        if (minRating && minRating !== "0") {
            list.push({ key: "rating", label: `${minRating}★ & Above` });
        }
        if (availability && availability !== "All") {
            list.push({ key: "availability", label: `Stock: ${availability}` });
        }
        return list;
    }, [queryFromUrl, selectedCategory, selectedBrand, minPrice, maxPrice, minRating, availability]);

    const activeFilterCount = activeFilters.length;

    // =========================================================
    // URL UPDATER HELPER
    // =========================================================
    const updateFilters = (updates) => {
        const params = new URLSearchParams(location.search);

        Object.entries(updates).forEach(([key, val]) => {
            if (
                val === undefined ||
                val === null ||
                val === "" ||
                val === "All" ||
                (key === "sort" && val === "default") ||
                (key === "rating" && val === "0")
            ) {
                params.delete(key);
            } else {
                params.set(key, val);
            }
        });

        // Reset to page 1 on filter changes unless page itself is updated
        if (!("page" in updates)) {
            params.delete("page");
        }

        const qs = params.toString();
        navigate(qs ? `/search?${qs}` : "/search");
    };

    const removeFilter = (key) => {
        if (key === "price") {
            updateFilters({ minPrice: "", maxPrice: "" });
        } else if (key === "category") {
            updateFilters({ category: "All" });
        } else if (key === "brand") {
            updateFilters({ brand: "All" });
        } else if (key === "rating") {
            updateFilters({ rating: "0" });
        } else if (key === "availability") {
            updateFilters({ availability: "All" });
        } else if (key === "q") {
            updateFilters({ q: "" });
        }
    };

    const clearAllFilters = () => {
        const params = new URLSearchParams();
        if (queryFromUrl) params.set("q", queryFromUrl);
        const qs = params.toString();
        navigate(qs ? `/search?${qs}` : "/search");
    };

    const handlePageChange = (newPage) => {
        updateFilters({ page: String(newPage) });
        if (gridTopRef.current) {
            gridTopRef.current.scrollIntoView({ behavior: "smooth" });
        } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    };

    const handlePricePreset = (preset) => {
        updateFilters({ minPrice: preset.min, maxPrice: preset.max });
    };

    const handlePriceSubmit = (e) => {
        e.preventDefault();
        updateFilters({ minPrice: priceMinInput, maxPrice: priceMaxInput });
    };

    // =========================================================
    // PRODUCT ACTIONS (CART & WISHLIST)
    // =========================================================
    const getProductId = (product) => {
        return product.id || product.productId || product._id;
    };

    const addToCart = (product) => {
        const productId = getProductId(product);

        // Products with options must be opened first.
        if (product.options && Object.keys(product.options).length > 0) {
            sessionStorage.setItem("shopkart_search_scroll_y", String(window.scrollY));
            navigate(`/product/${productId}`, {
                state: {
                    fromSearch: location.search || "?",
                    searchScrollY: window.scrollY,
                },
            });
            return;
        }

        if (product.stock === 0 || product.availability === "Out of stock" || product.inStock === false) {
            showToast("This product is currently unavailable", "error");
            return;
        }

        const oldCart = getCustomerCart();
        const existingProduct = oldCart.find(
            (item) => String(item.id || item.productId || item._id) === String(productId)
        );

        if (existingProduct && product.stock && (Number(existingProduct.quantity) || 1) >= product.stock) {
            showToast("Requested quantity exceeds available stock", "error");
            return;
        }

        let updatedCart;
        if (existingProduct) {
            updatedCart = oldCart.map((item) =>
                String(item.id || item.productId || item._id) === String(productId)
                    ? {
                          ...item,
                          quantity: (Number(item.quantity) || 1) + 1,
                      }
                    : item
            );
        } else {
            updatedCart = [
                ...oldCart,
                {
                    ...product,
                    id: productId,
                    quantity: 1,
                },
            ];
        }

        try {
            saveCustomerCart(updatedCart);
            window.dispatchEvent(new Event("shopkartCartChanged"));
            showToast("Added to cart successfully", "success");
        } catch {
            showToast("Unable to add this product to your cart. Please try again.", "error");
        }
    };

    const handleBuyNow = (product) => {
        const productId = getProductId(product);

        if (product.options && Object.keys(product.options).length > 0) {
            navigate(`/product/${productId}`);
            return;
        }

        const rawStock = typeof product.stock === "object" ? product.stock?.quantity : product.stock;
        const stock = Number(rawStock !== undefined && rawStock !== null ? rawStock : 0);

        if (stock <= 0 || product.availability === "Out of stock" || product.inStock === false) {
            showToast("This product is currently unavailable", "error");
            return;
        }

        const buyNowItem = {
            ...product,
            id: productId,
            productId: productId,
            quantity: 1,
            price: Number(product.price ?? product.discountPrice ?? 0),
            oldPrice: Number(product.oldPrice ?? product.originalPrice ?? 0),
            stock: stock,
            image: product.image || product.imageUrl || (Array.isArray(product.images) ? product.images[0] : ""),
        };

        try {
            sessionStorage.setItem("shopkart_buynow_checkout", JSON.stringify(buyNowItem));
        } catch {}

        const token = localStorage.getItem("shopkartToken");
        const isLoggedIn = localStorage.getItem("shopkartLoggedIn") === "true";

        if (!token || !isLoggedIn) {
            navigate("/login", {
                state: {
                    from: "/checkout",
                    buyNowItem,
                    checkoutMode: "buy_now",
                },
            });
        } else {
            navigate("/checkout", {
                state: {
                    buyNowItem,
                    checkoutMode: "buy_now",
                },
            });
        }
    };

    const toggleWishlist = (product) => {
        const productId = getProductId(product);
        const oldWishlist = getCustomerWishlist();
        const alreadyExists = oldWishlist.some(
            (item) => String(item.id || item.productId || item._id) === String(productId)
        );

        let updatedWishlist;
        if (alreadyExists) {
            updatedWishlist = oldWishlist.filter(
                (item) => String(item.id || item.productId || item._id) !== String(productId)
            );
            showToast("Removed from wishlist", "info");
        } else {
            updatedWishlist = [
                ...oldWishlist,
                {
                    ...product,
                    id: productId,
                    wishlistPriceAtSave: Number(product.price) || 0,
                    wishlistPriceChanged: false,
                    wishlistPriceDropped: false,
                    wishlistPriceIncrease: false,
                    wishlistProductUnavailable: false,
                },
            ];
            showToast("Added to wishlist successfully!", "success");
        }

        saveCustomerWishlist(updatedWishlist);
        setWishlistItems(updatedWishlist);
        window.dispatchEvent(new Event("shopkartWishlistChanged"));
    };

    const isWishlisted = (product) => {
        const productId = getProductId(product);
        return wishlistItems.some(
            (item) => String(item.id || item.productId || item._id) === String(productId)
        );
    };

    // =========================================================
    // RENDER FILTER CONTROLS REUSABLE COMPONENT
    // =========================================================
    const renderFilterControls = (isMobile = false) => (
        <div className="listing-filters-inner">
            {/* 1. Category Filter */}
            <div className="listing-filter-group">
                <h4 className="listing-filter-heading">Category</h4>
                <ul className="listing-filter-options">
                    {allCategories.map((cat) => {
                        const count = cat === "All" ? products.length : categoryCounts[cat] || 0;
                        const isSelected = selectedCategory === cat;
                        return (
                            <li
                                key={cat}
                                className={`listing-filter-item ${isSelected ? "active" : ""}`}
                                onClick={() => {
                                    updateFilters({ category: cat });
                                    if (isMobile) setShowMobileFilters(false);
                                }}
                            >
                                <div className="listing-filter-item-left">
                                    {isSelected && <Check size={14} className="check-icon" />}
                                    <span>{cat}</span>
                                </div>
                                <span className="listing-filter-count">{count}</span>
                            </li>
                        );
                    })}
                </ul>
            </div>

            {/* 2. Brand Filter */}
            <div className="listing-filter-group">
                <h4 className="listing-filter-heading">Brand</h4>
                <ul className="listing-filter-options">
                    {allBrands.map((brand) => {
                        const count = brand === "All" ? products.length : brandCounts[brand] || 0;
                        const isSelected = selectedBrand === brand;
                        return (
                            <li
                                key={brand}
                                className={`listing-filter-item ${isSelected ? "active" : ""}`}
                                onClick={() => {
                                    updateFilters({ brand });
                                    if (isMobile) setShowMobileFilters(false);
                                }}
                            >
                                <div className="listing-filter-item-left">
                                    {isSelected && <Check size={14} className="check-icon" />}
                                    <span>{brand}</span>
                                </div>
                                <span className="listing-filter-count">{count}</span>
                            </li>
                        );
                    })}
                </ul>
            </div>

            {/* 3. Price Filter */}
            <div className="listing-filter-group">
                <h4 className="listing-filter-heading">Price Range</h4>
                <div className="listing-price-presets" style={{ display: "flex", flexDirection: "column", gap: "6px", marginBottom: "12px" }}>
                    {PRICE_PRESETS.map((preset) => {
                        const isPresetActive = minPrice === preset.min && maxPrice === preset.max;
                        return (
                            <button
                                key={preset.label}
                                type="button"
                                className={`listing-filter-item ${isPresetActive ? "active" : ""}`}
                                style={{ width: "100%", border: "none", background: isPresetActive ? "#eff6ff" : "transparent" }}
                                onClick={() => {
                                    handlePricePreset(preset);
                                    if (isMobile) setShowMobileFilters(false);
                                }}
                            >
                                <span>{preset.label}</span>
                                {isPresetActive && <Check size={14} />}
                            </button>
                        );
                    })}
                </div>

                <form onSubmit={handlePriceSubmit} className="listing-price-form">
                    <div className="listing-price-inputs">
                        <div className="listing-price-input-wrap">
                            <span className="listing-price-prefix">₹</span>
                            <input
                                type="number"
                                placeholder="Min"
                                value={priceMinInput}
                                onChange={(e) => setPriceMinInput(e.target.value)}
                                className="listing-price-input"
                                min="0"
                            />
                        </div>
                        <span className="listing-price-divider">to</span>
                        <div className="listing-price-input-wrap">
                            <span className="listing-price-prefix">₹</span>
                            <input
                                type="number"
                                placeholder="Max"
                                value={priceMaxInput}
                                onChange={(e) => setPriceMaxInput(e.target.value)}
                                className="listing-price-input"
                                min="0"
                            />
                        </div>
                    </div>
                    <button type="submit" className="listing-price-apply-btn">
                        Apply Price
                    </button>
                </form>
            </div>

            {/* 4. Customer Rating Filter */}
            <div className="listing-filter-group">
                <h4 className="listing-filter-heading">Customer Rating</h4>
                <ul className="listing-filter-options">
                    {[
                        { val: "0", label: "All Ratings" },
                        { val: "4", label: "4★ & Above" },
                        { val: "3", label: "3★ & Above" },
                        { val: "2", label: "2★ & Above" },
                    ].map((rt) => {
                        const isSelected = (minRating || "0") === rt.val;
                        return (
                            <li
                                key={rt.val}
                                className={`listing-filter-item ${isSelected ? "active" : ""}`}
                                onClick={() => {
                                    updateFilters({ rating: rt.val });
                                    if (isMobile) setShowMobileFilters(false);
                                }}
                            >
                                <div className="listing-filter-item-left">
                                    {isSelected && <Check size={14} className="check-icon" />}
                                    <span>{rt.label}</span>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </div>

            {/* 5. Availability Filter */}
            <div className="listing-filter-group">
                <h4 className="listing-filter-heading">Availability</h4>
                <ul className="listing-filter-options">
                    {[
                        { val: "All", label: "All Items" },
                        { val: "In Stock", label: "In Stock Only" },
                        { val: "Out of Stock", label: "Out of Stock" },
                    ].map((av) => {
                        const isSelected = availability === av.val;
                        return (
                            <li
                                key={av.val}
                                className={`listing-filter-item ${isSelected ? "active" : ""}`}
                                onClick={() => {
                                    updateFilters({ availability: av.val });
                                    if (isMobile) setShowMobileFilters(false);
                                }}
                            >
                                <div className="listing-filter-item-left">
                                    {isSelected && <Check size={14} className="check-icon" />}
                                    <span>{av.label}</span>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );

    return (
        <div className="listing-page-wrapper">
            {/* Approved Header */}
            <CustomerHeader active="" />

            <main className="listing-container" ref={gridTopRef}>
                {/* 1. Breadcrumbs */}
                <nav aria-label="Breadcrumb" className="listing-breadcrumbs">
                    <Link to="/home" className="listing-breadcrumb-link">
                        Home
                    </Link>
                    <span className="listing-breadcrumb-separator">
                        <ChevronRight size={13} />
                    </span>
                    <Link to="/search" className="listing-breadcrumb-link">
                        Products
                    </Link>
                    {selectedCategory !== "All" && (
                        <>
                            <span className="listing-breadcrumb-separator">
                                <ChevronRight size={13} />
                            </span>
                            <span className="listing-breadcrumb-current" aria-current="page">
                                {selectedCategory}
                            </span>
                        </>
                    )}
                    {queryFromUrl && (
                        <>
                            <span className="listing-breadcrumb-separator">
                                <ChevronRight size={13} />
                            </span>
                            <span className="listing-breadcrumb-current" aria-current="page">
                                &quot;{queryFromUrl}&quot;
                            </span>
                        </>
                    )}
                </nav>

                {/* 2. Header Toolbar */}
                <div className="listing-header-toolbar">
                    <div className="listing-title-wrap">
                        <h1 className="listing-page-title">
                            {selectedCategory !== "All"
                                ? selectedCategory
                                : queryFromUrl
                                ? `Results for "${queryFromUrl}"`
                                : "All Products"}
                        </h1>
                        <p className="listing-page-subtitle">
                            {!loading && (
                                <>
                                    Showing{" "}
                                    <strong>
                                        {filteredProducts.length === 0
                                            ? 0
                                            : (currentPage - 1) * ITEMS_PER_PAGE + 1}
                                        –
                                        {Math.min(
                                            currentPage * ITEMS_PER_PAGE,
                                            filteredProducts.length
                                        )}
                                    </strong>{" "}
                                    of <strong>{filteredProducts.length}</strong> products
                                </>
                            )}
                        </p>
                    </div>

                    <div className="listing-toolbar-actions">
                        {/* Mobile Filter Trigger Button */}
                        <button
                            type="button"
                            className="listing-mobile-filter-btn"
                            onClick={() => setShowMobileFilters(true)}
                            aria-label="Open filter options"
                        >
                            <SlidersHorizontal size={15} />
                            <span>Filters</span>
                            {activeFilterCount > 0 && (
                                <span className="listing-filter-badge-count">
                                    {activeFilterCount}
                                </span>
                            )}
                        </button>

                        {/* Sort Dropdown */}
                        <div className="listing-sort-control">
                            <span className="listing-sort-label">Sort by:</span>
                            <select
                                value={sortBy}
                                onChange={(e) => updateFilters({ sort: e.target.value })}
                                className="listing-sort-select"
                                aria-label="Sort products by"
                            >
                                <option value="default">Featured / Recommended</option>
                                <option value="price-low">Price: Low to High</option>
                                <option value="price-high">Price: High to Low</option>
                                <option value="rating">Customer Rating</option>
                                <option value="name">Product Name (A to Z)</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* 3. Active Filter Chips Bar */}
                {activeFilterCount > 0 && (
                    <div className="listing-active-chips-bar" aria-label="Active filters">
                        <span className="listing-active-chips-label">Filters:</span>
                        {activeFilters.map((flt) => (
                            <span key={flt.key} className="listing-chip">
                                <span>{flt.label}</span>
                                <button
                                    type="button"
                                    className="listing-chip-remove"
                                    onClick={() => removeFilter(flt.key)}
                                    aria-label={`Remove filter ${flt.label}`}
                                >
                                    <X size={13} />
                                </button>
                            </span>
                        ))}
                        <button
                            type="button"
                            className="listing-clear-all-btn"
                            onClick={clearAllFilters}
                        >
                            <RotateCcw size={12} />
                            <span>Clear All</span>
                        </button>
                    </div>
                )}

                {/* 4. Main Listing Layout (Sidebar + Products) */}
                <div className="listing-layout">
                    {/* Desktop Sidebar */}
                    <aside className="listing-sidebar" aria-label="Product Filters">
                        <div className="listing-sidebar-header">
                            <h3 className="listing-sidebar-title">
                                <Filter size={16} />
                                <span>Filter Products</span>
                            </h3>
                            {activeFilterCount > 0 && (
                                <button
                                    type="button"
                                    className="listing-clear-all-btn"
                                    onClick={clearAllFilters}
                                >
                                    Clear All
                                </button>
                            )}
                        </div>
                        {renderFilterControls(false)}
                    </aside>

                    {/* Products Grid Content */}
                    <div className="listing-content">
                        {loading ? (
                            <div className="listing-skeleton-grid">
                                {Array.from({ length: 8 }).map((_, idx) => (
                                    <div key={idx} className="listing-skeleton-card">
                                        <div className="listing-skeleton-image" />
                                        <div className="listing-skeleton-text short" />
                                        <div className="listing-skeleton-text" />
                                        <div className="listing-skeleton-text short" />
                                    </div>
                                ))}
                            </div>
                        ) : loadError ? (
                            <div className="listing-state-card">
                                <div className="listing-state-icon">
                                    <X size={26} />
                                </div>
                                <h3 className="listing-state-title">Unable to Load Products</h3>
                                <p className="listing-state-desc">{loadError}</p>
                                <button
                                    type="button"
                                    onClick={fetchCatalog}
                                    className="listing-state-action-btn"
                                >
                                    <RotateCcw size={14} /> Retry Loading
                                </button>
                            </div>
                        ) : filteredProducts.length === 0 ? (
                            <div className="listing-state-card">
                                <div className="listing-state-icon">
                                    <SearchIcon size={26} />
                                </div>
                                <h3 className="listing-state-title">No Matching Products Found</h3>
                                <p className="listing-state-desc">
                                    {queryFromUrl
                                        ? `We couldn't find any products matching "${queryFromUrl}". Try checking your spelling or adjusting active filters.`
                                        : "No products matched the selected filters. Try broadening your criteria or resetting filters."}
                                </p>
                                {activeFilterCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={clearAllFilters}
                                        className="listing-state-action-btn"
                                    >
                                        <RotateCcw size={14} /> Clear All Filters
                                    </button>
                                )}
                            </div>
                        ) : (
                            <>
                                <div className="listing-products-grid products-grid">
                                    {paginatedProducts.map((product) => {
                                        const productId = getProductId(product);
                                        const wishlisted = isWishlisted(product);

                                        return (
                                            <ProductCard
                                                key={productId}
                                                product={product}
                                                isWishlisted={wishlisted}
                                                onToggleWishlist={toggleWishlist}
                                                onAddToCart={addToCart}
                                                onBuyNow={handleBuyNow}
                                                linkState={{
                                                    fromSearch: location.search || "?",
                                                    searchScrollY: window.scrollY,
                                                }}
                                                onProductClick={() => {
                                                    sessionStorage.setItem(
                                                        "shopkart_search_scroll_y",
                                                        String(window.scrollY)
                                                    );
                                                }}
                                            />
                                        );
                                    })}
                                </div>

                                {/* 5. Pagination Controls */}
                                {totalPages > 1 && (
                                    <nav aria-label="Pagination Navigation" className="listing-pagination">
                                        <button
                                            type="button"
                                            className="listing-page-btn listing-page-nav-btn"
                                            disabled={currentPage === 1}
                                            onClick={() => handlePageChange(currentPage - 1)}
                                            aria-label="Go to previous page"
                                        >
                                            <ChevronLeft size={15} />
                                            <span>Previous</span>
                                        </button>

                                        {Array.from({ length: totalPages }, (_, i) => i + 1)
                                            .filter((p) => {
                                                // Display first, last, current, and surrounding pages
                                                return (
                                                    p === 1 ||
                                                    p === totalPages ||
                                                    Math.abs(p - currentPage) <= 1
                                                );
                                            })
                                            .map((p, idx, arr) => {
                                                const prev = arr[idx - 1];
                                                const showEllipsis = prev && p - prev > 1;

                                                return (
                                                    <span key={p} style={{ display: "inline-flex", alignItems: "center" }}>
                                                        {showEllipsis && (
                                                            <span style={{ padding: "0 6px", color: "var(--text-muted)" }}>
                                                                …
                                                            </span>
                                                        )}
                                                        <button
                                                            type="button"
                                                            className={`listing-page-btn ${
                                                                currentPage === p ? "active" : ""
                                                            }`}
                                                            onClick={() => handlePageChange(p)}
                                                            aria-current={currentPage === p ? "page" : undefined}
                                                        >
                                                            {p}
                                                        </button>
                                                    </span>
                                                );
                                            })}

                                        <button
                                            type="button"
                                            className="listing-page-btn listing-page-nav-btn"
                                            disabled={currentPage === totalPages}
                                            onClick={() => handlePageChange(currentPage + 1)}
                                            aria-label="Go to next page"
                                        >
                                            <span>Next</span>
                                            <ChevronRight size={15} />
                                        </button>
                                    </nav>
                                )}
                            </>
                        )}
                    </div>
                </div>
            </main>

            {/* Mobile Filter Drawer Modal */}
            {showMobileFilters && (
                <div
                    className="listing-drawer-overlay"
                    onClick={() => setShowMobileFilters(false)}
                    role="dialog"
                    aria-modal="true"
                    aria-label="Filter products"
                >
                    <div
                        className="listing-drawer-panel"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="listing-drawer-header">
                            <h3>Filter Products</h3>
                            <button
                                type="button"
                                className="listing-drawer-close-btn"
                                onClick={() => setShowMobileFilters(false)}
                                aria-label="Close filters"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="listing-drawer-body">
                            {renderFilterControls(true)}
                        </div>

                        <div className="listing-drawer-footer">
                            <button
                                type="button"
                                className="listing-drawer-clear-btn"
                                onClick={() => {
                                    clearAllFilters();
                                    setShowMobileFilters(false);
                                }}
                            >
                                Clear All
                            </button>
                            <button
                                type="button"
                                className="listing-drawer-apply-btn"
                                onClick={() => setShowMobileFilters(false)}
                            >
                                View Results
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Approved Phase 1.5 Footer */}
            <button
                type="button"
                className="home-footer-back-to-top"
                onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                aria-label="Back to top of page"
            >
                <ChevronUp size={16} />
                <span>Back to top</span>
            </button>

            <footer className="home-footer-wrapper" role="contentinfo" aria-label="Site Footer">
                <div className="home-footer-inner">
                    <div className="home-footer-grid">
                        {/* 1. Identity & Brand Column */}
                        <div className="home-footer-col home-footer-col--brand">
                            <Link to="/home" className="home-footer-brand" aria-label="ShopKart Homepage">
                                <span className="brand-shop">Shop</span>
                                <span className="brand-kart">Kart</span>
                                <span className="brand-dot"></span>
                            </Link>

                            <p className="home-footer-description">
                                Your trusted online destination for authentic electronics, top-tier computing,
                                wearable tech, and lifestyle essentials. Fast delivery and secure payments across India.
                            </p>

                            <div className="home-footer-support-box">
                                <div className="home-footer-support-header">
                                    <Headphones size={15} className="support-icon" />
                                    <span>Need Assistance?</span>
                                </div>
                                <p>Our customer support team and 24/7 AI assistant are ready to assist you.</p>
                                <Link to="/support" className="home-footer-support-link">
                                    <span>Visit Help Center & Live Chat</span>
                                    <ArrowRight size={13} />
                                </Link>
                            </div>
                        </div>

                        {/* 2. Shop & Discover Column */}
                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Shop & Discover</h3>
                            <ul className="home-footer-links">
                                <li>
                                    <Link to="/search" className="home-footer-link">
                                        All Products
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/search?category=Smartphones" className="home-footer-link">
                                        Smartphones & 5G
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/search?category=Laptops" className="home-footer-link">
                                        Laptops & PCs
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/search?category=Headphones" className="home-footer-link">
                                        Audio & Headphones
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/search?category=Smart%20Watches" className="home-footer-link">
                                        Smart Watches
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/search?category=Fashion" className="home-footer-link">
                                        Fashion & Apparel
                                    </Link>
                                </li>
                            </ul>
                        </div>

                        {/* 3. Customer Care Column */}
                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Customer Care</h3>
                            <ul className="home-footer-links">
                                <li>
                                    <Link to="/support" className="home-footer-link">
                                        Help Center & FAQs
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/orders" className="home-footer-link">
                                        Track Active Orders
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/orders" className="home-footer-link">
                                        Order History & Invoices
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/support" className="home-footer-link">
                                        Returns & Refund Policy
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/support" className="home-footer-link">
                                        Shipping & Delivery Rates
                                    </Link>
                                </li>
                            </ul>
                        </div>

                        {/* 4. Account & Shortcuts Column */}
                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Account & Services</h3>
                            <ul className="home-footer-links">
                                <li>
                                    <Link to="/account" className="home-footer-link">
                                        My Profile & Addresses
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/wishlist" className="home-footer-link">
                                        Saved Wishlist
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/cart" className="home-footer-link">
                                        Shopping Cart
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/notifications" className="home-footer-link">
                                        Notifications & Alerts
                                    </Link>
                                </li>
                                <li>
                                    <Link to="/login" className="home-footer-link">
                                        Sign In / Register
                                    </Link>
                                </li>
                            </ul>
                        </div>
                    </div>

                    <hr className="home-footer-divider" />

                    {/* Bottom Information Row */}
                    <div className="home-footer-bottom">
                        <div className="home-footer-bottom-left">
                            <p className="home-footer-copyright">
                                © 2026 ShopKart. All rights reserved.
                            </p>
                            <div className="home-footer-security-badges">
                                <span className="home-footer-badge">
                                    <ShieldCheck size={13} />
                                    <span>100% Genuine Products</span>
                                </span>
                                <span className="home-footer-badge">
                                    <Lock size={13} />
                                    <span>256-Bit SSL Encrypted</span>
                                </span>
                            </div>
                        </div>

                        <div className="home-footer-bottom-right">
                            <span className="home-footer-payment-label">Supported Payments:</span>
                            <div className="home-footer-payment-chips">
                                <span className="home-footer-payment-chip">UPI</span>
                                <span className="home-footer-payment-chip">Visa</span>
                                <span className="home-footer-payment-chip">Mastercard</span>
                                <span className="home-footer-payment-chip">RuPay</span>
                                <span className="home-footer-payment-chip">Cash on Delivery</span>
                            </div>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}

export default Search;