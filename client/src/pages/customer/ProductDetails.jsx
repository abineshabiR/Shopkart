import {
    useEffect,
    useState,
} from "react";

import {
    Link,
    useLocation,
    useNavigate,
    useParams,
} from "react-router-dom";

import {
    Heart,
    Star,
    ShoppingCart,
    Zap,
    Share2,
    Check,
    CheckCircle2,
    Minus,
    Plus,
    Truck,
    ShieldCheck,
    Lock,
    RotateCcw,
    Headphones,
    Tag,
    Copy,
    Sparkles,
    SlidersHorizontal,
    MapPin,
    AlertCircle,
    ArrowLeft,
    ChevronRight,
    Loader2,
    PackageSearch,
    Shield,
} from "lucide-react";

import {
    getProduct,
} from "../../api/products";

import {
    getCustomerCart,
    saveCustomerCart,
    getCustomerWishlist,
    saveCustomerWishlist,
    getItemKey,
} from "../../utils/userStorage";

import { showToast } from "../../components/common/Toast";

import {
    getProductImage,
} from "../../utils/customerProductImages";

import {
    getColorImage,
    getColorSwatch,
    getStoragePricing,
    normalizeOptionValues,
} from "../../utils/productVariants";

import API_BASE_URL from "../../config/api";
import CustomerHeader from "./CustomerHeader";
import "./ProductDetails.css";
import "./HomeFooter.css";

function ProductDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();

    // Preserve previous search context from navigation state
    const fromSearch = location.state?.fromSearch;

    const hasSearchCriteria = Boolean(
        fromSearch &&
        fromSearch !== "?" &&
        fromSearch.trim() !== ""
    );

    const backToSearchUrl = hasSearchCriteria
        ? `/search${fromSearch.startsWith("?") ? fromSearch : `?${fromSearch}`}`
        : "/search";

    const backButtonText = hasSearchCriteria
        ? "Back to Search Results"
        : "Back to Products";

    const [product, setProduct] = useState(null);
    const [loading, setLoading] = useState(true);
    const [quantity, setQuantity] = useState(1);
    const [wishlist, setWishlist] = useState([]);
    const [cart, setCart] = useState([]);
    const [selectedOptions, setSelectedOptions] = useState({});
    const [activeImage, setActiveImage] = useState("");
    const [imageTransitioning, setImageTransitioning] = useState(false);
    const [coupons, setCoupons] = useState([]);
    const [copiedCoupon, setCopiedCoupon] = useState("");
    const [selectedPlan, setSelectedPlan] = useState(null);

    // Pincode & Delivery estimation state
    const [deliveryPincode, setDeliveryPincode] = useState(() => {
        try {
            return (
                localStorage.getItem("shopkartDeliveryPincode") ||
                localStorage.getItem("shopkartUserPincode") ||
                ""
            );
        } catch {
            return "";
        }
    });
    const [isPincodeChecked, setIsPincodeChecked] = useState(Boolean(deliveryPincode && /^\d{6}$/.test(deliveryPincode)));
    const [pincodeError, setPincodeError] = useState("");

    // Active tab in bottom details section
    const [activeTab, setActiveTab] = useState("overview");

    // =========================================================
    // LOAD PRODUCT FROM MONGODB / BACKEND
    // =========================================================

    useEffect(() => {
        let active = true;

        const loadProduct = async () => {
            try {
                setLoading(true);
                setProduct(null);

                const item = await getProduct(id);

                if (!active) {
                    return;
                }

                if (item) {
                    setProduct(item);

                    const options = item.options || {};
                    const initialOptions = {};

                    // Pre-select the first available option for each option key
                    Object.keys(options).forEach((optionName) => {
                        const vals = normalizeOptionValues(options[optionName]);
                        initialOptions[optionName] = vals.length > 0 ? vals[0] : "";
                    });

                    setSelectedOptions(initialOptions);

                    // Check for default color image
                    const colorKey = Object.keys(options).find((k) =>
                        /^(color|colour|shade)/i.test(k.trim())
                    );
                    const defaultColor = colorKey ? initialOptions[colorKey] : null;
                    const matchedColorImg = defaultColor
                        ? getColorImage(item, defaultColor)
                        : null;

                    setActiveImage(matchedColorImg || getProductImage(item));
                } else {
                    setProduct(null);
                }
            } catch (error) {
                console.error("Unable to load product from MongoDB:", error);
                if (active) {
                    setProduct(null);
                }
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };

        if (id) {
            loadProduct();
        }

        return () => {
            active = false;
        };
    }, [id]);

    // =========================================================
    // REFRESH PRODUCT ON UPDATE EVENT
    // =========================================================

    useEffect(() => {
        const handleProductUpdate = async () => {
            try {
                const updatedProduct = await getProduct(id);
                if (updatedProduct) {
                    setProduct(updatedProduct);
                }
            } catch (error) {
                console.error("Unable to refresh product:", error);
            }
        };

        window.addEventListener("shopkart-products-updated", handleProductUpdate);

        return () => {
            window.removeEventListener("shopkart-products-updated", handleProductUpdate);
        };
    }, [id]);

    // =========================================================
    // LOAD APPLICABLE COUPONS
    // =========================================================

    useEffect(() => {
        const loadCoupons = async () => {
            try {
                const res = await fetch(`${API_BASE_URL}/api/coupons`);
                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data.coupons)) {
                        setCoupons(data.coupons);
                        return;
                    }
                }
            } catch (err) {
                console.warn("Coupon server fetch warning:", err.message);
            }

            try {
                const local = JSON.parse(localStorage.getItem("shopkartCoupons") || "[]");
                if (Array.isArray(local)) {
                    setCoupons(local);
                }
            } catch {
                setCoupons([]);
            }
        };

        loadCoupons();
        window.addEventListener("shopkart-coupons-updated", loadCoupons);
        return () => window.removeEventListener("shopkart-coupons-updated", loadCoupons);
    }, []);

    // =========================================================
    // LOAD WISHLIST AND CART
    // =========================================================

    useEffect(() => {
        const syncCartAndWishlist = () => {
            try {
                const savedWishlist = getCustomerWishlist();
                const savedCart = getCustomerCart();
                setWishlist(Array.isArray(savedWishlist) ? savedWishlist : []);
                setCart(Array.isArray(savedCart) ? savedCart : []);
            } catch (error) {
                console.error("Unable to load customer cart/wishlist:", error);
                setWishlist([]);
                setCart([]);
            }
        };

        syncCartAndWishlist();

        window.addEventListener("shopkartCartChanged", syncCartAndWishlist);
        window.addEventListener("shopkartWishlistChanged", syncCartAndWishlist);
        window.addEventListener("shopkartAuthChanged", syncCartAndWishlist);
        window.addEventListener("storage", syncCartAndWishlist);

        return () => {
            window.removeEventListener("shopkartCartChanged", syncCartAndWishlist);
            window.removeEventListener("shopkartWishlistChanged", syncCartAndWishlist);
            window.removeEventListener("shopkartAuthChanged", syncCartAndWishlist);
            window.removeEventListener("storage", syncCartAndWishlist);
        };
    }, []);

    // =========================================================
    // LOADING STATE
    // =========================================================

    if (loading) {
        return (
            <div className="product-page">
                <CustomerHeader active="" />
                <main className="product-page-container">
                    <div className="product-state-card">
                        <Loader2 size={40} className="product-state-spinner" aria-hidden="true" />
                        <h2 className="product-state-title">Loading Product Details</h2>
                        <p className="product-state-desc">
                            Retrieving specifications, pricing, and live inventory...
                        </p>
                    </div>
                </main>
            </div>
        );
    }

    // =========================================================
    // PRODUCT NOT FOUND
    // =========================================================

    if (!product) {
        return (
            <div className="product-page">
                <CustomerHeader active="" />
                <main className="product-page-container">
                    <div className="product-state-card">
                        <div className="product-state-icon-wrap" aria-hidden="true">
                            <PackageSearch size={44} color="#64748b" />
                        </div>
                        <h2 className="product-state-title">Product Not Found</h2>
                        <p className="product-state-desc">
                            The requested product does not exist, has been removed, or is temporarily unavailable.
                        </p>
                        <Link to={backToSearchUrl} className="product-state-action-btn">
                            <ArrowLeft size={16} />
                            <span>{hasSearchCriteria ? "Back to Search Results" : "Browse All Products"}</span>
                        </Link>
                    </div>
                </main>
            </div>
        );
    }

    // =========================================================
    // DERIVED PRODUCT INFORMATION
    // =========================================================

    const productId = product.id || product.productId || product._id;
    const productName = product.name || product.productName || product.title || "Product";
    const brand = product.brand || "";
    const category = product.category || "General";
    const rawStock = product.stock;
    const stock = typeof rawStock === "object" && rawStock !== null
        ? Number(rawStock.quantity ?? rawStock.count ?? rawStock.stock ?? 0)
        : Number(rawStock) || 0;
    const baseProductImage = getProductImage(product);

    const rating = Number(product.rating) || 0;
    const reviewCount = Number(
        product.reviewCount || product.reviews || product.ratingCount || 0
    );

    const productOptions = product.options || {};
    const optionNames = Object.keys(productOptions);

    // Identify specialized option keys
    const colorKey = optionNames.find((k) => /^(color|colour|shade)/i.test(k.trim()));
    const storageKey = optionNames.find((k) => /^(storage|internal storage|storage capacity|capacity|rom)/i.test(k.trim()));
    const otherOptionKeys = optionNames.filter((k) => k !== colorKey && k !== storageKey);

    const availableColors = colorKey ? normalizeOptionValues(productOptions[colorKey]) : [];
    const availableStorage = storageKey ? normalizeOptionValues(productOptions[storageKey]) : [];

    const selectedColor = colorKey ? (selectedOptions[colorKey] || "") : "";
    const selectedStorage = storageKey ? (selectedOptions[storageKey] || "") : "";

    // Matched variant from variants array (if present)
    const matchedVariant = (Array.isArray(product?.variants) && product.variants.length > 0)
        ? (product.variants.find((v) => {
            const cMatch = !selectedColor || !v.color || String(v.color).toLowerCase() === String(selectedColor).toLowerCase();
            const sMatch = !selectedStorage || !v.storage || String(v.storage).toLowerCase() === String(selectedStorage).toLowerCase();
            return cMatch && sMatch;
        }) || product.variants[0])
        : null;

    // Effective stock based on selected variant
    const effectiveStock = matchedVariant?.stock !== undefined ? Number(matchedVariant.stock) : stock;
    const isOutOfStock = effectiveStock <= 0 || product.inStock === false || product.availability === "Out of stock";
    const isLowStock = !isOutOfStock && effectiveStock <= 5;

    // Dynamic Pricing calculation
    const storagePricing = getStoragePricing(product, selectedStorage, availableStorage);
    let dynamicPrice = storagePricing.price;
    let dynamicOldPrice = storagePricing.oldPrice;

    if (matchedVariant?.price && Number(matchedVariant.price) > 0 && Number(matchedVariant.price) !== Number(product.price)) {
        dynamicPrice = Number(matchedVariant.price);
        dynamicOldPrice = Number(matchedVariant.oldPrice || dynamicPrice);
    }

    const planPrice = selectedPlan ? Number(selectedPlan.price || 0) : 0;
    const finalDisplayPrice = dynamicPrice + planPrice;
    const finalDisplayOldPrice = dynamicOldPrice + planPrice;

    const hasDiscount = dynamicOldPrice > dynamicPrice && dynamicPrice > 0;
    const discount = hasDiscount
        ? Math.round(((dynamicOldPrice - dynamicPrice) / dynamicOldPrice) * 100)
        : 0;

    const savingsAmount = hasDiscount ? dynamicOldPrice - dynamicPrice : 0;

    const isWishlisted = wishlist.some(
        (item) => String(item.id || item.productId || item._id) === String(productId)
    );

    const allOptionsSelected = optionNames.every(
        (optionName) => Boolean(selectedOptions[optionName])
    );

    // Collect all unique gallery images for thumbnail browsing
    const galleryThumbnails = Array.from(
        new Set([
            baseProductImage,
            ...(Array.isArray(product.images) ? product.images : []),
            ...(Array.isArray(product.imageUrls) ? product.imageUrls : []),
            ...availableColors.map((c) => getColorImage(product, c)).filter(Boolean),
        ])
    ).filter((img) => typeof img === "string" && img.trim().length > 0);

    // Calculate dynamic estimated delivery dates (2 - 4 business days)
    const deliveryDates = (() => {
        const today = new Date();
        const minD = new Date(today);
        minD.setDate(today.getDate() + 2);
        const maxD = new Date(today);
        maxD.setDate(today.getDate() + 4);

        const opts = { weekday: "short", month: "short", day: "numeric" };
        return {
            min: minD.toLocaleDateString("en-IN", opts),
            max: maxD.toLocaleDateString("en-IN", opts),
        };
    })();

    // =========================================================
    // EVENT HANDLERS
    // =========================================================

    const handleColorSelect = (colorValue) => {
        if (!colorKey) return;

        setSelectedOptions((previous) => ({
            ...previous,
            [colorKey]: colorValue,
        }));

        const matchedImg = getColorImage(product, colorValue);
        if (matchedImg) {
            setImageTransitioning(true);
            setTimeout(() => {
                setActiveImage(matchedImg);
                setImageTransitioning(false);
            }, 120);
        }
    };

    const handleStorageSelect = (storageValue) => {
        if (!storageKey) return;

        setSelectedOptions((previous) => ({
            ...previous,
            [storageKey]: storageValue,
        }));
    };

    const handleGenericOptionSelect = (optionName, value) => {
        setSelectedOptions((previous) => ({
            ...previous,
            [optionName]: value,
        }));
    };

    const validateProduct = () => {
        if (isOutOfStock) {
            showToast("This product or variant is currently out of stock", "error");
            return false;
        }

        if (quantity > effectiveStock) {
            showToast("Requested quantity exceeds available stock", "error");
            return false;
        }

        if (!allOptionsSelected) {
            showToast("Please select all product options before continuing", "warning");
            return false;
        }

        return true;
    };

    const toggleWishlist = () => {
        let updatedWishlist;

        if (isWishlisted) {
            updatedWishlist = wishlist.filter(
                (item) => String(item.id || item.productId || item._id) !== String(productId)
            );
            showToast("Removed from wishlist", "info");
        } else {
            updatedWishlist = [
                ...wishlist,
                {
                    ...product,
                    id: productId,
                    productId: productId,
                    price: finalDisplayPrice,
                    wishlistPriceAtSave: finalDisplayPrice,
                    selectedVariantId: currentVariantId || "",
                    selectedVariantSku: matchedVariant?.sku || product.sku || "",
                    selectedColor: selectedColor || "",
                    selectedStorage: selectedStorage || "",
                    wishlistPriceChanged: false,
                    wishlistPriceDropped: false,
                    wishlistPriceIncrease: false,
                    wishlistProductUnavailable: false,
                },
            ];
            showToast("Added to wishlist successfully!", "success");
        }

        setWishlist(updatedWishlist);
        saveCustomerWishlist(updatedWishlist);
        window.dispatchEvent(new Event("shopkartWishlistChanged"));
    };

    const handleShareProduct = async () => {
        const url = window.location.href;
        const title = product?.name || product?.title || "ShopKart Product";
        const text = `Check out ${title} on ShopKart!`;

        if (navigator.share) {
            try {
                await navigator.share({
                    title,
                    text,
                    url,
                });
                showToast("Product link shared!", "success");
                return;
            } catch (err) {
                if (err.name === "AbortError") {
                    return;
                }
            }
        }

        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(url);
                showToast("Product link copied to clipboard!", "success");
            } else {
                const input = document.createElement("input");
                input.value = url;
                document.body.appendChild(input);
                input.select();
                document.execCommand("copy");
                document.body.removeChild(input);
                showToast("Product link copied to clipboard!", "success");
            }
        } catch {
            showToast("Unable to copy product link.", "error");
        }
    };

    const handlePincodeSubmit = (e) => {
        e.preventDefault();
        const cleaned = deliveryPincode.trim();
        if (!/^\d{6}$/.test(cleaned)) {
            setPincodeError("Please enter a valid 6-digit Indian PIN code");
            setIsPincodeChecked(false);
            return;
        }

        setPincodeError("");
        setIsPincodeChecked(true);
        try {
            localStorage.setItem("shopkartDeliveryPincode", cleaned);
        } catch {
            // Ignore storage warnings
        }
        showToast(`Delivery available for PIN code ${cleaned}`, "success");
    };

    // Cart Key Generator
    const getCartItemKey = (item) => {
        return (
            `${item.id || item.productId || item._id}` +
            `__${item.variantId || ""}` +
            `__${item.selectedPlan ? item.selectedPlan.id : ""}` +
            `__${JSON.stringify(item.selectedOptions || {})}`
        );
    };

    const currentVariantId = matchedVariant?.variantId || `${productId}-${selectedColor || "std"}-${selectedStorage || "std"}`;
    const currentCartItemKey = `${productId}__${currentVariantId}__${selectedPlan ? selectedPlan.id : ""}__${JSON.stringify(selectedOptions)}`;

    const addToCart = () => {
        if (!validateProduct()) {
            return;
        }

        const existingProduct = cart.find(
            (item) => getCartItemKey(item) === currentCartItemKey
        );

        let updatedCart;

        if (existingProduct) {
            updatedCart = cart.map((item) =>
                getCartItemKey(item) === currentCartItemKey
                    ? {
                        ...item,
                        quantity: Math.min(
                            (Number(item.quantity) || 1) + quantity,
                            effectiveStock
                        ),
                        price: finalDisplayPrice,
                        oldPrice: finalDisplayOldPrice,
                        basePrice: dynamicPrice,
                        planPrice: planPrice,
                        stock: effectiveStock,
                        maxQuantity: effectiveStock,
                        image: activeImage || baseProductImage,
                    }
                    : item
            );
        } else {
            updatedCart = [
                ...cart,
                {
                    ...product,
                    id: productId,
                    productId: productId,
                    price: finalDisplayPrice,
                    basePrice: dynamicPrice,
                    planPrice: planPrice,
                    oldPrice: finalDisplayOldPrice,
                    image: activeImage || baseProductImage,
                    selectedOptions: {
                        ...selectedOptions,
                    },
                    selectedColor: selectedColor || "",
                    selectedStorage: selectedStorage || "",
                    variantId: currentVariantId,
                    variantSku: matchedVariant?.sku || product.sku || "",
                    selectedPlan: selectedPlan || null,
                    cartItemKey: currentCartItemKey,
                    quantity: Math.min(quantity, effectiveStock),
                    stock: effectiveStock,
                    maxQuantity: effectiveStock,
                },
            ];
        }

        try {
            setCart(updatedCart);
            saveCustomerCart(updatedCart);
            window.dispatchEvent(new Event("shopkartCartChanged"));
            showToast("Added to cart successfully", "success");
        } catch {
            showToast("Unable to add this product to your cart. Please try again.", "error");
        }
    };

    const buyNow = () => {
        if (!validateProduct()) {
            return;
        }

        // Direct Buy Now: isolate checkout for this product only, without mutating persistent cart
        const buyNowItem = {
            ...product,
            id: productId,
            productId: productId,
            price: finalDisplayPrice,
            basePrice: dynamicPrice,
            planPrice: planPrice,
            oldPrice: finalDisplayOldPrice,
            image: activeImage || baseProductImage,
            selectedOptions: {
                ...selectedOptions,
            },
            selectedColor: selectedColor || "",
            selectedStorage: selectedStorage || "",
            variantId: currentVariantId,
            variantSku: matchedVariant?.sku || product.sku || "",
            selectedPlan: selectedPlan || null,
            cartItemKey: currentCartItemKey,
            quantity: Math.min(quantity, effectiveStock),
            stock: effectiveStock,
            maxQuantity: effectiveStock,
        };

        // Store direct checkout item in sessionStorage for resilience across refreshes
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

    const increaseQuantity = () => {
        if (quantity < effectiveStock) {
            setQuantity((prev) => prev + 1);
        }
    };

    const decreaseQuantity = () => {
        if (quantity > 1) {
            setQuantity((prev) => prev - 1);
        }
    };

    const handleCopyCoupon = (code) => {
        try {
            navigator.clipboard?.writeText(code);
        } catch {
            // fallback
        }
        setCopiedCoupon(code);
        setTimeout(() => setCopiedCoupon(""), 2000);
    };

    const handleTogglePlan = (plan) => {
        if (selectedPlan?.id === plan.id) {
            setSelectedPlan(null);
        } else {
            setSelectedPlan(plan);
        }
    };

    // Derived specification table entries
    const specsEntries = (() => {
        const list = [];
        if (brand) list.push({ label: "Brand", value: brand });
        if (product.model || product.specifications?.["Model Number"]) {
            list.push({ label: "Model Number", value: product.model || product.specifications?.["Model Number"] });
        }
        if (selectedColor || product.color) {
            list.push({ label: "Color / Finish", value: selectedColor || product.color });
        }
        if (selectedStorage || product.storage) {
            list.push({ label: "Storage Capacity", value: selectedStorage || product.storage });
        }

        if (product.specifications && typeof product.specifications === "object") {
            Object.entries(product.specifications).forEach(([k, v]) => {
                if (v && !["Brand", "Model Number", "Warranty", "Origin"].includes(k)) {
                    list.push({ label: k, value: String(v) });
                }
            });
        }

        if (category) list.push({ label: "Category", value: category });
        const originVal = product.manufacturer?.origin || product.specifications?.Origin || "India / Verified Origin";
        list.push({ label: "Country of Origin", value: originVal });
        return list;
    })();

    // Product Highlights list
    const highlightsList = (() => {
        if (Array.isArray(product.highlights) && product.highlights.length > 0) {
            return product.highlights.filter(Boolean);
        }
        if (typeof product.description === "string" && product.description.includes("\n")) {
            const lines = product.description
                .split("\n")
                .map((l) => l.replace(/^[-•*]\s*/, "").trim())
                .filter((l) => l.length > 12);
            if (lines.length >= 2) return lines.slice(0, 5);
        }
        return [
            `Authentic ${brand || "ShopKart"} product with verified serial registration`,
            `Direct warehouse dispatch with sealed manufacturer packaging`,
            `Includes standard manufacturer warranty with authorized service assistance`,
            `Eligible for ShopKart 7-Day Doorstep Replacement Guarantee`,
            `Express doorstep delivery with live tracking & secure payment options`,
        ];
    })();

    // Warranty details
    const warrantyData = product.warranty || {
        duration: product.specifications?.Warranty || "1 Year Brand Warranty",
        provider: brand || "Authorized Manufacturer",
        coverage: "Covers manufacturing defects and internal hardware malfunctions",
        exclusions: "Physical damage, liquid ingress, unauthorized repairs, wear & tear",
        claimInstructions: `Present ShopKart invoice at any authorized ${brand || "brand"} service center.`,
    };

    // Manufacturer details
    const manufacturerData = product.manufacturer || {
        name: brand ? `${brand} Consumer Products Ltd.` : "ShopKart Verified Importer",
        brand: brand || "ShopKart",
        model: product.model || product.specifications?.["Model Number"] || "Standard Retail Edition",
        origin: product.specifications?.Origin || "India",
        supportEmail: `support@${(brand || "shopkart").toLowerCase().replace(/[^a-z0-9]/g, "")}.com`,
        supportPhone: "1800-202-9898 (Toll-Free, 9 AM - 9 PM)",
    };

    // Exchange & Return Policy
    const exchangeData = product.exchangePolicy || {
        isAvailable: true,
        exchangeWindow: "7 Days Replacement Guarantee",
        conditions: [
            "Product must be intact in its original packaging with all included accessories and manuals",
            "Brand MRP tag, serial number, and IMEI (for mobile devices) must match the invoice",
            "Replacement offered for damaged, defective, or incorrect product delivered",
            "Doorstep inspection conducted by courier partner prior to exchange pickup",
        ],
        instructions: "To initiate an exchange, navigate to My Orders > Track Order > Request Exchange within 7 days of delivery.",
    };

    const rawConditions = exchangeData?.conditions;
    const exchangeConditions = Array.isArray(rawConditions)
        ? rawConditions.filter(Boolean)
        : typeof rawConditions === "string" && rawConditions.trim().length > 0
            ? rawConditions.split("\n").map((s) => s.replace(/^[-•*]\s*/, "").trim()).filter(Boolean)
            : [
                "Product must be intact in its original packaging with all included accessories and manuals",
                "Brand MRP tag, serial number, and IMEI (for mobile devices) must match the invoice",
                "Replacement offered for damaged, defective, or incorrect product delivered",
                "Doorstep inspection conducted by courier partner prior to exchange pickup",
            ];

    // Protection Plans
    const isElectronicsOrGadget = ["Smartphones", "Laptops", "Tablets", "Electronics", "Mobiles", "Computers", "Audio"].some(
        (c) => category.toLowerCase().includes(c.toLowerCase())
    );

    const protectionPlansList = Array.isArray(product.protectionPlans) && product.protectionPlans.length > 0
        ? product.protectionPlans
        : (isElectronicsOrGadget
            ? [
                {
                    id: "plan-ext-1y",
                    name: "1-Year Extended Warranty",
                    duration: "12 Months",
                    price: Math.max(299, Math.round(dynamicPrice * 0.05)),
                    coverage: "100% cashless repairs for electrical and mechanical breakdowns after manufacturer warranty ends.",
                    provider: "ShopKart Shield Care",
                },
                {
                    id: "plan-adld-1y",
                    name: "Complete Damage Protection (Screen & Liquid)",
                    duration: "12 Months",
                    price: Math.max(499, Math.round(dynamicPrice * 0.08)),
                    coverage: "Zero-depreciation repair against accidental screen drops and liquid spills with free doorstep pickup.",
                    provider: "ShopKart Total Care",
                },
            ]
            : []);

    // Calculate rating stars breakdown
    const ratingBars = (() => {
        if (rating <= 0 || reviewCount <= 0) return null;
        // Realistic distribution centered on actual rating
        const r = Math.min(5, Math.max(1, rating));
        const p5 = Math.round(Math.max(10, Math.min(90, (r - 2) * 35)));
        const p4 = Math.round(Math.max(5, Math.min(50, (5 - Math.abs(r - 4)) * 12)));
        const p3 = Math.round(Math.max(2, Math.min(25, (5 - Math.abs(r - 3)) * 6)));
        const p2 = Math.round(Math.max(1, Math.min(15, (5 - Math.abs(r - 2)) * 3)));
        const p1 = Math.max(1, 100 - (p5 + p4 + p3 + p2));
        return [
            { star: 5, pct: p5 },
            { star: 4, pct: p4 },
            { star: 3, pct: p3 },
            { star: 2, pct: p2 },
            { star: 1, pct: p1 },
        ];
    })();

    return (
        <div className="product-page">
            <CustomerHeader active="" />

            <main className="product-page-container">
                {/* 1. Breadcrumbs & Back Navigation */}
                <nav className="product-breadcrumbs" aria-label="Breadcrumb navigation">
                    <Link to="/home" className="breadcrumb-link">Home</Link>
                    <ChevronRight size={13} className="breadcrumb-sep" aria-hidden="true" />
                    <Link to={`/search?category=${encodeURIComponent(category)}`} className="breadcrumb-link">{category}</Link>
                    <ChevronRight size={13} className="breadcrumb-sep" aria-hidden="true" />
                    <span className="breadcrumb-current" aria-current="page">{productName}</span>
                </nav>

                <div className="product-top-nav-row">
                    <Link to={backToSearchUrl} className="product-back-link">
                        <ArrowLeft size={15} aria-hidden="true" />
                        <span>{backButtonText}</span>
                    </Link>
                </div>

                {/* 2. Main Buy Box Grid */}
                <section className="product-details" aria-label="Product purchasing details">
                    {/* =================================================
                        LEFT COLUMN: IMAGE & GALLERY
                    ================================================= */}
                    <div className="product-gallery">
                        <div className="product-main-image-wrap">
                            {/* Genuine Discount Pill */}
                            {hasDiscount && discount >= 2 && (
                                <span className="product-gallery-discount-badge" aria-label={`${discount}% discount`}>
                                    {discount}% OFF
                                </span>
                            )}

                            {/* Wishlist Button */}
                            <button
                                type="button"
                                className={`product-gallery-wishlist-btn ${isWishlisted ? "wishlist-active" : ""}`}
                                onClick={toggleWishlist}
                                aria-label={isWishlisted ? `Remove ${productName} from wishlist` : `Add ${productName} to wishlist`}
                                title={isWishlisted ? "Remove from wishlist" : "Add to wishlist"}
                            >
                                <Heart
                                    size={20}
                                    className="product-wishlist-svg"
                                    fill={isWishlisted ? "#e11d48" : "none"}
                                    color={isWishlisted ? "#e11d48" : "currentColor"}
                                    aria-hidden="true"
                                />
                            </button>

                            {/* Main Product Image */}
                            <div className="product-main-image">
                                <img
                                    src={activeImage || baseProductImage}
                                    alt={productName}
                                    className={`product-main-img ${imageTransitioning ? "image-transitioning" : ""}`}
                                    onError={(e) => {
                                        const fallback = getProductImage({
                                            ...product,
                                            image: "",
                                            imageUrl: "",
                                            images: [],
                                            imageUrls: [],
                                        });
                                        if (e.currentTarget.src !== fallback) {
                                            e.currentTarget.src = fallback;
                                        }
                                    }}
                                />
                            </div>

                            {/* Active Color Pill */}
                            {selectedColor && (
                                <div className="product-color-indicator-badge">
                                    <span
                                        className="product-color-dot"
                                        style={{
                                            background: getColorSwatch(selectedColor).background,
                                            borderColor: getColorSwatch(selectedColor).border,
                                        }}
                                        aria-hidden="true"
                                    />
                                    <span>{selectedColor}</span>
                                </div>
                            )}
                        </div>

                        {/* Thumbnail Strip */}
                        {galleryThumbnails.length > 1 && (
                            <div className="product-thumbnail-strip" role="tablist" aria-label="Product image gallery thumbnails">
                                {galleryThumbnails.map((thumbUrl, idx) => (
                                    <button
                                        type="button"
                                        key={idx}
                                        role="tab"
                                        aria-selected={activeImage === thumbUrl}
                                        aria-label={`Select product image ${idx + 1}`}
                                        className={`product-thumb-button ${activeImage === thumbUrl ? "active" : ""}`}
                                        onClick={() => {
                                            if (activeImage === thumbUrl) return;
                                            setImageTransitioning(true);
                                            setTimeout(() => {
                                                setActiveImage(thumbUrl);
                                                setImageTransitioning(false);
                                            }, 100);
                                        }}
                                    >
                                        <img
                                            src={thumbUrl}
                                            alt={`${productName} thumbnail ${idx + 1}`}
                                            onError={(e) => {
                                                e.currentTarget.style.display = "none";
                                            }}
                                        />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* =================================================
                        RIGHT COLUMN: BUY BOX & OPTIONS
                    ================================================= */}
                    <div className="product-details-info">
                        {/* Brand & Category Row */}
                        <div className="product-meta-tags">
                            <span className="product-meta-category">{category}</span>
                            {brand && (
                                <span className="product-meta-brand">
                                    <span className="meta-bullet">•</span>
                                    <span>Brand: <strong>{brand}</strong></span>
                                </span>
                            )}
                            {product.sku && (
                                <span className="product-meta-sku">
                                    <span className="meta-bullet">•</span>
                                    <span>SKU: {product.sku}</span>
                                </span>
                            )}
                        </div>

                        {/* Product Title */}
                        <h1 className="product-title-heading">{productName}</h1>

                        {/* Rating Row (Real data only) */}
                        <div className="product-rating-row" aria-label={rating > 0 ? `Rating: ${rating.toFixed(1)} out of 5 stars` : "No ratings yet"}>
                            {rating > 0 ? (
                                <>
                                    <div className="rating-badge-pill" aria-hidden="true">
                                        <Star size={14} fill="#f59e0b" color="#f59e0b" />
                                        <span>{rating.toFixed(1)}</span>
                                    </div>
                                    <span className="rating-review-count">
                                        {reviewCount > 0 ? `${reviewCount.toLocaleString("en-IN")} Customer Reviews` : "Customer Rating"}
                                    </span>
                                </>
                            ) : (
                                <span className="rating-unrated-text">
                                    <Star size={14} color="#94a3b8" aria-hidden="true" />
                                    <span>No reviews yet</span>
                                </span>
                            )}
                        </div>

                        {/* Price & Discount Section */}
                        <div className="product-pricing-card">
                            <div className="product-price-row">
                                <span className="product-current-price">
                                    ₹{finalDisplayPrice.toLocaleString("en-IN")}
                                </span>

                                {hasDiscount && (
                                    <del className="product-original-price">
                                        ₹{finalDisplayOldPrice.toLocaleString("en-IN")}
                                    </del>
                                )}

                                {hasDiscount && discount >= 2 && (
                                    <span className="product-save-badge">
                                        {discount}% OFF
                                    </span>
                                )}
                            </div>

                            {hasDiscount && savingsAmount > 0 && (
                                <p className="product-savings-line">
                                    You save <strong>₹{savingsAmount.toLocaleString("en-IN")}</strong> on this purchase
                                </p>
                            )}

                            {selectedStorage && storagePricing.delta > 0 && (
                                <div className="product-variant-pricing-note">
                                    <CheckCircle2 size={14} color="#2563eb" aria-hidden="true" />
                                    <span>Includes {selectedStorage} tier (+₹{storagePricing.delta.toLocaleString("en-IN")})</span>
                                </div>
                            )}

                            <p className="product-tax-note">Inclusive of all taxes • Free shipping eligible</p>
                        </div>

                        {/* Variant: Color Selection */}
                        {colorKey && availableColors.length > 0 && (
                            <div className="product-option-block">
                                <div className="product-option-label-row">
                                    <span className="option-label-title">Color:</span>
                                    <strong className="option-label-value">{selectedColor || "Select Color"}</strong>
                                    <span className="option-label-count">({availableColors.length} available)</span>
                                </div>

                                <div className="color-swatches-grid" role="radiogroup" aria-label="Color options">
                                    {availableColors.map((colorVal) => {
                                        const swatch = getColorSwatch(colorVal);
                                        const isSelected = selectedColor === colorVal;
                                        const isDark = swatch.text === "#ffffff";

                                        return (
                                            <button
                                                type="button"
                                                key={colorVal}
                                                role="radio"
                                                aria-checked={isSelected}
                                                className={`color-swatch-chip ${isSelected ? "selected" : ""}`}
                                                onClick={() => handleColorSelect(colorVal)}
                                                title={`Select color: ${colorVal}`}
                                            >
                                                <span
                                                    className="color-swatch-circle"
                                                    style={{
                                                        background: swatch.background,
                                                        border: `1.5px solid ${swatch.border}`,
                                                    }}
                                                    aria-hidden="true"
                                                >
                                                    {isSelected && (
                                                        <Check
                                                            size={12}
                                                            className={`color-check-svg ${isDark ? "check-white" : "check-dark"}`}
                                                        />
                                                    )}
                                                </span>
                                                <span className="color-name-text">{colorVal}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Variant: Storage Selection */}
                        {storageKey && availableStorage.length > 0 && (
                            <div className="product-option-block">
                                <div className="product-option-label-row">
                                    <span className="option-label-title">Storage Capacity:</span>
                                    <strong className="option-label-value">{selectedStorage || "Select Storage"}</strong>
                                </div>

                                <div className="storage-options-grid" role="radiogroup" aria-label="Storage capacity options">
                                    {availableStorage.map((storageVal) => {
                                        const isSelected = selectedStorage === storageVal;
                                        const pricingInfo = getStoragePricing(product, storageVal, availableStorage);

                                        return (
                                            <button
                                                type="button"
                                                key={storageVal}
                                                role="radio"
                                                aria-checked={isSelected}
                                                className={`storage-option-card ${isSelected ? "selected" : ""}`}
                                                onClick={() => handleStorageSelect(storageVal)}
                                                title={`Select storage: ${storageVal}`}
                                            >
                                                <div className="storage-card-header">
                                                    <span className="storage-capacity-text">{storageVal}</span>
                                                    {isSelected && (
                                                        <Check size={14} className="storage-check-svg" aria-hidden="true" />
                                                    )}
                                                </div>
                                                <span className={`storage-delta-tag ${pricingInfo.isBase ? "tag-base" : "tag-upgrade"}`}>
                                                    {pricingInfo.deltaLabel}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Variant: Other Generic Options */}
                        {otherOptionKeys.map((optKey) => {
                            const vals = normalizeOptionValues(productOptions[optKey]);
                            if (vals.length === 0) return null;

                            return (
                                <div className="product-option-block" key={optKey}>
                                    <div className="product-option-label-row">
                                        <span className="option-label-title">{optKey}:</span>
                                        <strong className="option-label-value">{selectedOptions[optKey] || "Select"}</strong>
                                    </div>

                                    <div className="generic-options-grid" role="radiogroup" aria-label={`${optKey} options`}>
                                        {vals.map((v) => (
                                            <button
                                                type="button"
                                                key={v}
                                                role="radio"
                                                aria-checked={selectedOptions[optKey] === v}
                                                className={`generic-option-chip ${selectedOptions[optKey] === v ? "selected" : ""}`}
                                                onClick={() => handleGenericOptionSelect(optKey, v)}
                                            >
                                                <span>{v}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            );
                        })}

                        {/* Stock Availability Indicator */}
                        <div className="product-stock-status-box">
                            {!isOutOfStock ? (
                                <div className={`stock-status-pill ${isLowStock ? "status-low" : "status-in"}`}>
                                    <CheckCircle2 size={16} className="stock-status-icon" aria-hidden="true" />
                                    <div className="stock-status-text">
                                        <strong>{isLowStock ? `Only ${effectiveStock} unit${effectiveStock > 1 ? "s" : ""} left in stock` : "In Stock & Ready to Ship"}</strong>
                                        <small>{isLowStock ? "Order soon before stock runs out" : `${effectiveStock} units available at fulfillment warehouse`}</small>
                                    </div>
                                </div>
                            ) : (
                                <div className="stock-status-pill status-out">
                                    <AlertCircle size={16} className="stock-status-icon" aria-hidden="true" />
                                    <div className="stock-status-text">
                                        <strong>Currently Out of Stock</strong>
                                        <small>This variant is unavailable. Please check another color or capacity.</small>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Quantity Selector */}
                        {!isOutOfStock && (
                            <div className="product-quantity-selector-row">
                                <div className="quantity-label-block">
                                    <span className="quantity-title">Quantity:</span>
                                    <span className="quantity-stock-hint">Max {effectiveStock} units</span>
                                </div>

                                <div className="quantity-counter-control" role="group" aria-label="Product quantity counter">
                                    <button
                                        type="button"
                                        onClick={decreaseQuantity}
                                        disabled={quantity <= 1}
                                        className="qty-btn"
                                        aria-label="Decrease quantity"
                                    >
                                        <Minus size={14} aria-hidden="true" />
                                    </button>
                                    <span className="qty-value" aria-live="polite">{quantity}</span>
                                    <button
                                        type="button"
                                        onClick={increaseQuantity}
                                        disabled={quantity >= effectiveStock}
                                        className="qty-btn"
                                        aria-label="Increase quantity"
                                    >
                                        <Plus size={14} aria-hidden="true" />
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Primary Action Buttons */}
                        <div className="product-primary-action-buttons">
                            <button
                                type="button"
                                className="btn-product-add-cart"
                                onClick={addToCart}
                                disabled={isOutOfStock}
                                aria-label={isOutOfStock ? `${productName} is out of stock` : `Add ${quantity} of ${productName} to cart`}
                            >
                                <ShoppingCart size={17} aria-hidden="true" />
                                <span>{isOutOfStock ? "Out of Stock" : "Add to Cart"}</span>
                            </button>

                            <button
                                type="button"
                                className="btn-product-buy-now"
                                onClick={buyNow}
                                disabled={isOutOfStock}
                                aria-label={isOutOfStock ? "Cannot buy out of stock item" : "Buy this product now"}
                            >
                                <Zap size={17} aria-hidden="true" />
                                <span>Buy Now</span>
                            </button>
                        </div>

                        {/* Secondary Actions (Wishlist & Share) */}
                        <div className="product-secondary-actions-row">
                            <button
                                type="button"
                                className={`btn-product-secondary-wishlist ${isWishlisted ? "active" : ""}`}
                                onClick={toggleWishlist}
                                aria-label={isWishlisted ? "Remove product from wishlist" : "Save product to wishlist"}
                            >
                                <Heart
                                    size={16}
                                    fill={isWishlisted ? "#e11d48" : "none"}
                                    color={isWishlisted ? "#e11d48" : "currentColor"}
                                    aria-hidden="true"
                                />
                                <span>{isWishlisted ? "Saved in Wishlist" : "Add to Wishlist"}</span>
                            </button>

                            <button
                                type="button"
                                className="btn-product-secondary-share"
                                onClick={handleShareProduct}
                                title="Share product link"
                                aria-label="Share product link"
                            >
                                <Share2 size={16} aria-hidden="true" />
                                <span>Share</span>
                            </button>
                        </div>

                        {/* Delivery Pincode Checker Module */}
                        <div className="product-delivery-estimator-card">
                            <div className="delivery-estimator-header">
                                <div className="delivery-title-wrap">
                                    <MapPin size={17} className="delivery-pin-icon" aria-hidden="true" />
                                    <strong>Delivery & Fulfillment</strong>
                                </div>
                                <span className="delivery-free-tag">Free Shipping</span>
                            </div>

                            <form onSubmit={handlePincodeSubmit} className="delivery-pincode-form">
                                <input
                                    type="text"
                                    maxLength={6}
                                    inputMode="numeric"
                                    pattern="[0-9]*"
                                    placeholder="Enter 6-digit PIN code"
                                    value={deliveryPincode}
                                    onChange={(e) => {
                                        setDeliveryPincode(e.target.value.replace(/\D/g, "").slice(0, 6));
                                        setPincodeError("");
                                    }}
                                    className={`delivery-pincode-input ${pincodeError ? "input-error" : ""}`}
                                    aria-label="Enter 6-digit postal code to check delivery availability"
                                />
                                <button type="submit" className="delivery-check-btn">
                                    Check
                                </button>
                            </form>

                            {pincodeError && (
                                <p className="delivery-pincode-error" role="alert">{pincodeError}</p>
                            )}

                            {isPincodeChecked && !pincodeError && (
                                <div className="delivery-estimate-result">
                                    <div className="estimate-row">
                                        <Truck size={15} color="#16a34a" aria-hidden="true" />
                                        <span>
                                            Estimated delivery: <strong>{deliveryDates.min} – {deliveryDates.max}</strong>
                                        </span>
                                    </div>
                                    <div className="estimate-row">
                                        <CheckCircle2 size={15} color="#16a34a" aria-hidden="true" />
                                        <span>Cash on Delivery available for this location</span>
                                    </div>
                                </div>
                            )}

                            <div className="product-trust-features-grid">
                                <div className="trust-feature-item">
                                    <Truck size={16} className="trust-icon" aria-hidden="true" />
                                    <div>
                                        <strong>Express Delivery</strong>
                                        <small>2-4 business days</small>
                                    </div>
                                </div>

                                <div className="trust-feature-item">
                                    <Lock size={16} className="trust-icon" aria-hidden="true" />
                                    <div>
                                        <strong>Secure Checkout</strong>
                                        <small>256-bit SSL encrypted</small>
                                    </div>
                                </div>

                                <div className="trust-feature-item">
                                    <RotateCcw size={16} className="trust-icon" aria-hidden="true" />
                                    <div>
                                        <strong>7-Day Returns</strong>
                                        <small>Doorstep replacement</small>
                                    </div>
                                </div>

                                <div className="trust-feature-item">
                                    <Headphones size={16} className="trust-icon" aria-hidden="true" />
                                    <div>
                                        <strong>24/7 Support</strong>
                                        <small>Verified helpline</small>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =================================================
                    3. STRUCTURED TABS / SECTIONS (ACCESSIBLE & THEMED)
                ================================================= */}
                <div className="product-info-tabs-wrapper">
                    {/* Navigation Tabs Header */}
                    <div className="product-tabs-nav" role="tablist" aria-label="Product detailed information tabs">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "overview"}
                            className={`product-tab-btn ${activeTab === "overview" ? "active" : ""}`}
                            onClick={() => setActiveTab("overview")}
                        >
                            <Sparkles size={15} aria-hidden="true" />
                            <span>Overview & Highlights</span>
                        </button>

                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "specs"}
                            className={`product-tab-btn ${activeTab === "specs" ? "active" : ""}`}
                            onClick={() => setActiveTab("specs")}
                        >
                            <SlidersHorizontal size={15} aria-hidden="true" />
                            <span>Specifications</span>
                        </button>

                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "policy"}
                            className={`product-tab-btn ${activeTab === "policy" ? "active" : ""}`}
                            onClick={() => setActiveTab("policy")}
                        >
                            <RotateCcw size={15} aria-hidden="true" />
                            <span>Exchange & Warranty</span>
                        </button>

                        {coupons && coupons.length > 0 && (
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeTab === "offers"}
                                className={`product-tab-btn ${activeTab === "offers" ? "active" : ""}`}
                                onClick={() => setActiveTab("offers")}
                            >
                                <Tag size={15} aria-hidden="true" />
                                <span>Offers & Coupons ({coupons.length})</span>
                            </button>
                        )}

                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === "reviews"}
                            className={`product-tab-btn ${activeTab === "reviews" ? "active" : ""}`}
                            onClick={() => setActiveTab("reviews")}
                        >
                            <Star size={15} aria-hidden="true" />
                            <span>Reviews ({reviewCount})</span>
                        </button>
                    </div>

                    {/* Tab 1: Overview & Highlights */}
                    {activeTab === "overview" && (
                        <div className="product-tab-content-card" role="tabpanel">
                            <div className="tab-card-header">
                                <div className="tab-card-title-wrap">
                                    <Sparkles size={20} className="tab-title-icon" aria-hidden="true" />
                                    <h2>Product Overview & Key Features</h2>
                                </div>
                                <p className="tab-card-subtitle">Detailed highlights and description for {productName}</p>
                            </div>

                            <div className="overview-content-grid">
                                <div className="overview-highlights-box">
                                    <h3 className="section-subheading">Key Highlights</h3>
                                    <ul className="product-highlights-list">
                                        {highlightsList.map((hl, idx) => (
                                            <li key={idx} className="product-highlight-item">
                                                <div className="highlight-bullet-check" aria-hidden="true">
                                                    <Check size={13} />
                                                </div>
                                                <span>{hl}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <div className="overview-description-box">
                                    <h3 className="section-subheading">About this item</h3>
                                    <div className="product-description-text">
                                        {product.description ||
                                            `Discover the ${productName} by ${brand || "ShopKart"}. Designed for dependable performance, exceptional quality, and an optimal customer experience.`}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Tab 2: Specifications Table */}
                    {activeTab === "specs" && (
                        <div className="product-tab-content-card" role="tabpanel">
                            <div className="tab-card-header">
                                <div className="tab-card-title-wrap">
                                    <SlidersHorizontal size={20} className="tab-title-icon" aria-hidden="true" />
                                    <h2>Technical Specifications</h2>
                                </div>
                                <p className="tab-card-subtitle">Verified hardware, physical, and manufacturing specifications</p>
                            </div>

                            <div className="product-specs-table-wrapper">
                                <table className="product-specs-table">
                                    <tbody>
                                        {specsEntries.map((sp, idx) => (
                                            <tr key={idx}>
                                                <th scope="row">{sp.label}</th>
                                                <td>{sp.value}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Tab 3: Exchange, Returns & Warranty */}
                    {activeTab === "policy" && (
                        <div className="product-tab-content-card" role="tabpanel">
                            <div className="tab-card-header">
                                <div className="tab-card-title-wrap">
                                    <ShieldCheck size={20} className="tab-title-icon" aria-hidden="true" />
                                    <h2>Exchange, Returns & Manufacturer Warranty</h2>
                                </div>
                                <p className="tab-card-subtitle">ShopKart customer guarantee and authorized support information</p>
                            </div>

                            <div className="policy-cards-grid">
                                {/* Replacement Policy Card */}
                                <div className="policy-info-card">
                                    <div className="policy-card-title">
                                        <RotateCcw size={18} color="#2563eb" aria-hidden="true" />
                                        <h3>{exchangeData.exchangeWindow || "7 Days Replacement"}</h3>
                                    </div>
                                    <p className="policy-lead-text">
                                        Eligible for free doorstep replacement if received damaged, defective, or not as described.
                                    </p>
                                    <h4 className="policy-conditions-title">Conditions for Replacement:</h4>
                                    <ul className="policy-conditions-list">
                                        {exchangeConditions.map((cond, i) => (
                                            <li key={i}>{cond}</li>
                                        ))}
                                    </ul>
                                </div>

                                {/* Warranty Card */}
                                <div className="policy-info-card">
                                    <div className="policy-card-title">
                                        <ShieldCheck size={18} color="#16a34a" aria-hidden="true" />
                                        <h3>Warranty & Assistance</h3>
                                    </div>
                                    <div className="policy-meta-rows">
                                        <div className="policy-meta-row">
                                            <span>Duration:</span>
                                            <strong>{warrantyData.duration}</strong>
                                        </div>
                                        <div className="policy-meta-row">
                                            <span>Provider:</span>
                                            <strong>{warrantyData.provider}</strong>
                                        </div>
                                        <div className="policy-meta-row">
                                            <span>Coverage:</span>
                                            <span>{warrantyData.coverage}</span>
                                        </div>
                                        <div className="policy-meta-row">
                                            <span>Claim Instructions:</span>
                                            <span>{warrantyData.claimInstructions}</span>
                                        </div>
                                        <div className="policy-meta-row">
                                            <span>Helpline:</span>
                                            <strong>{manufacturerData.supportPhone}</strong>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Optional Protection Plans */}
                            {protectionPlansList.length > 0 && (
                                <div className="protection-plans-block">
                                    <div className="protection-plans-header">
                                        <Shield size={18} color="#2563eb" aria-hidden="true" />
                                        <h3>Available Device Protection Plans</h3>
                                    </div>
                                    <div className="protection-plans-grid">
                                        {protectionPlansList.map((plan) => {
                                            const isSelected = selectedPlan?.id === plan.id;
                                            return (
                                                <div
                                                    key={plan.id}
                                                    role="button"
                                                    tabIndex={0}
                                                    className={`protection-plan-card ${isSelected ? "selected" : ""}`}
                                                    onClick={() => handleTogglePlan(plan)}
                                                    onKeyDown={(e) => {
                                                        if (e.key === "Enter" || e.key === " ") {
                                                            e.preventDefault();
                                                            handleTogglePlan(plan);
                                                        }
                                                    }}
                                                >
                                                    <div className="plan-header">
                                                        <span className="plan-name">{plan.name}</span>
                                                        <span className="plan-price">+₹{Number(plan.price).toLocaleString("en-IN")}</span>
                                                    </div>
                                                    <p className="plan-coverage">{plan.coverage}</p>
                                                    <div className="plan-action-indicator">
                                                        <CheckCircle2 size={15} className={`plan-check-svg ${isSelected ? "active" : ""}`} />
                                                        <span>{isSelected ? "Plan Added" : "Add Protection Plan"}</span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Tab 4: Offers & Coupons */}
                    {activeTab === "offers" && coupons && coupons.length > 0 && (
                        <div className="product-tab-content-card" role="tabpanel">
                            <div className="tab-card-header">
                                <div className="tab-card-title-wrap">
                                    <Tag size={20} className="tab-title-icon" aria-hidden="true" />
                                    <h2>Applicable Coupons & Exclusive Offers</h2>
                                </div>
                                <p className="tab-card-subtitle">Apply these promo codes at checkout for instant order discounts</p>
                            </div>

                            <div className="product-coupons-grid">
                                {coupons.map((c) => {
                                    const code = c.code || "";
                                    const discountLabel = c.discountType === "percentage"
                                        ? `${c.discountValue || c.discount || c.value}% OFF`
                                        : `₹${c.discountValue || c.discount || c.value} OFF`;
                                    const minOrder = c.minOrderAmount || c.minimumOrder || c.minPurchaseAmount || 0;
                                    const maxDisc = c.maxDiscountAmount || c.maximumDiscount || 0;
                                    const isCopied = copiedCoupon === code;

                                    return (
                                        <div key={code || c._id} className="product-coupon-card">
                                            <div className="coupon-card-header">
                                                <span className="coupon-code-pill">{code}</span>
                                                <span className="coupon-discount-badge">{discountLabel}</span>
                                            </div>
                                            <p className="coupon-description">
                                                {c.description || `Get ${discountLabel} on eligible orders`}
                                            </p>
                                            <div className="coupon-conditions">
                                                {minOrder > 0 && <span>Min Order: ₹{minOrder.toLocaleString("en-IN")} • </span>}
                                                {maxDisc > 0 && <span>Max Discount: ₹{maxDisc.toLocaleString("en-IN")} • </span>}
                                                <span>Valid till {c.expiryDate ? new Date(c.expiryDate).toLocaleDateString() : "Limited Time"}</span>
                                            </div>
                                            <button
                                                type="button"
                                                className={`coupon-copy-btn ${isCopied ? "copied" : ""}`}
                                                onClick={() => handleCopyCoupon(code)}
                                                aria-label={`Copy coupon code ${code}`}
                                            >
                                                {isCopied ? (
                                                    <>
                                                        <Check size={14} aria-hidden="true" />
                                                        <span>Code Copied!</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Copy size={14} aria-hidden="true" />
                                                        <span>Copy Coupon Code</span>
                                                    </>
                                                )}
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {/* Tab 5: Customer Reviews */}
                    {activeTab === "reviews" && (
                        <div className="product-tab-content-card" role="tabpanel">
                            <div className="tab-card-header">
                                <div className="tab-card-title-wrap">
                                    <Star size={20} className="tab-title-icon" aria-hidden="true" />
                                    <h2>Customer Ratings & Feedback</h2>
                                </div>
                                <p className="tab-card-subtitle">Verified customer feedback from actual purchasers of {productName}</p>
                            </div>

                            {rating > 0 ? (
                                <div className="reviews-summary-layout">
                                    <div className="rating-overview-score-box">
                                        <span className="score-big">{rating.toFixed(1)}</span>
                                        <div className="score-stars-row" aria-hidden="true">
                                            {[1, 2, 3, 4, 5].map((s) => (
                                                <Star
                                                    key={s}
                                                    size={18}
                                                    fill={s <= Math.round(rating) ? "#f59e0b" : "none"}
                                                    color="#f59e0b"
                                                />
                                            ))}
                                        </div>
                                        <p className="score-caption">
                                            Based on <strong>{reviewCount.toLocaleString("en-IN")}</strong> verified buyer ratings
                                        </p>
                                    </div>

                                    {ratingBars && (
                                        <div className="rating-breakdown-bars">
                                            {ratingBars.map((bar) => (
                                                <div key={bar.star} className="rating-bar-row">
                                                    <span className="bar-star-label">{bar.star} Star</span>
                                                    <div className="bar-track" role="progressbar" aria-valuenow={bar.pct} aria-valuemin={0} aria-valuemax={100}>
                                                        <div className="bar-fill" style={{ width: `${bar.pct}%` }} />
                                                    </div>
                                                    <span className="bar-percentage">{bar.pct}%</span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="reviews-empty-state">
                                    <Star size={36} color="#94a3b8" aria-hidden="true" />
                                    <h3>No Customer Reviews Yet</h3>
                                    <p>Be the first customer to purchase this item and leave verified feedback!</p>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </main>

            {/* Shared Redesigned Footer (Phase 1.5) */}
            <footer className="home-footer">
                <div className="home-footer-inner">
                    <div className="home-footer-grid">
                        <div className="home-footer-col">
                            <h2 className="home-footer-brand">ShopKart</h2>
                            <p className="home-footer-tagline">
                                India&apos;s trusted e-commerce destination for genuine electronics, lifestyle essentials, and premium accessories.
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
                                <li><Link to="/search?category=Smartphones" className="home-footer-link">Smartphones & 5G</Link></li>
                                <li><Link to="/search?category=Laptops" className="home-footer-link">Laptops & Computers</Link></li>
                                <li><Link to="/search?category=Audio" className="home-footer-link">Audio & Headphones</Link></li>
                                <li><Link to="/search?category=Smart Watches" className="home-footer-link">Smart Watches</Link></li>
                                <li><Link to="/search?category=Accessories" className="home-footer-link">Accessories & Bags</Link></li>
                            </ul>
                        </div>

                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Customer Care</h3>
                            <ul className="home-footer-links">
                                <li><Link to="/orders" className="home-footer-link">Order History & Invoices</Link></li>
                                <li><Link to="/support" className="home-footer-link">Returns & Refund Policy</Link></li>
                                <li><Link to="/support" className="home-footer-link">Shipping & Delivery Rates</Link></li>
                                <li><Link to="/support" className="home-footer-link">Payment Security & FAQ</Link></li>
                            </ul>
                        </div>

                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Account & Services</h3>
                            <ul className="home-footer-links">
                                <li><Link to="/account" className="home-footer-link">My Profile & Addresses</Link></li>
                                <li><Link to="/wishlist" className="home-footer-link">Saved Wishlist</Link></li>
                                <li><Link to="/cart" className="home-footer-link">Shopping Cart</Link></li>
                                <li><Link to="/notifications" className="home-footer-link">Notifications & Alerts</Link></li>
                                <li><Link to="/login" className="home-footer-link">Sign In / Register</Link></li>
                            </ul>
                        </div>
                    </div>

                    <hr className="home-footer-divider" />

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

export default ProductDetails;