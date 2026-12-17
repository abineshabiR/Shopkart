import {
    useEffect,
    useMemo,
    useState,
} from "react";

import {
    Link,
    useLocation,
    useNavigate,
} from "react-router-dom";

import { getProducts, getCachedProducts } from "../../api/products";
import CustomerHeader from "./CustomerHeader";
import "./FilterProducts.css";
import "./HomeFooter.css";


function FilterProducts() {

    const location = useLocation();
    const navigate = useNavigate();


    /* =========================================================
       URL
    ========================================================= */

    const searchParams =
        new URLSearchParams(
            location.search
        );


    const queryFromUrl =
        searchParams.get("q") || "";


    /* =========================================================
       SEARCH
    ========================================================= */

    const [search, setSearch] =
        useState(queryFromUrl);


    /* =========================================================
       PRODUCTS
    ========================================================= */

    const [products, setProducts] =
        useState(() => getCachedProducts() || []);


    /* =========================================================
       FILTER STATES
    ========================================================= */

    const [selectedCategory, setSelectedCategory] =
        useState(
            searchParams.get("category") ||
            "All"
        );


    const [selectedBrand, setSelectedBrand] =
        useState(
            searchParams.get("brand") ||
            "All"
        );


    const [minPrice, setMinPrice] =
        useState(
            searchParams.get("minPrice") ||
            ""
        );


    const [maxPrice, setMaxPrice] =
        useState(
            searchParams.get("maxPrice") ||
            ""
        );


    const [minRating, setMinRating] =
        useState(
            searchParams.get("rating") ||
            "0"
        );


    const [availability, setAvailability] =
        useState(
            searchParams.get("availability") ||
            "All"
        );


    const [sortBy, setSortBy] =
        useState(
            searchParams.get("sort") ||
            "default"
        );


    /* =========================================================
       LOAD PRODUCTS
    ========================================================= */

    useEffect(() => {

        let active = true;


        const loadProducts = async () => {

            try {

                const items =
                    await getProducts();


                if (active) {

                    setProducts(
                        Array.isArray(items)
                            ? items
                            : []
                    );
                }

            } catch (error) {

                console.error(
                    "Unable to load products:",
                    error
                );

                if (active) {

                    setProducts([]);
                }
            }
        };


        loadProducts();


        return () => {

            active = false;
        };

    }, []);


    /* =========================================================
       NOTIFICATIONS
    ========================================================= */

    useEffect(() => {

        const updateUnreadCount = () => {

            const notifications =
                getCustomerNotifications();


            setUnreadNotifications(
                notifications.filter(
                    (notification) =>
                        !notification.read
                ).length
            );
        };


        updateUnreadCount();


        window.addEventListener(
            "shopkart-customer-notifications-updated",
            updateUnreadCount
        );


        window.addEventListener(
            "storage",
            updateUnreadCount
        );


        return () => {

            window.removeEventListener(
                "shopkart-customer-notifications-updated",
                updateUnreadCount
            );


            window.removeEventListener(
                "storage",
                updateUnreadCount
            );
        };

    }, []);


    /* =========================================================
       URL SEARCH UPDATE
    ========================================================= */

    useEffect(() => {

        setSearch(queryFromUrl);

    }, [queryFromUrl]);


    /* =========================================================
       CATEGORY LIST
    ========================================================= */

    const categories = useMemo(() => {

        const values =
            products
                .map(
                    (product) =>
                        product.category
                )
                .filter(Boolean)
                .map(
                    (category) =>
                        String(category).trim()
                );


        return [
            "All",
            ...new Set(values),
        ];

    }, [products]);


    /* =========================================================
       BRAND LIST
    ========================================================= */

    const brands = useMemo(() => {

        const values =
            products
                .map(
                    (product) =>
                        product.brand
                )
                .filter(Boolean)
                .map(
                    (brand) =>
                        String(brand).trim()
                );


        return [
            "All",
            ...new Set(values),
        ];

    }, [products]);


    /* =========================================================
       APPLY FILTERS
    ========================================================= */

    const applyFilters = () => {

        const params =
            new URLSearchParams();


        const query =
            search.trim();


        /* SEARCH */

        if (query) {

            params.set(
                "q",
                query
            );
        }


        /* CATEGORY */

        if (
            selectedCategory &&
            selectedCategory !== "All"
        ) {

            params.set(
                "category",
                selectedCategory
            );
        }


        /* BRAND */

        if (
            selectedBrand &&
            selectedBrand !== "All"
        ) {

            params.set(
                "brand",
                selectedBrand
            );
        }


        /* MIN PRICE */

        if (minPrice !== "") {

            params.set(
                "minPrice",
                minPrice
            );
        }


        /* MAX PRICE */

        if (maxPrice !== "") {

            params.set(
                "maxPrice",
                maxPrice
            );
        }


        /* RATING */

        if (minRating !== "0") {

            params.set(
                "rating",
                minRating
            );
        }


        /* AVAILABILITY */

        if (
            availability &&
            availability !== "All"
        ) {

            params.set(
                "availability",
                availability
            );
        }


        /* SORT */

        if (
            sortBy &&
            sortBy !== "default"
        ) {

            params.set(
                "sort",
                sortBy
            );
        }


        const queryString =
            params.toString();


        /*
         * VERY IMPORTANT
         *
         * Return to SEARCH page.
         *
         * Search.jsx reads these parameters
         * and displays the filtered products.
         */

        navigate(
            queryString
                ? `/search?${queryString}`
                : "/search"
        );
    };


    /* =========================================================
       CLEAR FILTERS
    ========================================================= */

    const clearFilters = () => {

        setSelectedCategory("All");

        setSelectedBrand("All");

        setMinPrice("");

        setMaxPrice("");

        setMinRating("0");

        setAvailability("All");

        setSortBy("default");


        /*
         * Keep the search keyword,
         * but remove all filters.
         */

        const query =
            search.trim();


        navigate(
            query
                ? `/search?q=${encodeURIComponent(query)}`
                : "/search"
        );
    };


    /* =========================================================
       BACK TO SEARCH
    ========================================================= */

    const backToSearch = () => {

        navigate(
            location.search
                ? `/search${location.search}`
                : "/search"
        );
    };


    /* =========================================================
       RENDER
    ========================================================= */

    return (

        <div className="filter-page">


            {/* =================================================
                HEADER
            ================================================= */}

            {/* Approved Header */}
            <CustomerHeader active="" />


            {/* =================================================
                MAIN
            ================================================= */}

            <main className="filter-page-container">


                {/* HEADING */}

                <div className="filter-page-heading">


                    <div>

                        <div className="filter-page-eyebrow">
                            SHOPKART SEARCH
                        </div>


                        <h1>
                            Filter Products
                        </h1>


                        <p>
                            Narrow down products by
                            category, brand, price,
                            rating and availability.
                        </p>

                    </div>


                    <button
                        type="button"
                        className="filter-back-button"
                        onClick={
                            backToSearch
                        }
                    >
                        ← Back to Results
                    </button>


                </div>


                {/* =================================================
                    FILTER PANEL
                ================================================= */}

                <section
                    className="filter-panel"
                    aria-label="Product filters"
                >


                    <div className="filter-section-title">


                        <div>

                            <h2>
                                Search Filters
                            </h2>


                            <p>

                                {queryFromUrl
                                    ? `Filtering results for "${queryFromUrl}"`
                                    : "Choose the options you want and apply them."}

                            </p>

                        </div>


                        <button
                            type="button"
                            className="clear-filter-button"
                            onClick={
                                clearFilters
                            }
                        >
                            Clear All
                        </button>


                    </div>


                    {/* FILTER GRID */}

                    <div className="filter-grid">


                        {/* CATEGORY */}

                        <label className="filter-control">

                            <span>
                                Category
                            </span>


                            <select
                                value={
                                    selectedCategory
                                }
                                onChange={(event) =>
                                    setSelectedCategory(
                                        event.target.value
                                    )
                                }
                            >

                                {categories.map(
                                    (category) => (

                                        <option
                                            key={category}
                                            value={category}
                                        >
                                            {category}
                                        </option>

                                    )
                                )}

                            </select>

                        </label>


                        {/* BRAND */}

                        <label className="filter-control">

                            <span>
                                Brand
                            </span>


                            <select
                                value={
                                    selectedBrand
                                }
                                onChange={(event) =>
                                    setSelectedBrand(
                                        event.target.value
                                    )
                                }
                            >

                                {brands.map(
                                    (brand) => (

                                        <option
                                            key={brand}
                                            value={brand}
                                        >
                                            {brand}
                                        </option>

                                    )
                                )}

                            </select>

                        </label>


                        {/* PRICE */}

                        <div className="filter-control price-filter-control">


                            <div className="price-label-row">

                                <span>
                                    Price Range
                                </span>


                                <small>
                                    Enter amount
                                </small>

                            </div>


                            <div className="price-input-row">


                                <div className="price-input-wrap">

                                    <span>
                                        ₹
                                    </span>


                                    <input
                                        type="number"
                                        min="0"
                                        max="500000"
                                        step="100"
                                        placeholder="Min"
                                        value={minPrice}
                                        onChange={(event) =>
                                            setMinPrice(
                                                event.target.value
                                            )
                                        }
                                        onKeyDown={(event) => {

                                            if (
                                                event.key ===
                                                "Enter"
                                            ) {

                                                applyFilters();
                                            }
                                        }}
                                    />

                                </div>


                                <span className="price-separator">
                                    to
                                </span>


                                <div className="price-input-wrap">

                                    <span>
                                        ₹
                                    </span>


                                    <input
                                        type="number"
                                        min="0"
                                        max="500000"
                                        step="100"
                                        placeholder="Max"
                                        value={maxPrice}
                                        onChange={(event) =>
                                            setMaxPrice(
                                                event.target.value
                                            )
                                        }
                                        onKeyDown={(event) => {

                                            if (
                                                event.key ===
                                                "Enter"
                                            ) {

                                                applyFilters();
                                            }
                                        }}
                                    />

                                </div>


                            </div>

                        </div>


                        {/* RATING */}

                        <label className="filter-control">

                            <span>
                                Minimum Rating
                            </span>


                            <select
                                value={
                                    minRating
                                }
                                onChange={(event) =>
                                    setMinRating(
                                        event.target.value
                                    )
                                }
                            >

                                <option value="0">
                                    All Ratings
                                </option>


                                <option value="4">
                                    4★ & above
                                </option>


                                <option value="4.5">
                                    4.5★ & above
                                </option>


                                <option value="4.7">
                                    4.7★ & above
                                </option>

                            </select>

                        </label>


                        {/* AVAILABILITY */}

                        <label className="filter-control">

                            <span>
                                Availability
                            </span>


                            <select
                                value={
                                    availability
                                }
                                onChange={(event) =>
                                    setAvailability(
                                        event.target.value
                                    )
                                }
                            >

                                <option value="All">
                                    All Products
                                </option>


                                <option value="In Stock">
                                    In Stock
                                </option>


                                <option value="Out of Stock">
                                    Out of Stock
                                </option>

                            </select>

                        </label>


                        {/* SORT */}

                        <label className="filter-control">

                            <span>
                                Sort By
                            </span>


                            <select
                                value={
                                    sortBy
                                }
                                onChange={(event) =>
                                    setSortBy(
                                        event.target.value
                                    )
                                }
                            >

                                <option value="default">
                                    Recommended
                                </option>


                                <option value="price-low">
                                    Price: Low to High
                                </option>


                                <option value="price-high">
                                    Price: High to Low
                                </option>


                                <option value="rating">
                                    Highest Rating
                                </option>


                                <option value="name">
                                    Name: A to Z
                                </option>

                            </select>

                        </label>


                    </div>


                    {/* BUTTONS */}

                    <div className="filter-actions">


                        <button
                            type="button"
                            className="apply-filter-button"
                            onClick={
                                applyFilters
                            }
                        >
                            Apply Filters
                        </button>


                        <button
                            type="button"
                            className="secondary-filter-button"
                            onClick={
                                backToSearch
                            }
                        >
                            Cancel
                        </button>


                    </div>


                </section>


            </main>


            {/* Approved Phase 1.5 Footer */}
            <footer className="home-footer-wrapper" role="contentinfo" aria-label="Site Footer">
                <div className="home-footer-inner">
                    <div className="home-footer-grid">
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
                        </div>
                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Shop &amp; Discover</h3>
                            <ul className="home-footer-links">
                                <li><Link to="/search" className="home-footer-link">All Products</Link></li>
                                <li><Link to="/search?category=Smartphones" className="home-footer-link">Smartphones &amp; 5G</Link></li>
                                <li><Link to="/search?category=Laptops" className="home-footer-link">Laptops &amp; PCs</Link></li>
                                <li><Link to="/search?category=Headphones" className="home-footer-link">Audio &amp; Headphones</Link></li>
                            </ul>
                        </div>
                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Customer Care</h3>
                            <ul className="home-footer-links">
                                <li><Link to="/support" className="home-footer-link">Help Center &amp; FAQs</Link></li>
                                <li><Link to="/orders" className="home-footer-link">Track Active Orders</Link></li>
                                <li><Link to="/orders" className="home-footer-link">Order History</Link></li>
                            </ul>
                        </div>
                        <div className="home-footer-col">
                            <h3 className="home-footer-heading">Account &amp; Shortcuts</h3>
                            <ul className="home-footer-links">
                                <li><Link to="/account" className="home-footer-link">My Profile</Link></li>
                                <li><Link to="/wishlist" className="home-footer-link">Saved Wishlist</Link></li>
                                <li><Link to="/cart" className="home-footer-link">Shopping Cart</Link></li>
                            </ul>
                        </div>
                    </div>
                    <hr className="home-footer-divider" />
                    <div className="home-footer-bottom">
                        <p className="home-footer-copyright">
                            © 2026 ShopKart. All rights reserved.
                        </p>
                    </div>
                </div>
            </footer>


        </div>
    );
}


export default FilterProducts;