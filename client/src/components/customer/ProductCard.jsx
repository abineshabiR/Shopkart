import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Heart, Star, ShoppingCart, ChevronRight, Zap } from "lucide-react";
import { getProductImage } from "../../utils/customerProductImages";
import { getCustomerCart, saveCustomerCart } from "../../utils/userStorage";
import "./ProductCard.css";

/**
 * Reusable ProductCard Component for ShopKart
 * Used across Homepage, Product Listing, Search & Category pages.
 *
 * @param {Object} props
 * @param {Object} props.product - The product data object from MongoDB/API
 * @param {boolean} [props.isWishlisted=false] - Whether the product is in the customer's wishlist
 * @param {Function} props.onToggleWishlist - Callback to toggle wishlist (product) => void
 * @param {Function} props.onAddToCart - Callback to add to cart (product) => void
 * @param {Function} [props.onBuyNow] - Callback for direct buy now (product) => void
 * @param {Object} [props.linkState] - React Router state to pass when navigating to details
 * @param {Function} [props.onProductClick] - Optional callback when product links are clicked (e.g. save scroll position)
 * @param {string} [props.className] - Additional CSS class names
 */
export default function ProductCard({
    product,
    isWishlisted = false,
    onToggleWishlist,
    onAddToCart,
    onBuyNow,
    linkState,
    onProductClick,
    className = "",
}) {
    const navigate = useNavigate();
    const [isProcessing, setIsProcessing] = useState(false);

    if (!product) return null;

    // 1. Identify Product ID & Route
    const productId = product.id || product.productId || product._id || product.sku;
    const productUrl = productId ? `/product/${encodeURIComponent(productId)}` : "#";

    // 2. Identify Product Name / Title
    const productName = product.name || product.productName || product.title || "Product";

    // 3. Category & Brand
    const category = product.category || "General";
    const brand = product.brand || "";

    // 4. Pricing & Genuine Discount Logic
    const price = Number(product.price ?? product.discountPrice ?? 0);
    const rawOldPrice = Number(product.oldPrice ?? product.originalPrice ?? 0);
    const hasDiscount = rawOldPrice > price && price > 0;
    const discountPercent = hasDiscount
        ? Math.round(((rawOldPrice - price) / rawOldPrice) * 100)
        : 0;
    const showDiscount = hasDiscount && discountPercent >= 2 && discountPercent <= 90;

    // 5. Stock & Inventory Restrictions
    const rawStock =
        typeof product.stock === "object"
            ? product.stock?.quantity
            : product.stock;
    const stock = Number(rawStock !== undefined && rawStock !== null ? rawStock : 0);
    const isOutOfStock =
        stock <= 0 ||
        product.inStock === false ||
        product.availability === "Out of stock";
    const isLowStock = !isOutOfStock && stock <= 5;

    // 6. Variants / Options Check
    const hasVariants = Boolean(
        (product.options && Object.keys(product.options).length > 0) ||
        (Array.isArray(product.variants) && product.variants.length > 0) ||
        (product.storagePrices && Object.keys(product.storagePrices).length > 0)
    );

    // 7. Rating & Review Data (Real data only, no fake five stars)
    const rating = Number(product.rating || 0);
    const reviewCount = Number(
        product.reviewCount ?? product.reviews ?? product.ratingCount ?? 0
    );

    // 8. Image Handling & Fallback
    const initialImage =
        product.image ||
        product.imageUrl ||
        product.images?.[0] ||
        product.imageUrls?.[0] ||
        getProductImage(product);
    const [imageSrc, setImageSrc] = useState(initialImage);
    const [imageError, setImageError] = useState(false);

    const handleImageError = () => {
        if (!imageError) {
            setImageError(true);
            const fallback = getProductImage({
                ...product,
                image: "",
                imageUrl: "",
                images: [],
                imageUrls: [],
            });
            setImageSrc(fallback);
        }
    };

    // 9. Event Handlers
    const handleWishlistClick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (typeof onToggleWishlist === "function") {
            onToggleWishlist(product);
        }
    };

    const handleActionClick = (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (isOutOfStock) return;

        if (hasVariants) {
            // If variants exist, navigate customer to product details page to select options
            navigate(productUrl, { state: linkState });
            return;
        }

        if (typeof onAddToCart === "function") {
            onAddToCart(product);
        }
    };

    const handleBuyNowClick = (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (isOutOfStock || isProcessing) return;

        if (hasVariants) {
            // Variants required: customer must pick options on details page
            navigate(productUrl, { state: { ...linkState, fromBuyNow: true } });
            return;
        }

        setIsProcessing(true);
        setTimeout(() => setIsProcessing(false), 800);

        if (typeof onBuyNow === "function") {
            onBuyNow(product);
            return;
        }

        // Direct Buy Now: Isolate checkout for this product only, without mutating persistent cart
        try {
            const buyNowItem = {
                ...product,
                id: productId,
                productId: productId,
                quantity: 1,
                price: price,
                oldPrice: rawOldPrice,
                stock: stock,
                image: imageSrc,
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
        } catch (err) {
            console.error("Direct checkout failed:", err);
            navigate(productUrl);
        }
    };

    const handleLinkClick = (e) => {
        if (typeof onProductClick === "function") {
            onProductClick(e, product);
        }
    };

    return (
        <article
            className={`product-card ${isOutOfStock ? "product-card-out-of-stock" : ""} ${className}`.trim()}
            id={`product-card-${productId}`}
            aria-label={productName}
        >
            {/* Top Image & Floating Badges Area */}
            <div className="product-card-image-wrap product-image">
                {/* Genuine Discount Badge (Top Left) */}
                {showDiscount && (
                    <span
                        className="product-badge-discount"
                        aria-label={`${discountPercent}% discount`}
                    >
                        {discountPercent}% OFF
                    </span>
                )}

                {/* Wishlist Button (Top Right) */}
                <button
                    type="button"
                    className={`product-wishlist-btn wishlist-button ${
                        isWishlisted ? "wishlist-active is-wishlisted" : ""
                    }`}
                    onClick={handleWishlistClick}
                    aria-label={
                        isWishlisted
                            ? `Remove ${productName} from wishlist`
                            : `Add ${productName} to wishlist`
                    }
                    title={
                        isWishlisted
                            ? "Remove from wishlist"
                            : "Add to wishlist"
                    }
                >
                    <Heart
                        size={17}
                        className="product-wishlist-icon"
                        fill={isWishlisted ? "#e11d48" : "none"}
                        color={isWishlisted ? "#e11d48" : "currentColor"}
                        aria-hidden="true"
                    />
                </button>

                {/* Main Product Image with Fallback */}
                <Link
                    to={productUrl}
                    state={linkState}
                    onClick={handleLinkClick}
                    className="product-image-link"
                    tabIndex={-1}
                    aria-hidden="true"
                >
                    <img
                        src={imageSrc}
                        alt={productName}
                        loading="lazy"
                        className="product-card-img"
                        onError={handleImageError}
                    />
                </Link>
            </div>

            {/* Card Content Body */}
            <div className="product-card-body">
                {/* Category & Brand Metadata */}
                <div className="product-card-meta">
                    <span className="product-card-category product-category">
                        {brand ? `${brand} • ` : ""}
                        {category}
                    </span>
                </div>

                {/* Product Title */}
                <Link
                    to={productUrl}
                    state={linkState}
                    onClick={handleLinkClick}
                    className="product-card-title-link product-name-link"
                    title={productName}
                >
                    <h3 className="product-card-title">{productName}</h3>
                </Link>

                {/* Customer Rating (Real data only) */}
                <div className="product-card-rating rating" aria-label={rating > 0 ? `Rating: ${rating.toFixed(1)} out of 5 stars` : "No ratings yet"}>
                    {rating > 0 ? (
                        <>
                            <div className="product-rating-stars" aria-hidden="true">
                                <Star
                                    size={13}
                                    className="product-star-icon"
                                    fill="#f59e0b"
                                    color="#f59e0b"
                                />
                                <span className="product-rating-score">
                                    {rating.toFixed(1)}
                                </span>
                            </div>
                            {reviewCount > 0 && (
                                <span className="product-review-count">
                                    ({reviewCount.toLocaleString("en-IN")})
                                </span>
                            )}
                        </>
                    ) : (
                        <span className="product-card-unrated">
                            <Star
                                size={12}
                                className="product-star-empty-icon"
                                color="#94a3b8"
                                aria-hidden="true"
                            />
                            <span>Not yet rated</span>
                        </span>
                    )}
                </div>

                {/* Price and Comparison Row */}
                <div className="product-card-price-row price-row">
                    <strong className="product-card-price">
                        ₹{price.toLocaleString("en-IN")}
                    </strong>
                    {showDiscount && (
                        <del className="product-card-old-price">
                            ₹{rawOldPrice.toLocaleString("en-IN")}
                        </del>
                    )}
                </div>

                {/* Stock Status Indicator */}
                <div className="product-card-status-row">
                    {isOutOfStock ? (
                        <span className="product-stock-badge stock-badge-out product-stock-badge-out">
                            <span className="stock-dot dot-out" aria-hidden="true" />
                            Out of stock
                        </span>
                    ) : isLowStock ? (
                        <span className="product-stock-badge stock-badge-low product-stock-badge-low">
                            <span className="stock-dot dot-low" aria-hidden="true" />
                            Only {stock} left in stock
                        </span>
                    ) : (
                        <span className="product-stock-badge stock-badge-in product-stock-badge-in">
                            <span className="stock-dot dot-in" aria-hidden="true" />
                            In stock ({stock})
                        </span>
                    )}

                    {hasVariants && (
                        <span className="product-variant-badge" title="Multiple options available">
                            Options
                        </span>
                    )}
                </div>

                {/* Consistent Product Card Action Buttons (Add to Cart + Buy Now) */}
                <div className="product-card-actions">
                    <button
                        type="button"
                        className={`product-card-btn product-card-btn-cart ${
                            isOutOfStock ? "btn-disabled" : hasVariants ? "btn-options" : ""
                        }`}
                        onClick={handleActionClick}
                        disabled={isOutOfStock}
                        aria-label={
                            isOutOfStock
                                ? `${productName} is out of stock`
                                : hasVariants
                                ? `Choose options for ${productName}`
                                : `Add ${productName} to cart`
                        }
                    >
                        {isOutOfStock ? (
                            <span>Out of Stock</span>
                        ) : hasVariants ? (
                            <>
                                <span>Choose Options</span>
                                <ChevronRight size={13} className="btn-icon" aria-hidden="true" />
                            </>
                        ) : (
                            <>
                                <ShoppingCart size={14} className="btn-icon" aria-hidden="true" />
                                <span>Add to Cart</span>
                            </>
                        )}
                    </button>

                    <button
                        type="button"
                        className={`product-card-btn product-card-btn-buy ${
                            isOutOfStock ? "btn-disabled" : ""
                        }`}
                        onClick={handleBuyNowClick}
                        disabled={isOutOfStock || isProcessing}
                        aria-label={
                            isOutOfStock
                                ? `${productName} is unavailable`
                                : hasVariants
                                ? `Buy now (requires selecting options) for ${productName}`
                                : `Buy ${productName} now`
                        }
                    >
                        <Zap size={14} className="btn-icon" aria-hidden="true" />
                        <span>Buy Now</span>
                    </button>
                </div>
            </div>
        </article>
    );
}
