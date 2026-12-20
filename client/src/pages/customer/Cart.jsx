import {
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    Link,
    useNavigate,
} from "react-router-dom";

import {
    ShoppingCart,
    Trash2,
    Plus,
    Minus,
    ArrowRight,
    ArrowLeft,
    Heart,
    ShieldCheck,
    Lock,
    RotateCcw,
    Truck,
    Sparkles,
    AlertTriangle,
    CheckCircle2,
    Star,
    ShoppingBag,
} from "lucide-react";

import { getProductImage } from "../../utils/customerProductImages";
import { getProducts } from "../../api/products";
import {
    getCustomerCart,
    saveCustomerCart,
    getCustomerWishlist,
    saveCustomerWishlist,
    getItemKey,
} from "../../utils/userStorage";
import CustomerHeader from "./CustomerHeader";

import "./Cart.css";
import "./HomeFooter.css";

function Cart() {
    const navigate = useNavigate();

    const [cart, setCart] = useState([]);
    const [isClearModalOpen, setIsClearModalOpen] = useState(false);
    const [toast, setToast] = useState({ show: false, message: "", type: "info" });

    const showToast = (message, type = "info") => {
        setToast({ show: true, message, type });
        setTimeout(() => {
            setToast((prev) => ({ ...prev, show: false }));
        }, 3000);
    };

    // Generate unique key for distinct variants
    const getCartItemKey = (item) => {
        if (item.cartItemKey) return item.cartItemKey;
        return getItemKey(item);
    };

    // =========================================================
    // LOAD CART & NOTIFICATIONS
    // =========================================================

    const loadCart = async () => {
        try {
            const savedCart = getCustomerCart();
            const safeCart = Array.isArray(savedCart) ? savedCart : [];
            setCart(safeCart);

            // Synchronize price and stock with live catalog
            const products = await getProducts(true);
            if (Array.isArray(products) && products.length > 0) {
                const productMap = new Map();
                products.forEach((p) => {
                    [p?.id, p?.productId, p?._id, p?.sku]
                        .filter((v) => v !== undefined && v !== null && v !== "")
                        .forEach((v) => productMap.set(String(v), p));
                });

                let changed = false;
                const updatedCart = safeCart.map((item) => {
                    const identifiers = [item?.id, item?.productId, item?._id, item?.sku]
                        .filter((v) => v !== undefined && v !== null && v !== "")
                        .map(String);
                    const currentProduct = identifiers.map((id) => productMap.get(id)).find(Boolean);
                    if (!currentProduct) {
                        if (item.stock !== 0 || !item.unavailable) {
                            changed = true;
                            return {
                                ...item,
                                stock: 0,
                                unavailable: true,
                            };
                        }
                        return item;
                    }

                    let livePrice = Number(currentProduct.discountPrice ?? currentProduct.price ?? item.price ?? 0);
                    let liveStock = typeof currentProduct.stock === "object" && currentProduct.stock !== null
                        ? Number(currentProduct.stock.quantity ?? currentProduct.stock.count ?? 0)
                        : Number(currentProduct.stock ?? 0);
                    if (currentProduct.inStock === false || currentProduct.availability === "Out of stock") {
                        liveStock = 0;
                    }

                    // Variant check
                    if (Array.isArray(currentProduct.variants) && currentProduct.variants.length > 0) {
                        const targetVarId = item.selectedVariantId || item.variantId;
                        const targetSku = item.selectedVariantSku || item.sku;
                        const targetColor = item.selectedColor || item.color;
                        const targetStorage = item.selectedStorage || item.storage;

                        let matchedVar = null;
                        if (targetVarId) {
                            matchedVar = currentProduct.variants.find((v) => String(v.variantId || v.sku) === String(targetVarId));
                        }
                        if (!matchedVar && targetSku) {
                            matchedVar = currentProduct.variants.find((v) => String(v.sku) === String(targetSku));
                        }
                        if (!matchedVar && (targetColor || targetStorage)) {
                            matchedVar = currentProduct.variants.find((v) => {
                                const cMatch = !targetColor || !v.color || String(v.color).toLowerCase() === String(targetColor).toLowerCase();
                                const sMatch = !targetStorage || !v.storage || String(v.storage).toLowerCase() === String(targetStorage).toLowerCase();
                                return cMatch && sMatch;
                            });
                        }

                        if (matchedVar) {
                            livePrice = Number(matchedVar.price || livePrice);
                            liveStock = Number(matchedVar.stock !== undefined ? matchedVar.stock : liveStock);
                        }
                    }

                    if (item.price !== livePrice || item.stock !== liveStock || item.unavailable) {
                        changed = true;
                        return {
                            ...item,
                            price: livePrice,
                            stock: liveStock,
                            unavailable: false,
                        };
                    }
                    return item;
                });

                if (changed) {
                    setCart(updatedCart);
                    saveCustomerCart(updatedCart);
                }
            }
        } catch {
            setCart([]);
        }
    };

    useEffect(() => {
        loadCart();

        const handleCartChange = () => {
            loadCart();
        };

        window.addEventListener("shopkartCartChanged", handleCartChange);
        window.addEventListener("shopkartAuthChanged", handleCartChange);
        window.addEventListener("shopkart-products-updated", handleCartChange);
        window.addEventListener("storage", handleCartChange);

        return () => {
            window.removeEventListener("shopkartCartChanged", handleCartChange);
            window.removeEventListener("shopkartAuthChanged", handleCartChange);
            window.removeEventListener("shopkart-products-updated", handleCartChange);
            window.removeEventListener("storage", handleCartChange);
        };
    }, []);

    // =========================================================
    // SAVE CART
    // =========================================================

    const saveCart = (updatedCart) => {
        setCart(updatedCart);
        saveCustomerCart(updatedCart);
        window.dispatchEvent(new Event("shopkartCartChanged"));
    };

    // =========================================================
    // REMOVE ITEM
    // =========================================================

    const removeFromCart = (cartItemKey, itemName) => {
        const updatedCart = cart.filter(
            (item) => getCartItemKey(item) !== cartItemKey
        );
        saveCart(updatedCart);
        showToast(
            itemName ? `Removed "${itemName}" from your cart` : "Item removed from cart",
            "info"
        );
    };

    // =========================================================
    // MOVE TO WISHLIST
    // =========================================================

    const moveToWishlist = (product) => {
        try {
            const wishlist = getCustomerWishlist();
            const productKey = getItemKey(product);
            const productId = String(product.id || product.productId || product._id || "");

            const alreadyExists = wishlist.some(
                (item) => getItemKey(item) === productKey || String(item.id || item.productId || item._id || "") === productId
            );

            if (!alreadyExists) {
                wishlist.push({
                    ...product,
                    id: productId,
                    wishlistPriceAtSave: Number(product.price || 0),
                    addedAt: new Date().toISOString(),
                });
                saveCustomerWishlist(wishlist);
                window.dispatchEvent(new Event("shopkartWishlistChanged"));
            }

            // Remove from cart
            const updatedCart = cart.filter(
                (item) => getCartItemKey(item) !== getCartItemKey(product)
            );
            saveCart(updatedCart);

            showToast(
                `Moved "${product.name || "Product"}" to your wishlist`,
                "success"
            );
        } catch {
            showToast("Failed to move product to wishlist", "error");
        }
    };

    // =========================================================
    // CLEAR CART
    // =========================================================

    const confirmClearCart = () => {
        saveCart([]);
        setIsClearModalOpen(false);
        showToast("Shopping cart cleared", "info");
    };

    // =========================================================
    // QUANTITY ADJUSTMENTS
    // =========================================================

    const increaseQuantity = (cartItemKey) => {
        const updatedCart = cart.map((item) => {
            if (getCartItemKey(item) !== cartItemKey) {
                return item;
            }

            const currentQuantity = Number(item.quantity) || 1;
            const rawStockVal = item.stock ?? item.maxQuantity;
            const stock = rawStockVal !== undefined && rawStockVal !== null && rawStockVal !== "" ? Number(rawStockVal) : 999999;

            if (currentQuantity >= stock) {
                showToast(`Maximum available stock (${stock}) reached`, "error");
                return item;
            }

            return {
                ...item,
                quantity: currentQuantity + 1,
            };
        });

        saveCart(updatedCart);
    };

    const decreaseQuantity = (cartItemKey) => {
        const updatedCart = cart.map((item) => {
            if (getCartItemKey(item) !== cartItemKey) {
                return item;
            }

            const currentQuantity = Number(item.quantity) || 1;

            if (currentQuantity <= 1) {
                return item;
            }

            return {
                ...item,
                quantity: currentQuantity - 1,
            };
        });

        saveCart(updatedCart);
    };

    // =========================================================
    // CALCULATIONS & PRICING
    // =========================================================

    const totalItems = useMemo(() => {
        return cart.reduce(
            (total, product) => total + Number(product.quantity || 1),
            0
        );
    }, [cart]);

    const subtotal = useMemo(() => {
        return cart.reduce(
            (total, product) =>
                total + Number(product.price || 0) * Number(product.quantity || 1),
            0
        );
    }, [cart]);

    const mrpTotal = useMemo(() => {
        return cart.reduce((total, product) => {
            const rawMrp = Number(product.oldPrice || product.mrp);
            const unitPrice = Number(product.price || 0);
            const effectiveMrp = rawMrp && rawMrp > unitPrice ? rawMrp : unitPrice;
            return total + effectiveMrp * Number(product.quantity || 1);
        }, 0);
    }, [cart]);

    const totalSavings = useMemo(() => {
        return mrpTotal > subtotal ? mrpTotal - subtotal : 0;
    }, [mrpTotal, subtotal]);

    const deliveryCharge = 0; // Standard free delivery
    const totalAmount = subtotal + deliveryCharge;

    // =========================================================
    // CHECKOUT NAVIGATION
    // =========================================================

    const goToCheckout = () => {
        if (cart.length === 0) {
            showToast("Your cart is empty. Add products to continue.", "error");
            return;
        }

        const outOfStockItem = cart.find((item) => Number(item.stock ?? 999999) <= 0);
        if (outOfStockItem) {
            showToast(`"${outOfStockItem.name || 'An item'}" is currently out of stock. Please remove it to proceed.`, "error");
            return;
        }

        const overStockItem = cart.find((item) => Number(item.quantity || 1) > Number(item.stock ?? 999999));
        if (overStockItem) {
            showToast(`Quantity for "${overStockItem.name || 'an item'}" exceeds available stock (${overStockItem.stock}). Please adjust quantity.`, "error");
            return;
        }

        const token = localStorage.getItem("shopkartToken");
        const isLoggedIn = localStorage.getItem("shopkartLoggedIn") === "true";

        try {
            sessionStorage.removeItem("shopkart_buynow_checkout");
        } catch {}

        if (!token || !isLoggedIn) {
            navigate("/login", { state: { from: "/checkout", checkoutMode: "cart" } });
            return;
        }

        navigate("/checkout", { state: { checkoutMode: "cart" } });
    };

    // =========================================================
    // EMPTY CART VIEW
    // =========================================================

    if (cart.length === 0) {
        return (
            <div className="cart-page">
                <CustomerHeader active="cart" />

                <main className="cart-page-container">
                    <div className="cart-header-row">
                        <div className="cart-header-title-group">
                            <div className="cart-header-icon-badge">
                                <ShoppingCart size={22} aria-hidden="true" />
                            </div>
                            <div className="cart-header-text">
                                <h1>
                                    Shopping Cart
                                    <span className="cart-item-count-chip">0 items</span>
                                </h1>
                                <p>Review your selected products before checkout</p>
                            </div>
                        </div>
                    </div>

                    <div className="cart-empty-wrapper">
                        <div className="cart-empty-icon-circle">
                            <ShoppingCart size={36} aria-hidden="true" />
                        </div>
                        <h2>Your Shopping Cart is Empty</h2>
                        <p>
                            Looks like you haven&apos;t added any items yet. Explore our genuine
                            electronics, exclusive deals, and premium lifestyle essentials.
                        </p>

                        <div className="cart-empty-actions-row">
                            <Link to="/home" className="cart-empty-shop-btn">
                                <ShoppingBag size={18} aria-hidden="true" />
                                Start Shopping
                            </Link>
                            <Link to="/wishlist" className="cart-empty-wishlist-btn">
                                <Heart size={18} aria-hidden="true" />
                                View Saved Wishlist
                            </Link>
                        </div>

                        <div className="cart-empty-categories-group">
                            <h4>Popular Categories</h4>
                            <div className="cart-empty-category-chips">
                                <Link to="/search?category=Smartphones" className="cart-empty-category-chip">
                                    Smartphones
                                </Link>
                                <Link to="/search?category=Laptops" className="cart-empty-category-chip">
                                    Laptops
                                </Link>
                                <Link to="/search?category=Audio" className="cart-empty-category-chip">
                                    Audio & Headphones
                                </Link>
                                <Link to="/search?category=Smart Watches" className="cart-empty-category-chip">
                                    Smart Watches
                                </Link>
                                <Link to="/search?category=Accessories" className="cart-empty-category-chip">
                                    Accessories
                                </Link>
                            </div>
                        </div>
                    </div>
                </main>

                <CartFooter />

                {/* Toast Notification */}
                {toast.show && (
                    <div className={`cart-toast cart-toast-${toast.type}`} role="status">
                        <CheckCircle2 size={16} aria-hidden="true" />
                        <span>{toast.message}</span>
                    </div>
                )}
            </div>
        );
    }

    // =========================================================
    // ACTIVE CART VIEW
    // =========================================================

    return (
        <div className="cart-page">
            <CustomerHeader active="cart" />

            <main className="cart-page-container">
                {/* Header Row */}
                <div className="cart-header-row">
                    <div className="cart-header-title-group">
                        <div className="cart-header-icon-badge">
                            <ShoppingCart size={22} aria-hidden="true" />
                        </div>
                        <div className="cart-header-text">
                            <h1>
                                Shopping Cart
                                <span className="cart-item-count-chip">
                                    {totalItems} {totalItems === 1 ? "item" : "items"}
                                </span>
                            </h1>
                            <p>Review items, adjust quantities, and proceed to secure checkout</p>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="cart-clear-all-btn"
                        onClick={() => setIsClearModalOpen(true)}
                        aria-label="Clear all items from shopping cart"
                    >
                        <Trash2 size={15} aria-hidden="true" />
                        Clear Cart
                    </button>
                </div>

                {/* Free Delivery Banner */}
                <div className="cart-free-delivery-banner">
                    <Truck size={20} aria-hidden="true" />
                    <span>
                        <strong>Congratulations!</strong> Your order qualifies for{" "}
                        <strong>FREE Standard Delivery</strong> across India.
                    </span>
                </div>

                {/* Main 2-Column Grid */}
                <div className="cart-main-grid">
                    {/* Left Column: Cart Items List */}
                    <section className="cart-items-wrapper" aria-label="Shopping cart products">
                        {cart.map((product) => {
                            const itemKey = getCartItemKey(product);
                            const quantity = Number(product.quantity) || 1;
                            const unitPrice = Number(product.price) || 0;
                            const rawMrp = Number(product.oldPrice || product.mrp);
                            const hasOldPrice = rawMrp && rawMrp > unitPrice;
                            const discountPct = hasOldPrice
                                ? Math.round(((rawMrp - unitPrice) / rawMrp) * 100)
                                : 0;
                            const itemTotal = unitPrice * quantity;
                            const rawStockVal = product.stock ?? product.maxQuantity;
                            const stock = rawStockVal !== undefined && rawStockVal !== null && rawStockVal !== "" ? Number(rawStockVal) : 999999;
                            const isLowStock = stock > 0 && stock <= 5;
                            const isOutOfStock = stock <= 0;

                            const productId = product.id || product.productId || product._id;
                            const imageUrl = getProductImage(product);

                            return (
                                <article className="cart-item-card" key={itemKey}>
                                    {/* Product Thumbnail */}
                                    <Link
                                        to={`/product/${productId}`}
                                        className="cart-item-image-col"
                                        aria-label={`View ${product.name || "product"} details`}
                                    >
                                        {imageUrl ? (
                                            <img
                                                src={imageUrl}
                                                alt={product.name || "Product"}
                                                loading="lazy"
                                                onError={(e) => {
                                                    e.currentTarget.onerror = null;
                                                    e.currentTarget.src =
                                                        "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=400&q=80";
                                                }}
                                            />
                                        ) : (
                                            <div className="cart-item-image-placeholder">
                                                <ShoppingBag size={28} />
                                                <span>ShopKart</span>
                                            </div>
                                        )}
                                    </Link>

                                    {/* Product Info & Controls */}
                                    <div className="cart-item-info-col">
                                        {product.category && (
                                            <span className="cart-item-category-tag">
                                                {product.category}
                                            </span>
                                        )}

                                        <Link
                                            to={`/product/${productId}`}
                                            className="cart-item-title"
                                        >
                                            {product.name || "ShopKart Product"}
                                        </Link>

                                        {/* Optional Rating */}
                                        {product.rating && (
                                            <div className="cart-item-rating-row">
                                                <span className="cart-item-rating-pill">
                                                    <Star size={11} aria-hidden="true" />
                                                    {product.rating}
                                                </span>
                                                {product.reviews ? (
                                                    <span className="cart-item-review-count">
                                                        ({product.reviews} reviews)
                                                    </span>
                                                ) : null}
                                            </div>
                                        )}

                                        {/* Variant Chips */}
                                        {(product.selectedColor ||
                                            product.selectedStorage ||
                                            (product.selectedOptions &&
                                                Object.keys(product.selectedOptions).length > 0)) && (
                                            <div className="cart-item-variants-wrap">
                                                {product.selectedColor && (
                                                    <span className="cart-item-variant-chip">
                                                        Color: <strong>{product.selectedColor}</strong>
                                                    </span>
                                                )}
                                                {product.selectedStorage && (
                                                    <span className="cart-item-variant-chip">
                                                        Storage: <strong>{product.selectedStorage}</strong>
                                                    </span>
                                                )}
                                                {product.selectedOptions &&
                                                    Object.entries(product.selectedOptions).map(
                                                        ([key, val]) => (
                                                            <span
                                                                className="cart-item-variant-chip"
                                                                key={key}
                                                            >
                                                                {key}: <strong>{val}</strong>
                                                            </span>
                                                        )
                                                    )}
                                            </div>
                                        )}

                                        {/* Protection / Warranty Plan */}
                                        {product.selectedPlan && (
                                            <div className="cart-item-protection-chip">
                                                <ShieldCheck size={13} aria-hidden="true" />
                                                <span>
                                                    {product.selectedPlan.name} (+₹
                                                    {Number(
                                                        product.selectedPlan.price || 0
                                                    ).toLocaleString("en-IN")}
                                                    )
                                                </span>
                                            </div>
                                        )}

                                        {/* Stock Availability Indicator */}
                                        {isOutOfStock ? (
                                            <span className="cart-item-stock-status out-of-stock">
                                                <AlertTriangle size={13} aria-hidden="true" />
                                                Currently Out of Stock
                                            </span>
                                        ) : isLowStock ? (
                                            <span className="cart-item-stock-status low-stock">
                                                <AlertTriangle size={13} aria-hidden="true" />
                                                Only {stock} left in stock - order soon
                                            </span>
                                        ) : (
                                            <span className="cart-item-stock-status in-stock">
                                                <CheckCircle2 size={13} aria-hidden="true" />
                                                In Stock
                                            </span>
                                        )}

                                        {/* Quantity & Actions Row */}
                                        <div className="cart-item-actions-row">
                                            <div
                                                className="cart-qty-selector"
                                                role="group"
                                                aria-label="Adjust product quantity"
                                            >
                                                <button
                                                    type="button"
                                                    className="cart-qty-btn"
                                                    onClick={() => decreaseQuantity(itemKey)}
                                                    disabled={quantity <= 1}
                                                    aria-label="Decrease quantity"
                                                >
                                                    <Minus size={14} />
                                                </button>
                                                <span
                                                    className="cart-qty-value"
                                                    aria-live="polite"
                                                    aria-label={`Current quantity is ${quantity}`}
                                                >
                                                    {quantity}
                                                </span>
                                                <button
                                                    type="button"
                                                    className="cart-qty-btn"
                                                    onClick={() => increaseQuantity(itemKey)}
                                                    disabled={quantity >= stock}
                                                    aria-label="Increase quantity"
                                                >
                                                    <Plus size={14} />
                                                </button>
                                            </div>

                                            <button
                                                type="button"
                                                className="cart-action-link-btn"
                                                onClick={() => moveToWishlist(product)}
                                                aria-label="Move item to saved wishlist"
                                            >
                                                <Heart size={14} aria-hidden="true" />
                                                Move to Wishlist
                                            </button>

                                            <button
                                                type="button"
                                                className="cart-action-link-btn remove-btn"
                                                onClick={() =>
                                                    removeFromCart(itemKey, product.name)
                                                }
                                                aria-label={`Remove ${product.name || "item"} from cart`}
                                            >
                                                <Trash2 size={14} aria-hidden="true" />
                                                Remove
                                            </button>
                                        </div>
                                    </div>

                                    {/* Pricing Column */}
                                    <div className="cart-item-pricing-col">
                                        <div className="cart-item-unit-pricing">
                                            <span className="cart-item-current-price">
                                                ₹{unitPrice.toLocaleString("en-IN")}
                                            </span>
                                            {hasOldPrice && (
                                                <span className="cart-item-original-price">
                                                    ₹{rawMrp.toLocaleString("en-IN")}
                                                </span>
                                            )}
                                            {discountPct > 0 && (
                                                <span className="cart-item-discount-badge">
                                                    {discountPct}% OFF
                                                </span>
                                            )}
                                        </div>

                                        <div className="cart-item-subtotal-block">
                                            <span className="cart-item-subtotal-label">
                                                Subtotal
                                            </span>
                                            <span className="cart-item-subtotal-amount">
                                                ₹{itemTotal.toLocaleString("en-IN")}
                                            </span>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </section>

                    {/* Right Column: Order Summary (Sticky) */}
                    <aside
                        className="cart-summary-sidebar"
                        aria-label="Order cost breakdown and checkout"
                    >
                        <div className="cart-summary-card">
                            <h2 className="cart-summary-title">
                                Order Summary
                                <span>
                                    {totalItems} {totalItems === 1 ? "item" : "items"}
                                </span>
                            </h2>

                            <div className="cart-summary-rows">
                                <div className="cart-summary-row">
                                    <span>Total MRP</span>
                                    <strong>₹{mrpTotal.toLocaleString("en-IN")}</strong>
                                </div>

                                {totalSavings > 0 && (
                                    <div className="cart-summary-row">
                                        <span>Discount on MRP</span>
                                        <strong className="discount-text">
                                            - ₹{totalSavings.toLocaleString("en-IN")}
                                        </strong>
                                    </div>
                                )}

                                <div className="cart-summary-row">
                                    <span>Subtotal</span>
                                    <strong>₹{subtotal.toLocaleString("en-IN")}</strong>
                                </div>

                                <div className="cart-summary-row">
                                    <span>Delivery Charges</span>
                                    <strong className="free-delivery-text">
                                        <CheckCircle2 size={14} aria-hidden="true" />
                                        FREE
                                    </strong>
                                </div>
                            </div>

                            <div className="cart-summary-divider" />

                            <div className="cart-summary-total-row">
                                <div className="cart-summary-total-label">
                                    <h3>Total Amount</h3>
                                    <p>Inclusive of all taxes</p>
                                </div>
                                <span className="cart-summary-total-amount">
                                    ₹{totalAmount.toLocaleString("en-IN")}
                                </span>
                            </div>

                            {totalSavings > 0 && (
                                <div className="cart-savings-callout">
                                    <Sparkles size={16} aria-hidden="true" />
                                    <span>
                                        You are saving ₹
                                        {totalSavings.toLocaleString("en-IN")} on this order!
                                    </span>
                                </div>
                            )}

                            <button
                                type="button"
                                className="cart-checkout-cta-btn"
                                onClick={goToCheckout}
                                aria-label="Proceed to checkout"
                            >
                                <span>Proceed to Checkout</span>
                                <ArrowRight size={18} aria-hidden="true" />
                            </button>

                            <Link
                                to="/home"
                                className="cart-continue-shopping-link"
                            >
                                <ArrowLeft size={16} aria-hidden="true" />
                                <span>Continue Shopping</span>
                            </Link>

                            {/* Trust assurances */}
                            <div className="cart-trust-badges-list">
                                <div className="cart-trust-item">
                                    <ShieldCheck size={16} aria-hidden="true" />
                                    <span>100% Secure &amp; Genuine Products</span>
                                </div>
                                <div className="cart-trust-item">
                                    <Lock size={16} aria-hidden="true" />
                                    <span>256-Bit SSL Encrypted Transactions</span>
                                </div>
                                <div className="cart-trust-item">
                                    <RotateCcw size={16} aria-hidden="true" />
                                    <span>7 Days Easy Replacement Policy</span>
                                </div>
                            </div>
                        </div>
                    </aside>
                </div>
            </main>

            {/* Clear Cart Confirmation Modal */}
            {isClearModalOpen && (
                <div
                    className="cart-modal-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="clear-cart-title"
                >
                    <div className="cart-modal-card">
                        <div className="cart-modal-icon-badge">
                            <Trash2 size={26} aria-hidden="true" />
                        </div>
                        <h3 id="clear-cart-title">Clear Shopping Cart?</h3>
                        <p>
                            Are you sure you want to remove all {totalItems} items from your
                            cart? You will need to add them again to purchase.
                        </p>
                        <div className="cart-modal-actions">
                            <button
                                type="button"
                                className="cart-modal-cancel-btn"
                                onClick={() => setIsClearModalOpen(false)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="cart-modal-confirm-btn"
                                onClick={confirmClearCart}
                            >
                                Yes, Clear Cart
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Shared Redesigned Footer (Phase 1.5) */}
            <CartFooter />

            {/* Toast Notification */}
            {toast.show && (
                <div className={`cart-toast cart-toast-${toast.type}`} role="status">
                    <CheckCircle2 size={16} aria-hidden="true" />
                    <span>{toast.message}</span>
                </div>
            )}
        </div>
    );
}

/* =========================================================
   APPROVED SHARED FOOTER (PHASE 1.5 COMPLIANT)
========================================================= */

function CartFooter() {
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
                            © 2026 ShopKart. All rights reserved.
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

export default Cart;
