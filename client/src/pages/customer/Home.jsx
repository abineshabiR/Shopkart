import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    Truck,
    ShieldCheck,
    CheckCircle2,
    ArrowRight,
    Headphones,
    Smartphone,
    Laptop,
    Watch,
    Tag,
    Lock,
    RotateCcw,
    Sparkles,
    ChevronUp,
} from "lucide-react";

import { getProducts, getCachedProducts } from "../../api/products";
import {
    getCustomerCart,
    saveCustomerCart,
    getCustomerWishlist,
    saveCustomerWishlist,
} from "../../utils/userStorage";
import { showToast } from "../../components/common/Toast";
import CustomerHeader from "./CustomerHeader";
import ProductCard from "../../components/customer/ProductCard";

import "./Home_Notification_Badge.css";
import "./HeroBanner.css";
import "./HomeCategories.css";
import "./HomeProducts.css";
import "./HomeFooter.css";

const HERO_SPOTLIGHTS = [
    {
        id: "audio",
        tabLabel: "01 Audio",
        category: "High-Fidelity Audio Series",
        title: "Flagship Wireless ANC Headphones",
        specs: "Active Noise Cancellation • 40h Battery • Studio Hi-Res Audio",
        pricePrefix: "From",
        price: "₹1,499",
        image: "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=800&q=80",
        alt: "ShopKart Flagship Wireless Noise-Cancelling Headphones",
        link: "/search?category=Audio",
        badge: "Curated Flagship",
    },
    {
        id: "laptops",
        tabLabel: "02 Computing",
        category: "Ultrabooks & Precision PCs",
        title: "Next-Gen Performance Laptops",
        specs: "High-Speed Silicons • 2.8K Vivid Display • All-Day Battery",
        pricePrefix: "Starting at",
        price: "₹34,990",
        image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=800&q=80",
        alt: "ShopKart Precision Performance Laptop",
        link: "/search?category=Laptops",
        badge: "Pro Series",
    },
    {
        id: "smartphones",
        tabLabel: "03 5G Mobiles",
        category: "Next-Gen 5G Handsets",
        title: "Flagship 5G Camera Smartphones",
        specs: "Ultra-Fast 5G • Studio Triple Camera • 120Hz Fluid OLED",
        pricePrefix: "From",
        price: "₹14,999",
        image: "https://images.unsplash.com/photo-1567581935884-3349723552ca?auto=format&fit=crop&w=800&q=80",
        alt: "ShopKart Verified 5G Smartphone",
        link: "/search?category=Smartphones",
        badge: "Verified Release",
    },
];

const HOMEPAGE_CATEGORIES = [
    {
        id: "smartphones",
        name: "Smartphones",
        label: "Smartphones & 5G",
        description: "Latest 5G mobiles, flagships & camera phones",
        categoryQuery: "Smartphones",
        image: "https://images.unsplash.com/photo-1567581935884-3349723552ca?auto=format&fit=crop&w=600&q=80",
        count: "70+ Items"
    },
    {
        id: "laptops",
        name: "Laptops",
        label: "Laptops & PCs",
        description: "Ultrabooks, performance & gaming laptops",
        categoryQuery: "Laptops",
        image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=600&q=80",
        count: "60+ Items"
    },
    {
        id: "headphones",
        name: "Headphones",
        label: "Audio & Headphones",
        description: "Wireless earbuds, ANC & studio sound",
        categoryQuery: "Headphones",
        image: "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=600&q=80",
        count: "65+ Items"
    },
    {
        id: "smart-watches",
        name: "Smart Watches",
        label: "Smart Watches",
        description: "Fitness trackers & premium smart wearables",
        categoryQuery: "Smart Watches",
        image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80",
        count: "60+ Items"
    },
    {
        id: "fashion",
        name: "Fashion",
        label: "Fashion & Apparel",
        description: "Trending clothing, casual & formal wear",
        categoryQuery: "Fashion",
        image: "https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=600&q=80",
        count: "60+ Items"
    },
    {
        id: "shoes",
        name: "Shoes",
        label: "Footwear & Shoes",
        description: "Sneakers, running shoes & casual footwear",
        categoryQuery: "Shoes",
        image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=600&q=80",
        count: "60+ Items"
    },
    {
        id: "home-appliances",
        name: "Home Appliances",
        label: "Home & Appliances",
        description: "Smart home, kitchen appliances & essentials",
        categoryQuery: "Home Appliances",
        image: "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=600&q=80",
        count: "50+ Items"
    },
    {
        id: "accessories",
        name: "Accessories",
        label: "Accessories & Bags",
        description: "Backpacks, everyday cases & tech accessories",
        categoryQuery: "Accessories",
        image: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=600&q=80",
        count: "15+ Items"
    }
];

function Home() {
    const navigate = useNavigate();

    // Hero Spotlight state
    const [activeSpotlightIdx, setActiveSpotlightIdx] = useState(0);
    const activeSpotlight = HERO_SPOTLIGHTS[activeSpotlightIdx];

    // Products State
    const [products, setProducts] = useState(() => getCachedProducts() || []);
    const [loadingProducts, setLoadingProducts] = useState(() => !getCachedProducts());
    const [productsError, setProductsError] = useState(null);
    const [wishlistItems, setWishlistItems] = useState(() => {
        try {
            return getCustomerWishlist();
        } catch {
            return [];
        }
    });

    // Fetch live products from MongoDB API (with manual retry support)
    const loadHomeProducts = async (force = false) => {
        try {
            if (!getCachedProducts() || force) {
                setLoadingProducts(true);
            }
            setProductsError(null);
            const items = await getProducts(force);
            setProducts(Array.isArray(items) ? items : []);
        } catch (err) {
            console.error("Unable to load homepage products:", err);
            setProductsError("Unable to load featured products. Please check your connection.");
        } finally {
            setLoadingProducts(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadHomeProducts(false);
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    // Sync wishlist state across customer pages
    useEffect(() => {
        const syncWishlist = () => {
            try {
                const saved = getCustomerWishlist();
                setWishlistItems(Array.isArray(saved) ? saved : []);
            } catch {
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

    // Featured products memo: select 8 top-rated diverse products from live MongoDB catalogue
    const featuredProducts = useMemo(() => {
        if (!products || products.length === 0) return [];
        const categoriesSeen = {};
        const diverse = [];
        const rest = [];
        const sorted = [...products]
            .filter((p) => (Number(p.stock) || 0) > 0)
            .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));

        for (const p of sorted) {
            const cat = p.category || "General";
            if (!categoriesSeen[cat] || categoriesSeen[cat] < 2) {
                categoriesSeen[cat] = (categoriesSeen[cat] || 0) + 1;
                diverse.push(p);
            } else {
                rest.push(p);
            }
            if (diverse.length >= 8) break;
        }

        if (diverse.length < 8) {
            diverse.push(...rest.slice(0, 8 - diverse.length));
        }

        return diverse.slice(0, 8);
    }, [products]);

    // Product helpers
    const getProductId = (product) => {
        return product.id || product.productId || product._id;
    };

    const isWishlisted = (product) => {
        const productId = getProductId(product);
        return wishlistItems.some(
            (item) => String(item.id || item.productId || item._id) === String(productId)
        );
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
        window.dispatchEvent(new Event("shopkartWishlistChanged"));
    };

    const addToCart = (product) => {
        const productId = getProductId(product);

        if (product.options && Object.keys(product.options).length > 0) {
            navigate(`/product/${productId}`);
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
        } catch {
            // ignore storage errors
        }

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

    return (
        <div className="home-page">

            {/* =================================================
                HEADER
            ================================================= */}
            <CustomerHeader active="home" />

            {/* =================================================
                HERO SECTION
            ================================================= */}
            <main>
                <section className="hero-section" aria-label="Featured Shopping Promotion">
                    <div className="hero-container">
                        <div className="hero-content">
                            <div className="hero-tag">
                                <span className="hero-tag-accent" aria-hidden="true" />
                                <span>Curated Flagship Tech &bull; 2026 Collection</span>
                            </div>

                            <h1 className="hero-headline">
                                Engineered for Performance.
                                <span className="hero-headline-highlight">
                                    Curated for Everyday Living.
                                </span>
                            </h1>

                            <p className="hero-description">
                                Discover authentic flagship computing, studio-grade wireless audio, and cutting-edge 5G smartphones with verified manufacturer warranties and nationwide 7-day hassle-free replacement.
                            </p>

                            <div className="hero-buttons">
                                <Link to="/search" className="hero-btn-primary" id="hero-cta-shop-now">
                                    <span>Explore Collection</span>
                                    <ArrowRight size={16} />
                                </Link>
                                <a href="#categories" className="hero-btn-secondary" id="hero-cta-categories">
                                    Browse Categories
                                </a>
                            </div>

                            {/* Trust value propositions strip */}
                            <div className="hero-trust-bar">
                                <div className="hero-trust-item">
                                    <Truck size={16} />
                                    <span>Free Express Delivery Over ₹499</span>
                                </div>
                                <div className="hero-trust-item">
                                    <ShieldCheck size={16} />
                                    <span>7-Day Easy Returns Guarantee</span>
                                </div>
                                <div className="hero-trust-item">
                                    <CheckCircle2 size={16} />
                                    <span>100% Verified Authentic</span>
                                </div>
                            </div>

                            {/* Popular Category Shortcuts */}
                            <div className="hero-quick-tags">
                                <span className="hero-quick-tags-label">Quick Links:</span>

                                <button
                                    type="button"
                                    className="hero-tag-chip"
                                    onClick={() => navigate("/search?category=Audio")}
                                >
                                    <Headphones size={13} /> Audio
                                </button>

                                <button
                                    type="button"
                                    className="hero-tag-chip"
                                    onClick={() => navigate("/search?category=Smartphones")}
                                >
                                    <Smartphone size={13} /> Mobiles
                                </button>

                                <button
                                    type="button"
                                    className="hero-tag-chip"
                                    onClick={() => navigate("/search?category=Laptops")}
                                >
                                    <Laptop size={13} /> Laptops
                                </button>

                                <button
                                    type="button"
                                    className="hero-tag-chip"
                                    onClick={() => navigate("/search?category=Smart%20Watches")}
                                >
                                    <Watch size={13} /> Watches
                                </button>
                            </div>
                        </div>

                        {/* Integrated Editorial Showcase Frame */}
                        <div className="hero-showcase-container">
                            <div className="hero-showcase-card">
                                {/* Spotlight Switcher Tabs */}
                                <div className="showcase-tabs" role="tablist" aria-label="Spotlight collections">
                                    {HERO_SPOTLIGHTS.map((item, idx) => (
                                        <button
                                            key={item.id}
                                            type="button"
                                            role="tab"
                                            aria-selected={activeSpotlightIdx === idx}
                                            className={`showcase-tab-btn ${activeSpotlightIdx === idx ? "active" : ""}`}
                                            onClick={() => setActiveSpotlightIdx(idx)}
                                        >
                                            {item.tabLabel}
                                        </button>
                                    ))}
                                </div>

                                <div className="showcase-card-header">
                                    <span className="showcase-badge">
                                        <Tag size={12} /> {activeSpotlight.badge}
                                    </span>
                                    <span className="showcase-status">
                                        <span className="status-live-dot" aria-hidden="true" />
                                        In Stock &bull; Ready to Dispatch
                                    </span>
                                </div>

                                <div className="showcase-image-wrapper">
                                    <img
                                        src={activeSpotlight.image}
                                        alt={activeSpotlight.alt}
                                        className="showcase-product-img"
                                        loading="eager"
                                    />
                                    <span className="showcase-category-pill">
                                        {activeSpotlight.category}
                                    </span>
                                </div>

                                <div className="showcase-card-footer">
                                    <div className="showcase-product-info">
                                        <span className="showcase-product-title">
                                            {activeSpotlight.title}
                                        </span>
                                        <span className="showcase-product-specs">
                                            {activeSpotlight.specs}
                                        </span>
                                        <span className="showcase-product-price">
                                            {activeSpotlight.pricePrefix} <strong>{activeSpotlight.price}</strong>
                                        </span>
                                    </div>
                                    <Link
                                        to={activeSpotlight.link}
                                        className="showcase-action-btn"
                                        id="hero-showcase-btn"
                                    >
                                        <span>View Deals</span>
                                        <ArrowRight size={13} />
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                {/* =================================================
                    CATEGORIES
                ================================================= */}
                <section
                    className="home-categories-section"
                    id="categories"
                    aria-label="Shop by Category"
                >
                    <div className="home-categories-container">
                        <div className="home-categories-header">
                            <div className="home-categories-title-wrap">
                                <span className="home-categories-badge">
                                    <Tag size={12} /> Curated Collections
                                </span>
                                <h2 className="home-categories-title">
                                    Shop by Category
                                </h2>
                                <p className="home-categories-subtitle">
                                    Browse popular categories and explore verified products
                                </p>
                            </div>

                            <Link
                                to="/search"
                                className="home-categories-view-all"
                                id="categories-view-all-link"
                            >
                                <span>Browse All Products</span>
                                <ArrowRight size={14} />
                            </Link>
                        </div>

                        <div className="home-categories-grid">
                            {HOMEPAGE_CATEGORIES.map((category) => (
                                <Link
                                    key={category.id}
                                    to={`/search?category=${encodeURIComponent(category.categoryQuery)}`}
                                    className="home-category-card"
                                    id={`category-card-${category.id}`}
                                    aria-label={`Shop ${category.label}`}
                                >
                                    <div className="home-category-image-wrap">
                                        <img
                                            src={category.image}
                                            alt={category.label}
                                            className="home-category-image"
                                            loading="lazy"
                                        />
                                    </div>

                                    <div className="home-category-content">
                                        <div className="home-category-meta-top">
                                            <h3 className="home-category-title">
                                                {category.label}
                                            </h3>
                                            <span className="home-category-count">
                                                {category.count}
                                            </span>
                                        </div>

                                        <p className="home-category-desc">
                                            {category.description}
                                        </p>

                                        <div className="home-category-footer">
                                            <span>Explore</span>
                                            <ArrowRight size={13} />
                                        </div>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>

                {/* =================================================
                    FEATURED PRODUCTS
                ================================================= */}
                <section
                    className="home-products-section"
                    id="products"
                    aria-label="Featured Products"
                >
                    <div className="home-products-container">
                        <div className="home-products-header">
                            <div className="home-products-title-wrap">
                                <span className="home-products-badge">
                                    <Sparkles size={12} /> Curated Picks
                                </span>
                                <h2 className="home-products-title">
                                    Featured Products
                                </h2>
                                <p className="home-products-subtitle">
                                    Explore top-rated picks and customer favourites
                                </p>
                            </div>

                            <Link
                                to="/search"
                                className="home-products-view-all"
                                id="featured-products-view-all"
                            >
                                <span>View All 690+ Products</span>
                                <ArrowRight size={14} />
                            </Link>
                        </div>

                        {loadingProducts && featuredProducts.length === 0 ? (
                            <div className="home-products-state-box">
                                <h3>Loading Products...</h3>
                                <p>Retrieving top-rated products from the ShopKart catalogue.</p>
                            </div>
                        ) : productsError && featuredProducts.length === 0 ? (
                            <div className="home-products-state-box">
                                <h3>Unable to Load Products</h3>
                                <p>{productsError}</p>
                                <button
                                    type="button"
                                    className="home-button"
                                    onClick={() => loadHomeProducts(true)}
                                >
                                    Retry Loading Products
                                </button>
                            </div>
                        ) : featuredProducts.length === 0 ? (
                            <div className="home-products-state-box">
                                <h3>No Products Available</h3>
                                <p>Check back shortly for updated product listings.</p>
                                <Link to="/search" className="home-button">
                                    Search Products
                                </Link>
                            </div>
                        ) : (
                            <div className="home-products-grid">
                                {featuredProducts.map((product) => (
                                    <ProductCard
                                        key={getProductId(product)}
                                        product={product}
                                        isWishlisted={isWishlisted(product)}
                                        onToggleWishlist={toggleWishlist}
                                        onAddToCart={addToCart}
                                        onBuyNow={handleBuyNow}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                </section>

                {/* =================================================
                    SERVICES
                ================================================= */}
                <section className="home-services-container" aria-label="ShopKart Commitments">
                    <div className="home-services-grid">
                        <div className="home-service-card">
                            <div className="home-service-icon">
                                <Truck size={20} />
                            </div>
                            <div className="home-service-info">
                                <h3>Fast Delivery</h3>
                                <p>Free express delivery over ₹499</p>
                            </div>
                        </div>

                        <div className="home-service-card">
                            <div className="home-service-icon">
                                <Lock size={20} />
                            </div>
                            <div className="home-service-info">
                                <h3>Secure Payment</h3>
                                <p>100% encrypted UPI &amp; card checkout</p>
                            </div>
                        </div>

                        <div className="home-service-card">
                            <div className="home-service-icon">
                                <RotateCcw size={20} />
                            </div>
                            <div className="home-service-info">
                                <h3>Easy Returns</h3>
                                <p>7-day hassle-free replacement</p>
                            </div>
                        </div>

                        <Link
                            to="/support"
                            className="home-service-card"
                            id="home-service-support-card"
                        >
                            <div className="home-service-icon">
                                <Headphones size={20} />
                            </div>
                            <div className="home-service-info">
                                <h3>Customer Support</h3>
                                <p>Live chat &amp; order assistance 24/7</p>
                            </div>
                        </Link>
                    </div>
                </section>

            </main>

            {/* =================================================
                HOMEPAGE FOOTER (PHASE 1.5 REDESIGN)
            ================================================= */}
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
                                <li>
                                    <Link to="/search/filters" className="home-footer-link">
                                        Advanced Search Filter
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
                                <li>
                                    <Link to="/support" className="home-footer-link">
                                        Payment Security & FAQ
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

export default Home;