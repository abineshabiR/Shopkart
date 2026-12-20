import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

import {
    getProducts,
    clearProductsCache,
} from "../../api/products";

import {
    getCustomerWishlist,
    saveCustomerWishlist,
    getCustomerCart,
    saveCustomerCart,
    getItemKey,
    syncUserWishlistWithServer,
} from "../../utils/userStorage";

import {
    syncProductNotificationsFromServer,
} from "../../utils/customerNotifications";

import {
    getProductImage,
} from "../../utils/customerProductImages";


import CustomerHeader from "./CustomerHeader";
import { showToast } from "../../components/common/Toast";

function Wishlist() {

    const [wishlist, setWishlist] =
        useState([]);

    const [cart, setCart] =
        useState([]);


    /* =========================================================
       REFRESH WISHLIST FROM CURRENT PRODUCT DATA

       Wishlist items are stored per-account. The product details
       are refreshed against live catalog data so price and stock
       accurately reflect admin changes and variant choices.
    ========================================================= */

    const refreshWishlistProducts = async (savedWishlist) => {

        if (!Array.isArray(savedWishlist) || savedWishlist.length === 0) {
            setWishlist([]);
            return [];
        }

        try {
            // Invalidate in-memory cache to guarantee live authoritative data from MongoDB
            clearProductsCache();
            const products = await getProducts(true);

            const productMap = new Map();

            products.forEach((product) => {
                [
                    product?.id,
                    product?.productId,
                    product?._id,
                    product?.sku,
                ]
                    .filter((value) =>
                        value !== undefined &&
                        value !== null &&
                        value !== ""
                    )
                    .forEach((value) => {
                        productMap.set(String(value), product);
                    });
            });

            const refreshedWishlist = savedWishlist.map((savedItem) => {
                const identifiers = [
                    savedItem?.id,
                    savedItem?.productId,
                    savedItem?._id,
                    savedItem?.sku,
                ]
                    .filter((value) =>
                        value !== undefined &&
                        value !== null &&
                        value !== ""
                    )
                    .map(String);

                const currentProduct =
                    identifiers
                        .map((value) => productMap.get(value))
                        .find(Boolean);

                if (!currentProduct) {
                    return {
                        ...savedItem,
                        stock: 0,
                        inStock: false,
                        wishlistProductUnavailable: true,
                    };
                }

                // Default to product-level price and stock
                let currentPrice = Number(
                    currentProduct.discountPrice ??
                    currentProduct.price ??
                    0
                );

                let currentStock =
                    typeof currentProduct.stock === "object" && currentProduct.stock !== null
                        ? Number(currentProduct.stock.quantity ?? currentProduct.stock.count ?? 0)
                        : Number(currentProduct.stock ?? 0);

                let isOutOfStock = currentStock <= 0 || currentProduct.inStock === false || currentProduct.availability === "Out of stock";

                // Variant-aware price and stock resolution
                if (Array.isArray(currentProduct.variants) && currentProduct.variants.length > 0) {
                    const targetVarId = savedItem.selectedVariantId || savedItem.variantId;
                    const targetSku = savedItem.selectedVariantSku || savedItem.sku;
                    const targetColor = savedItem.selectedColor || savedItem.color;
                    const targetStorage = savedItem.selectedStorage || savedItem.storage;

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
                        currentPrice = Number(matchedVar.price || currentPrice);
                        currentStock = Number(matchedVar.stock !== undefined ? matchedVar.stock : currentStock);
                        isOutOfStock = currentStock <= 0 || matchedVar.inStock === false;
                    }
                }

                const savedPrice = Number(
                    savedItem.wishlistPriceAtSave ??
                    savedItem.price ??
                    currentPrice
                );

                return {
                    ...savedItem,
                    ...currentProduct,
                    id:
                        currentProduct.id ??
                        savedItem.id ??
                        savedItem.productId ??
                        savedItem._id,
                    price: currentPrice,
                    discountPrice: currentPrice,
                    stock: currentStock,
                    inStock: !isOutOfStock,
                    wishlistPriceAtSave: savedPrice || currentPrice,
                    wishlistPriceChanged: Boolean(
                        savedPrice > 0 &&
                        currentPrice !== savedPrice
                    ),
                    wishlistPriceDropped: Boolean(
                        savedPrice > 0 &&
                        currentPrice < savedPrice
                    ),
                    wishlistPriceIncrease: Boolean(
                        savedPrice > 0 &&
                        currentPrice > savedPrice
                    ),
                    wishlistProductUnavailable: false,
                };
            });

            saveCustomerWishlist(refreshedWishlist);
            setWishlist(refreshedWishlist);
            return refreshedWishlist;

        } catch (error) {
            console.error(
                "Unable to refresh wishlist product data:",
                error
            );

            setWishlist(savedWishlist);
            return savedWishlist;
        }
    };


    /* =========================================================
       LOAD WISHLIST + CART + BACKEND NOTIFICATIONS
    ========================================================= */

    useEffect(() => {

        let isMounted = true;


        const loadWishlistPage = async () => {

            try {

                /*
                 * First synchronize backend product notifications.
                 *
                 * This checks:
                 * - Price changes
                 * - Out of stock
                 * - Back in stock
                 *
                 * The sync function stores new notifications
                 * inside the existing customer notification storage.
                 */

                await syncProductNotificationsFromServer();
                await syncUserWishlistWithServer();


                if (!isMounted) {

                    return;

                }


                /* =================================================
                   LOAD WISHLIST
                ================================================= */

                let savedWishlist = [];
                try {
                    savedWishlist = getCustomerWishlist();
                } catch (error) {
                    console.error(
                        "Unable to load wishlist:",
                        error
                    );
                    savedWishlist = [];
                }


                /* =================================================
                   LOAD CART
                ================================================= */

                let savedCart = [];
                try {
                    savedCart = getCustomerCart();
                } catch (error) {
                    console.error(
                        "Unable to load cart:",
                        error
                    );
                    savedCart = [];
                }


                const safeWishlist =
                    Array.isArray(savedWishlist)
                        ? savedWishlist
                        : [];

                setWishlist(safeWishlist);

                await refreshWishlistProducts(
                    safeWishlist
                );


                setCart(
                    Array.isArray(savedCart)
                        ? savedCart
                        : []
                );

            } catch (error) {

                console.error(
                    "Unable to load Wishlist page:",
                    error
                );

                /*
                 * Even if backend notification sync fails,
                 * Wishlist itself should continue working.
                 */

                if (!isMounted) {

                    return;

                }

                loadLocalWishlistAndCart();

            }

        };


        /* =========================================================
           LOCAL FALLBACK
        ========================================================= */

        const loadLocalWishlistAndCart = () => {
            let savedWishlist = [];
            let savedCart = [];

            try {
                savedWishlist = getCustomerWishlist();
            } catch (error) {
                console.error("Unable to load local wishlist:", error);
                savedWishlist = [];
            }

            try {
                savedCart = getCustomerCart();
            } catch (error) {
                console.error("Unable to load local cart:", error);
                savedCart = [];
            }

            setWishlist(Array.isArray(savedWishlist) ? savedWishlist : []);
            setCart(Array.isArray(savedCart) ? savedCart : []);
        };


        /* =========================================================
           INITIAL LOAD
        ========================================================= */

        loadWishlistPage();


        /* =========================================================
           LISTEN FOR WISHLIST UPDATES
        ========================================================= */

        const handleWishlistUpdate = () => {
            try {
                const updatedWishlist = getCustomerWishlist();
                setWishlist(Array.isArray(updatedWishlist) ? updatedWishlist : []);
            } catch (error) {
                console.error("Unable to refresh wishlist:", error);
            }
        };

        window.addEventListener(
            "shopkartWishlistChanged",
            handleWishlistUpdate
        );


        /* =========================================================
           LISTEN FOR CART UPDATES
        ========================================================= */

        const handleCartUpdate = () => {
            try {
                const updatedCart = getCustomerCart();
                setCart(Array.isArray(updatedCart) ? updatedCart : []);
            } catch (error) {
                console.error("Unable to refresh cart:", error);
            }
        };

        window.addEventListener(
            "shopkartCartChanged",
            handleCartUpdate
        );


        /* =========================================================
           LISTEN FOR PRODUCT PRICE / STOCK UPDATES
        ========================================================= */

        const handleProductUpdate = async () => {
            try {
                const savedWishlist = getCustomerWishlist();
                await refreshWishlistProducts(
                    Array.isArray(savedWishlist)
                        ? savedWishlist
                        : []
                );
            } catch (error) {
                console.error(
                    "Unable to refresh wishlist after product update:",
                    error
                );
            }
        };

        window.addEventListener(
            "shopkart-products-updated",
            handleProductUpdate
        );

        /* =========================================================
           LISTEN FOR AUTH CHANGES (ACCOUNT SWITCHING)
        ========================================================= */

        const handleAuthUpdate = () => {
            loadWishlistPage();
        };

        window.addEventListener(
            "shopkartAuthChanged",
            handleAuthUpdate
        );

        window.addEventListener(
            "storage",
            handleAuthUpdate
        );


        /* =========================================================
           CLEANUP
        ========================================================= */

        return () => {

            isMounted = false;

            window.removeEventListener(
                "shopkartWishlistChanged",
                handleWishlistUpdate
            );

            window.removeEventListener(
                "shopkartCartChanged",
                handleCartUpdate
            );

            window.removeEventListener(
                "shopkart-products-updated",
                handleProductUpdate
            );

            window.removeEventListener(
                "shopkartAuthChanged",
                handleAuthUpdate
            );

            window.removeEventListener(
                "storage",
                handleAuthUpdate
            );

        };

    }, []);


    /* =========================================================
       REMOVE FROM WISHLIST
    ========================================================= */

    const removeFromWishlist = (targetItem) => {
        const targetKey = typeof targetItem === "object" ? getItemKey(targetItem) : String(targetItem);
        const updatedWishlist = wishlist.filter((item) => {
            const itemKey = getItemKey(item);
            const itemId = String(item.id ?? item.productId ?? item._id ?? item.sku ?? "");
            return itemKey !== targetKey && itemId !== targetKey;
        });

        setWishlist(updatedWishlist);
        saveCustomerWishlist(updatedWishlist);

        window.dispatchEvent(
            new Event(
                "shopkartWishlistChanged"
            )
        );

        showToast("Removed from wishlist", "info");
    };


    /* =========================================================
       ADD TO CART
    ========================================================= */

    const addToCart = (product) => {
        const rawStock = typeof product?.stock === "object" && product?.stock !== null
            ? (product.stock.quantity ?? product.stock.count ?? product.stock.stock)
            : product?.stock;
        const stockCount = rawStock !== undefined && rawStock !== null && rawStock !== "" ? Number(rawStock) : 999999;
        if (product?.wishlistProductUnavailable || product?.inStock === false || product?.availability === "Out of stock" || stockCount <= 0) {
            showToast("This product is currently out of stock or unavailable.", "error");
            return;
        }

        const currentCart = getCustomerCart();
        const pKey = getItemKey(product);
        const existingIndex = currentCart.findIndex((item) => getItemKey(item) === pKey);

        if (existingIndex >= 0 && (Number(currentCart[existingIndex].quantity) || 1) >= stockCount) {
            showToast(`Maximum available stock (${stockCount}) already in cart.`, "error");
            return;
        }

        let updatedCart;
        if (existingIndex >= 0) {
            updatedCart = currentCart.map((item, idx) => {
                if (idx === existingIndex) {
                    return {
                        ...item,
                        quantity: (item.quantity || 1) + 1,
                    };
                }
                return item;
            });
        } else {
            updatedCart = [
                ...currentCart,
                {
                    ...product,
                    quantity: 1,
                },
            ];
        }

        setCart(updatedCart);
        saveCustomerCart(updatedCart);

        window.dispatchEvent(
            new Event(
                "shopkartCartChanged"
            )
        );

        showToast("Added to cart successfully!", "success");
    };


    /* =========================================================
       RENDER
    ========================================================= */

    return (

        <div className="shopping-page">

            {/* =================================================
                HEADER
            ================================================= */}

            <CustomerHeader active="wishlist" />


            {/* =================================================
                WISHLIST
            ================================================= */}

            <main className="shopping-container">

                <div className="shopping-title">

                    <span className="shopping-icon">
                        ❤️
                    </span>


                    <div>

                        <h1>
                            My Wishlist
                        </h1>

                        <p>
                            Products you saved for later
                        </p>

                    </div>

                </div>


                {/* =================================================
                    EMPTY WISHLIST
                ================================================= */}

                {wishlist.length === 0 ? (

                    <div className="empty-shopping">

                        <div className="empty-icon">
                            ♡
                        </div>


                        <h2>
                            Your wishlist is empty
                        </h2>


                        <p>
                            Save products you love
                            and find them here later.
                        </p>


                        <Link
                            to="/home"
                            className="home-button"
                        >
                            Browse Products
                        </Link>

                    </div>

                ) : (

                    /* =================================================
                       WISHLIST PRODUCTS
                    ================================================= */

                    <div className="shopping-grid">

                        {wishlist.map(
                            (product) => (

                                <div
                                    className="shopping-card"
                                    key={
                                        getItemKey(product) ||
                                        product.id ||
                                        product.productId ||
                                        product._id
                                    }
                                >

                                    {/* =================================================
                                        PRODUCT IMAGE
                                    ================================================= */}

                                    <Link
                                        to={
                                            (
                                                product?.id ??
                                                product?.productId ??
                                                product?._id ??
                                                product?.sku
                                            )
                                                ? `/product/${encodeURIComponent(
                                                    product?.id ??
                                                    product?.productId ??
                                                    product?._id ??
                                                    product?.sku
                                                )}`
                                                : "/home"
                                        }
                                        className="shopping-card-product-link"
                                        aria-label={
                                            `View ${
                                                product.name ||
                                                product.productName ||
                                                product.title ||
                                                "Product"
                                            }`
                                        }
                                    >
                                        <div className="shopping-card-image">

                                            <img
                                                src={
                                                    product.image ||
                                                    product.imageUrl ||
                                                    product.imageUrls?.[0] ||
                                                    product.images?.[0] ||
                                                    getProductImage(product)
                                                }
                                                alt={
                                                    product.name ||
                                                    product.productName ||
                                                    product.title ||
                                                    "Product"
                                                }
                                                style={{
                                                    width:
                                                        "100%",

                                                    height:
                                                        "100%",

                                                    objectFit:
                                                        "contain",

                                                    borderRadius:
                                                        "10px",
                                                }}
                                                onError={(
                                                    event
                                                ) => {
                                                    event.currentTarget.src =
                                                        getProductImage(
                                                            {
                                                                ...product,
                                                                image: "",
                                                                images: [],
                                                                imageUrls: [],
                                                            }
                                                        );
                                                }}
                                            />

                                        </div>
                                    </Link>


                                    {/* =================================================
                                        CATEGORY
                                    ================================================= */}

                                    <span>

                                        {
                                            product.category ||
                                            "Product"
                                        }

                                    </span>


                                    {/* =================================================
                                        PRODUCT NAME
                                    ================================================= */}

                                    <Link
                                        to={
                                            (
                                                product?.id ??
                                                product?.productId ??
                                                product?._id ??
                                                product?.sku
                                            )
                                                ? `/product/${encodeURIComponent(
                                                    product?.id ??
                                                    product?.productId ??
                                                    product?._id ??
                                                    product?.sku
                                                )}`
                                                : "/home"
                                        }
                                        className="shopping-card-title-link"
                                    >
                                        <h2>

                                            {
                                                product.name ||
                                                product.productName ||
                                                product.title ||
                                                "Product"
                                            }

                                        </h2>
                                    </Link>


                                    {/* =================================================
                                        PRICE
                                    ================================================= */}

                                    <div className="shopping-price">

                                        ₹

                                        {Number(
                                            product.price ||
                                            product.discountPrice ||
                                            0
                                        ).toLocaleString(
                                            "en-IN"
                                        )}

                                    </div>

                                    {product.wishlistPriceDropped && (
                                        <div
                                            style={{
                                                marginTop: "6px",
                                                color: "#16803c",
                                                fontSize: "13px",
                                                fontWeight: "700",
                                            }}
                                        >
                                            📉 Price dropped from ₹{Number(
                                                product.wishlistPriceAtSave || 0
                                            ).toLocaleString("en-IN")}
                                        </div>
                                    )}

                                    {product.wishlistPriceIncrease && (
                                        <div
                                            style={{
                                                marginTop: "6px",
                                                color: "#c62828",
                                                fontSize: "13px",
                                                fontWeight: "700",
                                            }}
                                        >
                                            📈 Price changed from ₹{Number(
                                                product.wishlistPriceAtSave || 0
                                            ).toLocaleString("en-IN")}
                                        </div>
                                    )}


                                    {product.wishlistProductUnavailable && (
                                        <div
                                            style={{
                                                marginTop: "8px",
                                                color: "#b45309",
                                                fontSize: "13px",
                                                fontWeight: "700",
                                            }}
                                        >
                                            ⚠️ Product is no longer available in the catalog.
                                        </div>
                                    )}


                                    {/* =================================================
                                        STOCK INFORMATION
                                    ================================================= */}

                                    {product.stock !== undefined && (

                                        <div
                                            style={{
                                                marginTop:
                                                    "8px",

                                                fontSize:
                                                    "13px",

                                                fontWeight:
                                                    "600",

                                                color:
                                                    Number(
                                                        typeof product.stock === "object"
                                                            ? product.stock?.quantity || 0
                                                            : product.stock
                                                    ) > 0
                                                        ? "#16803c"
                                                        : "#c62828",
                                            }}
                                        >

                                            {
                                                Number(
                                                    typeof product.stock === "object"
                                                        ? product.stock?.quantity || 0
                                                        : product.stock
                                                ) > 0

                                                    ? `In Stock (${Number(
                                                        typeof product.stock === "object"
                                                            ? product.stock?.quantity || 0
                                                            : product.stock
                                                    )})`

                                                    : "Out of Stock"

                                            }

                                        </div>

                                    )}


                                    {/* =================================================
                                        ACTION BUTTONS
                                    ================================================= */}

                                    <div className="shopping-actions">

                                        <button
                                            type="button"
                                            className="primary-action"
                                            onClick={() =>
                                                addToCart(
                                                    product
                                                )
                                            }
                                            disabled={
                                                product.stock !== undefined &&
                                                Number(
                                                    typeof product.stock === "object"
                                                        ? product.stock?.quantity || 0
                                                        : product.stock
                                                ) <= 0
                                            }
                                            style={{
                                                opacity:
                                                    product.stock !== undefined &&
                                                    Number(
                                                        typeof product.stock === "object"
                                                            ? product.stock?.quantity || 0
                                                            : product.stock
                                                    ) <= 0
                                                        ? 0.5
                                                        : 1,

                                                cursor:
                                                    product.stock !== undefined &&
                                                    Number(
                                                        typeof product.stock === "object"
                                                            ? product.stock?.quantity || 0
                                                            : product.stock
                                                    ) <= 0
                                                        ? "not-allowed"
                                                        : "pointer",
                                            }}
                                        >

                                            🛒 Add to Cart

                                        </button>


                                        <button
                                            type="button"
                                            className="remove-action"
                                            onClick={() =>
                                                removeFromWishlist(
                                                    product
                                                )
                                            }
                                        >

                                            Remove

                                        </button>

                                    </div>

                                </div>

                            )
                        )}

                    </div>

                )}

            </main>


            {/* =================================================
                FOOTER
            ================================================= */}

            <footer className="home-footer">

                <div>

                    <h2>
                        ShopKart
                    </h2>

                    <p>
                        Your simple online shopping
                        experience.
                    </p>

                </div>


                <div>

                    <h3>
                        Quick Links
                    </h3>


                    <Link to="/home">
                        Home
                    </Link>


                    <Link to="/wishlist">
                        Wishlist
                    </Link>


                    <Link to="/cart">
                        Cart
                    </Link>


                    <Link to="/account">
                        Account
                    </Link>

                </div>


                <div>

                    <h3>
                        Customer Support
                    </h3>

                    <p>
                        Need help with your order?
                        Contact ShopKart support.
                    </p>

                </div>

            </footer>


            {/* =================================================
                COPYRIGHT
            ================================================= */}

            <div className="copyright">

                © 2026 ShopKart.
                All rights reserved.

            </div>

        </div>

    );

}


export default Wishlist;