import { useEffect, useMemo, useRef, useState } from "react";
import initialProducts from "../../data/products";
import API_BASE_URL from "../../config/api";
import { clearProductsCache } from "../../api/products";
import { deleteProductOnServer, getAdminAuthHeader } from "../../utils_admin";

const emptyProduct = {
    title: "",
    description: "",
    category: "",
    sku: "",
    price: "",
    discountPrice: "",
    stock: "",
    brand: "",
    images: [],
    colors: "",
    storages: "",
    highlights: "",
    warrantyDuration: "1 Year Brand Warranty",
    warrantyProvider: "",
    warrantyCoverage: "Brand warranty against manufacturing defects",
    origin: "India",
    modelNumber: "",
    display: "",
    processor: "",
    ram: "",
    battery: "",
    exchangeAvailable: true,
    exchangeDays: "7",
    exchangeConditions: "Product must be in original condition with packaging and accessories."
};

const normalizeProduct = (product) => {
    const productName = product.title || product.name || product.productName || "";

    const productImage = Array.isArray(product.images)
        ? product.images
        : product.image
            ? [product.image]
            : [];

    /*
     * Customer side uses:
     * price = selling price
     * oldPrice = original MRP
     *
     * Admin uses:
     * price = original MRP
     * discountPrice = selling price
     */
    const originalPrice = product.oldPrice ?? product.price ?? 0;
    const sellingPrice = product.discountPrice ?? product.price ?? 0;

    return {
        ...product,
        id: product.id ?? product._id ?? Date.now(),
        title: productName,
        name: productName,
        productName: productName,
        description: product.description || "",
        category: product.category || "",
        sku: product.sku || "",
        brand: product.brand || "",
        price: originalPrice,
        discountPrice: sellingPrice,
        stock: product.stock ?? 0,
        images: productImage,
        oldPrice: originalPrice,
        image: product.image || productImage[0] || ""
    };
};

function AdminProducts() {
    const [products, setProducts] = useState([]);
    const [productsLoaded, setProductsLoaded] = useState(false);
    const [isLoadingServer, setIsLoadingServer] = useState(false);
    const [form, setForm] = useState(emptyProduct);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [imagePreviews, setImagePreviews] = useState([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [alertFeedback, setAlertFeedback] = useState(null); // { type: 'success' | 'error', message: '' }

    const fileInputRef = useRef(null);
    const formTopRef = useRef(null);

    // Search, Filters & Sorting
    const [productSearch, setProductSearch] = useState("");
    const [selectedCategory, setSelectedCategory] = useState("");
    const [selectedBrand, setSelectedBrand] = useState("");
    const [stockFilter, setStockFilter] = useState("");
    const [sortBy, setSortBy] = useState("newest");
    const [viewMode, setViewMode] = useState("table"); // 'table' or 'grid'

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    /*
     * LOAD PRODUCTS
     * Safe asynchronous load adhering to React 19 immutability & effect rules.
     */
    useEffect(() => {
        let isMounted = true;

        const loadInitial = () => {
            let loadedProducts = null;

            // 1. Load Admin Products cache
            try {
                const savedAdminProducts = localStorage.getItem("shopkartAdminProducts");
                if (savedAdminProducts) {
                    const parsed = JSON.parse(savedAdminProducts);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        loadedProducts = parsed.map(normalizeProduct);
                    }
                }
            } catch (error) {
                console.error("Unable to load admin products:", error);
            }

            // 2. Load Customer Products cache
            if (!loadedProducts) {
                try {
                    const savedProducts = localStorage.getItem("shopkartProducts");
                    if (savedProducts) {
                        const parsed = JSON.parse(savedProducts);
                        if (Array.isArray(parsed) && parsed.length > 0) {
                            loadedProducts = parsed.map(normalizeProduct);
                        }
                    }
                } catch (error) {
                    console.error("Unable to load customer products:", error);
                }
            }

            // 3. Fallback to default catalog
            if (!loadedProducts) {
                loadedProducts = initialProducts.map(normalizeProduct);
            }

            if (isMounted) {
                setProducts(loadedProducts);
                setProductsLoaded(true);
            }

            // Synchronize with live MongoDB backend
            setIsLoadingServer(true);
            fetch(`${API_BASE_URL}/api/products`)
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    if (isMounted && Array.isArray(data?.products) && data.products.length > 0) {
                        const serverProducts = data.products.map(normalizeProduct);
                        setProducts(serverProducts);
                    }
                })
                .catch((err) => {
                    console.warn("MongoDB products sync warning:", err.message);
                })
                .finally(() => {
                    if (isMounted) setIsLoadingServer(false);
                });
        };

        const timer = setTimeout(loadInitial, 0);
        return () => {
            isMounted = false;
            clearTimeout(timer);
        };
    }, []);

    /*
     * SAVE PRODUCTS TO LOCAL STORAGE & DISPATCH STOREFRONT EVENTS
     */
    useEffect(() => {
        if (!productsLoaded || products.length === 0) {
            return;
        }

        try {
            localStorage.setItem("shopkartAdminProducts", JSON.stringify(products));
            localStorage.setItem("shopkartProducts", JSON.stringify(products));
            window.dispatchEvent(new Event("shopkart-products-updated"));
        } catch (e) {
            console.error("Failed to write products to localStorage:", e);
        }
    }, [products, productsLoaded]);

    const getStockQuantity = (product) => {
        if (typeof product.stock === "object" && product.stock !== null) {
            return Number(product.stock.quantity ?? 0);
        }
        return Number(product.stock ?? 0);
    };

    const categories = useMemo(() => {
        return [
            ...new Set(
                products
                    .map((product) => String(product.category || "").trim())
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b));
    }, [products]);

    const brands = useMemo(() => {
        return [
            ...new Set(
                products
                    .map((product) => String(product.brand || "").trim())
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b));
    }, [products]);

    // Filtered & Sorted Products
    const filteredProducts = useMemo(() => {
        const query = productSearch.trim().toLowerCase();

        const filtered = products.filter((product) => {
            const productName = product.title || product.name || product.productName || "";
            const searchableValues = [
                productName,
                product.sku,
                product.category,
                product.brand,
                product.id,
                product.productId
            ];

            const matchesSearch =
                !query ||
                searchableValues.some((value) =>
                    String(value ?? "").toLowerCase().includes(query)
                );

            const matchesCategory =
                !selectedCategory ||
                String(product.category || "").toLowerCase() === selectedCategory.toLowerCase();

            const matchesBrand =
                !selectedBrand ||
                String(product.brand || "").toLowerCase() === selectedBrand.toLowerCase();

            const stock = getStockQuantity(product);
            const matchesStock =
                !stockFilter ||
                (stockFilter === "in" && stock > 5) ||
                (stockFilter === "low" && stock > 0 && stock <= 5) ||
                (stockFilter === "out" && stock <= 0);

            return matchesSearch && matchesCategory && matchesBrand && matchesStock;
        });

        // Sorting
        return filtered.sort((a, b) => {
            const priceA = Number(a.discountPrice ?? a.price ?? 0);
            const priceB = Number(b.discountPrice ?? b.price ?? 0);
            const stockA = getStockQuantity(a);
            const stockB = getStockQuantity(b);
            const nameA = String(a.title || a.name || "");
            const nameB = String(b.title || b.name || "");

            switch (sortBy) {
                case "price-asc":
                    return priceA - priceB;
                case "price-desc":
                    return priceB - priceA;
                case "stock-asc":
                    return stockA - stockB;
                case "stock-desc":
                    return stockB - stockA;
                case "name-asc":
                    return nameA.localeCompare(nameB);
                case "name-desc":
                    return nameB.localeCompare(nameA);
                case "newest":
                default:
                    return (b.id || 0) > (a.id || 0) ? 1 : -1;
            }
        });
    }, [products, productSearch, selectedCategory, selectedBrand, stockFilter, sortBy]);

    // Reset page to 1 whenever filters change without cascading renders
    useEffect(() => {
        const timer = setTimeout(() => {
            setCurrentPage(1);
        }, 0);
        return () => clearTimeout(timer);
    }, [productSearch, selectedCategory, selectedBrand, stockFilter, sortBy]);

    // Pagination Slicing
    const totalItems = filteredProducts.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const startIndex = (safeCurrentPage - 1) * pageSize;
    const paginatedProducts = useMemo(() => {
        return filteredProducts.slice(startIndex, startIndex + pageSize);
    }, [filteredProducts, startIndex, pageSize]);

    const clearProductFilters = () => {
        setProductSearch("");
        setSelectedCategory("");
        setSelectedBrand("");
        setStockFilter("");
        setSortBy("newest");
    };

    const handleInputChange = (event) => {
        const { name, value, type, checked } = event.target;
        setForm((prev) => ({
            ...prev,
            [name]: type === "checkbox" ? checked : value
        }));
    };

    const handleImageUpload = (event) => {
        const files = Array.from(event.target.files || []);
        if (files.length === 0) return;

        const imagePromises = files.map((file) => {
            return new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(new Error("Unable to read image"));
                reader.readAsDataURL(file);
            });
        });

        Promise.all(imagePromises)
            .then((newImages) => {
                const updatedImages = [...form.images, ...newImages];
                setForm((prev) => ({ ...prev, images: updatedImages }));
                setImagePreviews(updatedImages);
            })
            .catch((error) => {
                console.error("Image upload error:", error);
                setAlertFeedback({ type: "error", message: "Failed to upload image file." });
            });

        event.target.value = "";
    };

    const handleRemoveImage = (imageIndex) => {
        const updatedImages = form.images.filter((_, index) => index !== imageIndex);
        setForm((prev) => ({ ...prev, images: updatedImages }));
        setImagePreviews(updatedImages);
    };

    const resetForm = () => {
        setForm(emptyProduct);
        setImagePreviews([]);
        setEditingId(null);
        setShowForm(false);
        setIsSubmitting(false);
        if (fileInputRef.current) {
            fileInputRef.current.value = "";
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (!form.title.trim()) {
            setAlertFeedback({ type: "error", message: "Product title is required." });
            return;
        }

        const sellingPriceNum = Number(form.discountPrice || form.price || 0);
        const originalPriceNum = Number(form.price || form.discountPrice || 0);
        const stockNum = Number(form.stock || 0);

        if (sellingPriceNum < 0 || originalPriceNum < 0) {
            setAlertFeedback({ type: "error", message: "Prices cannot be negative." });
            return;
        }
        if (stockNum < 0) {
            setAlertFeedback({ type: "error", message: "Stock quantity cannot be negative." });
            return;
        }

        setIsSubmitting(true);
        setAlertFeedback(null);

        const options = { ...(form.options || {}) };
        if (form.colors && typeof form.colors === "string" && form.colors.trim()) {
            options.Color = form.colors.split(",").map((c) => c.trim()).filter(Boolean);
        }
        if (form.storages && typeof form.storages === "string" && form.storages.trim()) {
            options.Storage = form.storages.split(",").map((s) => s.trim()).filter(Boolean);
        }

        const specifications = {
            ...(form.specifications || {}),
            Warranty: form.warrantyDuration || "1 Year Brand Warranty",
            Origin: form.origin || "India",
            "Model Number": form.modelNumber || form.sku || "",
            ...(form.display ? { Display: form.display } : {}),
            ...(form.processor ? { Processor: form.processor } : {}),
            ...(form.ram ? { RAM: form.ram } : {}),
            ...(form.storages ? { Storage: form.storages } : {}),
            ...(form.battery ? { Battery: form.battery } : {})
        };

        const warranty = {
            duration: form.warrantyDuration || "1 Year Brand Warranty",
            provider: form.warrantyProvider || form.brand || "Brand Warranty",
            coverage: form.warrantyCoverage || "Manufacturer defects and component failure",
            claimProcess: "Contact authorized brand service center or initiate via ShopKart Help Center"
        };

        const manufacturer = {
            name: form.brand || "Manufacturer",
            brand: form.brand,
            model: form.modelNumber || form.sku,
            origin: form.origin || "India",
            contact: `support@${String(form.brand || "shopkart").toLowerCase().replace(/[^a-z0-9]/g, "")}.com`
        };

        const exchangePolicy = {
            available: form.exchangeAvailable !== false,
            windowDays: Number(form.exchangeDays) || 7,
            conditions: form.exchangeConditions || "Product must be intact with original packaging and accessories.",
            fee: 0
        };

        const highlightsList = form.highlights && typeof form.highlights === "string"
            ? form.highlights.split(/[\n,]+/).map((h) => h.trim()).filter(Boolean)
            : Array.isArray(form.highlights) ? form.highlights : [];

        const preparedProduct = {
            ...form,
            title: form.title.trim(),
            name: form.title.trim(),
            productName: form.title.trim(),
            price: originalPriceNum,
            discountPrice: sellingPriceNum,
            oldPrice: originalPriceNum,
            originalPrice: originalPriceNum,
            stock: stockNum,
            image: form.images?.[0] || "",
            images: Array.isArray(form.images) ? form.images : [],
            options,
            specifications,
            warranty,
            manufacturer,
            exchangePolicy,
            highlights: highlightsList
        };

        try {
            if (editingId !== null) {
                const targetProd = products.find(
                    (p) => String(p.id) === String(editingId) || String(p._id) === String(editingId) || String(p.productId) === String(editingId)
                );
                const serverId = targetProd?._id || targetProd?.productId || editingId;

                const res = await fetch(`${API_BASE_URL}/api/products/${encodeURIComponent(serverId)}`, {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        ...getAdminAuthHeader()
                    },
                    body: JSON.stringify(preparedProduct)
                });

                const resData = await res.json().catch(() => ({}));
                if (!res.ok) {
                    throw new Error(resData.message || `Server returned ${res.status} while updating product`);
                }
                const savedProd = resData.product || preparedProduct;
                clearProductsCache();
                window.dispatchEvent(new Event("shopkart-products-updated"));

                const updatedProducts = products.map((product) => {
                    if (String(product.id) === String(editingId) || String(product._id) === String(editingId)) {
                        return {
                            ...product,
                            ...savedProd
                        };
                    }
                    return product;
                });

                setProducts(updatedProducts);
                setAlertFeedback({
                    type: "success",
                    message: `Product "${preparedProduct.title}" updated successfully in MongoDB!`
                });
            } else {
                const res = await fetch(`${API_BASE_URL}/api/products`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        ...getAdminAuthHeader()
                    },
                    body: JSON.stringify(preparedProduct)
                });

                const data = await res.json().catch(() => ({}));
                if (!res.ok) {
                    throw new Error(data.message || `Server returned ${res.status} while creating product`);
                }
                const savedProduct = data.product || {
                    ...preparedProduct,
                    id: Date.now(),
                    createdAt: new Date().toISOString()
                };
                clearProductsCache();
                window.dispatchEvent(new Event("shopkart-products-updated"));

                setProducts([savedProduct, ...products]);
                setAlertFeedback({
                    type: "success",
                    message: `Product "${preparedProduct.title}" created successfully in MongoDB!`
                });
            }

            resetForm();
        } catch (err) {
            console.error("Error saving product to backend:", err);
            setAlertFeedback({
                type: "error",
                message: `Failed to save product to MongoDB: ${err.message}`
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleEdit = (productId) => {
        const product = products.find((item) => {
            return String(item.id) === String(productId) || String(item._id) === String(productId);
        });

        if (!product) return;

        const productImages = Array.isArray(product.images)
            ? product.images
            : product.image
                ? [product.image]
                : [];

        setEditingId(product.id || product._id || productId);

        setForm({
            ...emptyProduct,
            ...product,
            title: product.title || product.name || "",
            description: product.description || "",
            category: product.category || "",
            sku: product.sku || "",
            brand: product.brand || "",
            price: product.price ?? product.oldPrice ?? "",
            discountPrice: product.discountPrice ?? product.price ?? "",
            stock: product.stock ?? "",
            images: productImages,
            colors: Array.isArray(product.options?.Color || product.options?.color)
                ? (product.options.Color || product.options.color).join(", ")
                : "",
            storages: Array.isArray(product.options?.Storage || product.options?.storage)
                ? (product.options.Storage || product.options.storage).join(", ")
                : (product.specifications?.Storage || ""),
            highlights: Array.isArray(product.highlights)
                ? product.highlights.join("\n")
                : (Array.isArray(product.offerTags) ? product.offerTags.join(", ") : ""),
            warrantyDuration: product.warranty?.duration || product.specifications?.Warranty || "1 Year Brand Warranty",
            warrantyProvider: product.warranty?.provider || product.brand || "",
            warrantyCoverage: product.warranty?.coverage || "",
            origin: product.manufacturer?.origin || product.specifications?.Origin || "India",
            modelNumber: product.manufacturer?.model || product.specifications?.["Model Number"] || product.sku || "",
            display: product.specifications?.Display || "",
            processor: product.specifications?.Processor || "",
            ram: product.specifications?.RAM || "",
            battery: product.specifications?.Battery || "",
            exchangeAvailable: product.exchangePolicy?.available !== false,
            exchangeDays: String(product.exchangePolicy?.windowDays || 7),
            exchangeConditions: product.exchangePolicy?.conditions || ""
        });

        setImagePreviews(productImages);
        setShowForm(true);

        if (formTopRef.current) {
            formTopRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
            window.scrollTo({ top: 0, behavior: "smooth" });
        }
    };

    const handleDelete = async (productId) => {
        const targetProd = products.find(
            (p) => String(p.id) === String(productId) || String(p._id) === String(productId) || String(p.productId) === String(productId)
        );
        const prodName = targetProd?.title || targetProd?.name || "this product";

        const confirmed = window.confirm(`Are you sure you want to delete "${prodName}"? This action will remove it from the catalog.`);
        if (!confirmed) return;

        const serverId = targetProd?._id || targetProd?.productId || productId;

        try {
            await deleteProductOnServer(serverId);
            clearProductsCache();
            window.dispatchEvent(new Event("shopkart-products-updated"));
            setAlertFeedback({ type: "success", message: `Product "${prodName}" deleted successfully.` });
        } catch (err) {
            console.error("Error deleting product from server:", err);
            setAlertFeedback({ type: "error", message: `Error deleting product: ${err.message}` });
        }

        setProducts((prev) =>
            prev.filter(
                (product) => String(product.id) !== String(productId) && String(product._id) !== String(productId)
            )
        );
    };

    return (
        <div className="admin-page">
            {/* Page Header */}
            <div className="admin-page-header" ref={formTopRef}>
                <div>
                    <h1>Product Management</h1>
                    <p>
                        View, search, filter and manage your {products.length} catalog products.
                        {isLoadingServer && <span style={{ marginLeft: "8px", color: "#2563eb", fontSize: "12px", fontWeight: 600 }}>• Syncing with MongoDB...</span>}
                    </p>
                </div>

                <button
                    type="button"
                    className="admin-primary-button"
                    onClick={() => {
                        resetForm();
                        setShowForm(true);
                    }}
                >
                    + Add New Product
                </button>
            </div>

            {/* Alert Feedback Banner */}
            {alertFeedback && (
                <div className={`admin-alert-banner ${alertFeedback.type}`}>
                    <span>
                        {alertFeedback.type === "success" ? "✓ " : "⚠ "}
                        {alertFeedback.message}
                    </span>
                    <button
                        type="button"
                        onClick={() => setAlertFeedback(null)}
                        style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: "16px", fontWeight: "bold" }}
                    >
                        ×
                    </button>
                </div>
            )}

            {/* Product Creation & Editing Form */}
            {showForm && (
                <div className="admin-panel admin-product-editor" style={{ borderLeft: "4px solid #2563eb" }}>
                    <div className="admin-panel-header">
                        <div>
                            <h2>{editingId !== null ? "Edit Product Details" : "Add New Catalog Product"}</h2>
                            <p>Configure product attributes, variants, technical specifications and warranty terms.</p>
                        </div>
                        <button
                            type="button"
                            className="admin-secondary-button"
                            onClick={resetForm}
                            style={{ padding: "6px 12px", fontSize: "12px" }}
                        >
                            Cancel
                        </button>
                    </div>

                    <form className="admin-product-form" onSubmit={handleSubmit}>
                        {/* 1. Basic Details */}
                        <div className="admin-form-section" style={{ gridColumn: "1 / -1" }}>
                            <div className="admin-form-section-header">
                                <h3 className="admin-form-section-title">
                                    📦 1. Basic Product Information
                                </h3>
                            </div>
                            <div className="admin-form-group">
                                <label>
                                    Product Title <span className="admin-input-required">*</span>
                                </label>
                                <input
                                    type="text"
                                    name="title"
                                    className="admin-input"
                                    value={form.title}
                                    onChange={handleInputChange}
                                    placeholder="e.g. Apple iPhone 15 Pro Max (256 GB) - Natural Titanium"
                                    required
                                />
                            </div>

                            <div className="admin-form-row" style={{ marginTop: "12px" }}>
                                <div className="admin-form-group">
                                    <label>Category <span className="admin-input-required">*</span></label>
                                    <input
                                        type="text"
                                        name="category"
                                        className="admin-input"
                                        value={form.category}
                                        onChange={handleInputChange}
                                        placeholder="e.g. Mobiles, Laptops, Electronics"
                                        required
                                    />
                                </div>
                                <div className="admin-form-group">
                                    <label>Brand</label>
                                    <input
                                        type="text"
                                        name="brand"
                                        className="admin-input"
                                        value={form.brand}
                                        onChange={handleInputChange}
                                        placeholder="e.g. Apple, Samsung, Sony"
                                    />
                                </div>
                                <div className="admin-form-group">
                                    <label>SKU / Product ID</label>
                                    <input
                                        type="text"
                                        name="sku"
                                        className="admin-input"
                                        value={form.sku}
                                        onChange={handleInputChange}
                                        placeholder="e.g. SK-IPHONE15-NAT"
                                    />
                                </div>
                            </div>

                            <div className="admin-form-group" style={{ marginTop: "12px" }}>
                                <label>Product Description</label>
                                <textarea
                                    name="description"
                                    className="admin-textarea"
                                    value={form.description}
                                    onChange={handleInputChange}
                                    placeholder="Comprehensive description of product features, build quality, and user experience..."
                                    rows="3"
                                />
                            </div>
                        </div>

                        {/* 2. Pricing & Stock */}
                        <div className="admin-form-section" style={{ gridColumn: "1 / -1" }}>
                            <div className="admin-form-section-header">
                                <h3 className="admin-form-section-title">
                                    💰 2. Pricing & Inventory Level
                                </h3>
                            </div>
                            <div className="admin-form-row">
                                <div className="admin-form-group">
                                    <label>Selling / Discounted Price (₹) <span className="admin-input-required">*</span></label>
                                    <input
                                        type="number"
                                        name="discountPrice"
                                        className="admin-input"
                                        min="0"
                                        value={form.discountPrice}
                                        onChange={handleInputChange}
                                        placeholder="₹ Actual customer price"
                                        required
                                    />
                                    <small style={{ color: "#64748b" }}>This is the active selling price displayed to customers.</small>
                                </div>
                                <div className="admin-form-group">
                                    <label>Original MRP Price (₹)</label>
                                    <input
                                        type="number"
                                        name="price"
                                        className="admin-input"
                                        min="0"
                                        value={form.price}
                                        onChange={handleInputChange}
                                        placeholder="₹ Original printed MRP"
                                    />
                                    <small style={{ color: "#64748b" }}>Strikethrough reference price for discount display.</small>
                                </div>
                                <div className="admin-form-group">
                                    <label>Available Stock Units <span className="admin-input-required">*</span></label>
                                    <input
                                        type="number"
                                        name="stock"
                                        className="admin-input"
                                        min="0"
                                        value={form.stock}
                                        onChange={handleInputChange}
                                        placeholder="Total quantity"
                                        required
                                    />
                                    <small style={{ color: "#64748b" }}>≤ 5 triggers low stock warning; 0 is out of stock.</small>
                                </div>
                            </div>
                        </div>

                        {/* 3. Product Variants */}
                        <div className="admin-form-section" style={{ gridColumn: "1 / -1" }}>
                            <div className="admin-form-section-header">
                                <h3 className="admin-form-section-title">
                                    🎨 3. Product Options & Variants (Colors & Sizes)
                                </h3>
                            </div>
                            <div className="admin-form-row">
                                <div className="admin-form-group">
                                    <label>Available Colors (comma separated)</label>
                                    <input
                                        type="text"
                                        name="colors"
                                        className="admin-input"
                                        value={form.colors}
                                        onChange={handleInputChange}
                                        placeholder="e.g. Natural Titanium, Blue Titanium, Black, White"
                                    />
                                </div>
                                <div className="admin-form-group">
                                    <label>Storage / Size Options (comma separated)</label>
                                    <input
                                        type="text"
                                        name="storages"
                                        className="admin-input"
                                        value={form.storages}
                                        onChange={handleInputChange}
                                        placeholder="e.g. 128 GB, 256 GB, 512 GB, 1 TB"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* 4. Technical Specifications */}
                        <div className="admin-form-section" style={{ gridColumn: "1 / -1" }}>
                            <div className="admin-form-section-header">
                                <h3 className="admin-form-section-title">
                                    ⚙️ 4. Technical Specifications & Origin
                                </h3>
                            </div>
                            <div className="admin-form-row">
                                <div className="admin-form-group">
                                    <label>Model Number</label>
                                    <input
                                        type="text"
                                        name="modelNumber"
                                        className="admin-input"
                                        value={form.modelNumber}
                                        onChange={handleInputChange}
                                        placeholder="e.g. A3106, SM-S928B"
                                    />
                                </div>
                                <div className="admin-form-group">
                                    <label>Country of Origin</label>
                                    <input
                                        type="text"
                                        name="origin"
                                        className="admin-input"
                                        value={form.origin}
                                        onChange={handleInputChange}
                                        placeholder="e.g. India, Vietnam, South Korea"
                                    />
                                </div>
                                <div className="admin-form-group">
                                    <label>Display Specification</label>
                                    <input
                                        type="text"
                                        name="display"
                                        className="admin-input"
                                        value={form.display}
                                        onChange={handleInputChange}
                                        placeholder="e.g. 6.7 inch Super Retina XDR OLED"
                                    />
                                </div>
                            </div>
                            <div className="admin-form-row" style={{ marginTop: "12px" }}>
                                <div className="admin-form-group">
                                    <label>Processor / Chipset</label>
                                    <input
                                        type="text"
                                        name="processor"
                                        className="admin-input"
                                        value={form.processor}
                                        onChange={handleInputChange}
                                        placeholder="e.g. Apple A17 Pro / Snapdragon 8 Gen 3"
                                    />
                                </div>
                                <div className="admin-form-group">
                                    <label>RAM Capacity</label>
                                    <input
                                        type="text"
                                        name="ram"
                                        className="admin-input"
                                        value={form.ram}
                                        onChange={handleInputChange}
                                        placeholder="e.g. 8 GB, 16 GB"
                                    />
                                </div>
                                <div className="admin-form-group">
                                    <label>Battery Capacity</label>
                                    <input
                                        type="text"
                                        name="battery"
                                        className="admin-input"
                                        value={form.battery}
                                        onChange={handleInputChange}
                                        placeholder="e.g. 4422 mAh / 5000 mAh"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* 5. Warranty & Exchange */}
                        <div className="admin-form-section" style={{ gridColumn: "1 / -1" }}>
                            <div className="admin-form-section-header">
                                <h3 className="admin-form-section-title">
                                    🛡️ 5. Warranty & Exchange Policy
                                </h3>
                            </div>
                            <div className="admin-form-row">
                                <div className="admin-form-group">
                                    <label>Warranty Duration</label>
                                    <input
                                        type="text"
                                        name="warrantyDuration"
                                        className="admin-input"
                                        value={form.warrantyDuration}
                                        onChange={handleInputChange}
                                        placeholder="e.g. 1 Year Brand Warranty"
                                    />
                                </div>
                                <div className="admin-form-group">
                                    <label>Warranty Provider</label>
                                    <input
                                        type="text"
                                        name="warrantyProvider"
                                        className="admin-input"
                                        value={form.warrantyProvider}
                                        onChange={handleInputChange}
                                        placeholder="e.g. Apple India / Samsung Electronics"
                                    />
                                </div>
                                <div className="admin-form-group">
                                    <label>Exchange Window (Days)</label>
                                    <input
                                        type="number"
                                        name="exchangeDays"
                                        className="admin-input"
                                        min="0"
                                        max="30"
                                        value={form.exchangeDays}
                                        onChange={handleInputChange}
                                        placeholder="7"
                                    />
                                </div>
                            </div>
                            <div className="admin-form-group" style={{ marginTop: "12px" }}>
                                <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontWeight: 600 }}>
                                    <input
                                        type="checkbox"
                                        name="exchangeAvailable"
                                        checked={form.exchangeAvailable}
                                        onChange={handleInputChange}
                                    />
                                    Enable customer exchange & returns for this item
                                </label>
                            </div>
                            <div className="admin-form-group" style={{ marginTop: "12px" }}>
                                <label>Highlights / Key Selling Points (one per line)</label>
                                <textarea
                                    name="highlights"
                                    className="admin-textarea"
                                    rows="3"
                                    value={form.highlights}
                                    onChange={handleInputChange}
                                    placeholder="Aerospace-grade titanium design&#10;A17 Pro chip with 6-core GPU&#10;Action button with customized shortcuts"
                                />
                            </div>
                        </div>

                        {/* 6. Product Images */}
                        <div className="admin-image-upload-section">
                            <div className="admin-form-group">
                                <label>Product Images</label>
                                <div
                                    className="admin-image-upload-box"
                                    onClick={() => fileInputRef.current?.click()}
                                    style={{ cursor: "pointer" }}
                                >
                                    <div className="admin-image-upload-icon">+</div>
                                    <strong>Upload Product Images</strong>
                                    <span>Click here to select high-resolution images from your computer</span>
                                    <small>Supported formats: JPG, PNG, WEBP</small>
                                </div>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    multiple
                                    className="admin-hidden-file-input"
                                    onChange={handleImageUpload}
                                />
                            </div>

                            {imagePreviews.length > 0 && (
                                <div className="admin-image-preview-section">
                                    <div className="admin-image-preview-title">
                                        Uploaded Images ({imagePreviews.length}) — First image is primary thumbnail
                                    </div>
                                    <div className="admin-image-preview-grid">
                                        {imagePreviews.map((image, index) => (
                                            <div className="admin-image-preview-card" key={`${image}-${index}`}>
                                                <img src={image} alt={`Product preview ${index + 1}`} />
                                                {index === 0 && (
                                                    <span style={{
                                                        position: "absolute",
                                                        bottom: "4px",
                                                        left: "4px",
                                                        background: "#2563eb",
                                                        color: "#fff",
                                                        fontSize: "9.5px",
                                                        padding: "2px 5px",
                                                        borderRadius: "4px",
                                                        fontWeight: 700
                                                    }}>
                                                        PRIMARY
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    className="admin-image-remove-button"
                                                    onClick={() => handleRemoveImage(index)}
                                                    title="Remove image"
                                                >
                                                    ×
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Form Submit Actions */}
                        <div className="admin-form-actions" style={{ gridColumn: "1 / -1", marginTop: "16px" }}>
                            <button type="button" className="admin-secondary-button" onClick={resetForm} disabled={isSubmitting}>
                                Cancel
                            </button>
                            <button type="submit" className="admin-primary-button" disabled={isSubmitting}>
                                {isSubmitting
                                    ? "Saving to MongoDB..."
                                    : editingId !== null
                                        ? "Update Product"
                                        : "Save Product to Catalog"
                                }
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Catalog Panel */}
            <div className="admin-panel">
                <div className="admin-panel-header">
                    <div>
                        <h2>Catalog Directory</h2>
                        <p>
                            Showing {filteredProducts.length} matching products of {products.length} total.
                        </p>
                    </div>
                </div>

                {/* Filter and Search Bar */}
                <div className="admin-product-filter-panel">
                    <div className="admin-product-filter-heading">
                        <div>
                            <h3>Search & Filter Products</h3>
                            <p>Refine catalog by keyword, department, brand or inventory availability.</p>
                        </div>
                        <button
                            type="button"
                            className="admin-clear-filter-button"
                            onClick={clearProductFilters}
                        >
                            Reset Filters
                        </button>
                    </div>

                    <div className="admin-product-search-wrapper">
                        <span className="admin-product-search-icon">🔎</span>
                        <input
                            type="text"
                            className="admin-product-search-input"
                            value={productSearch}
                            onChange={(event) => setProductSearch(event.target.value)}
                            placeholder="Search by product name, SKU, category, brand, or product ID..."
                        />
                    </div>

                    <div className="admin-product-filter-grid">
                        <div className="admin-filter-group">
                            <label>Category</label>
                            <select
                                value={selectedCategory}
                                onChange={(event) => setSelectedCategory(event.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="">All Categories ({categories.length})</option>
                                {categories.map((category) => (
                                    <option key={category} value={category}>
                                        {category}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="admin-filter-group">
                            <label>Brand</label>
                            <select
                                value={selectedBrand}
                                onChange={(event) => setSelectedBrand(event.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="">All Brands ({brands.length})</option>
                                {brands.map((brand) => (
                                    <option key={brand} value={brand}>
                                        {brand}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="admin-filter-group">
                            <label>Stock Availability</label>
                            <select
                                value={stockFilter}
                                onChange={(event) => setStockFilter(event.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="">All Inventory Levels</option>
                                <option value="in">In Stock (&gt; 5 units)</option>
                                <option value="low">Low Stock (1–5 units)</option>
                                <option value="out">Out of Stock (0 units)</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Catalog Controls Toolbar (View Toggle & Sorter) */}
                <div className="admin-catalog-toolbar">
                    <div className="admin-catalog-meta">
                        Displaying <strong>{totalItems > 0 ? startIndex + 1 : 0}–{Math.min(startIndex + pageSize, totalItems)}</strong> of <strong>{totalItems}</strong> products
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <label style={{ fontSize: "12px", fontWeight: 600, color: "#64748b" }}>Sort By:</label>
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="admin-filter-select"
                                style={{ height: "34px", padding: "0 8px", fontSize: "12px" }}
                            >
                                <option value="newest">Newest First</option>
                                <option value="price-asc">Price: Low to High</option>
                                <option value="price-desc">Price: High to Low</option>
                                <option value="stock-asc">Stock: Low to High</option>
                                <option value="stock-desc">Stock: High to Low</option>
                                <option value="name-asc">Name: A to Z</option>
                                <option value="name-desc">Name: Z to A</option>
                            </select>
                        </div>

                        <div className="admin-view-toggle">
                            <button
                                type="button"
                                className={`admin-view-btn ${viewMode === "table" ? "active" : ""}`}
                                onClick={() => setViewMode("table")}
                                title="Table View"
                            >
                                <span>☰</span> Table
                            </button>
                            <button
                                type="button"
                                className={`admin-view-btn ${viewMode === "grid" ? "active" : ""}`}
                                onClick={() => setViewMode("grid")}
                                title="Grid View"
                            >
                                <span>⊞</span> Grid
                            </button>
                        </div>
                    </div>
                </div>

                {/* Empty State */}
                {filteredProducts.length === 0 ? (
                    <div className="admin-empty-state">
                        <div className="admin-empty-icon">📦</div>
                        <h3>No matching products found</h3>
                        <p>Try adjusting your search query or reset the category and stock filters.</p>
                        <button
                            type="button"
                            className="admin-secondary-button"
                            onClick={clearProductFilters}
                            style={{ marginTop: "12px" }}
                        >
                            Reset All Filters
                        </button>
                    </div>
                ) : viewMode === "table" ? (
                    /* Table Presentation Mode */
                    <div className="admin-table-wrapper">
                        <table className="admin-product-table">
                            <thead>
                                <tr>
                                    <th>Product</th>
                                    <th>SKU</th>
                                    <th>Category</th>
                                    <th>Selling Price</th>
                                    <th>Original MRP</th>
                                    <th>Stock</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedProducts.map((product) => {
                                    const images = Array.isArray(product.images)
                                        ? product.images
                                        : product.image
                                            ? [product.image]
                                            : [];
                                    const thumb = images[0] || "";
                                    const title = product.title || product.name || "Untitled Product";
                                    const sellingPrice = product.discountPrice ?? product.price ?? 0;
                                    const originalPrice = product.price ?? product.oldPrice ?? 0;
                                    const stock = getStockQuantity(product);
                                    const statusClass = stock <= 0 ? "out-of-stock" : stock <= 5 ? "low-stock" : "in-stock";
                                    const statusText = stock <= 0 ? "Out of Stock" : stock <= 5 ? "Low Stock" : "In Stock";
                                    const prodId = product.id ?? product._id;

                                    return (
                                        <tr key={prodId}>
                                            <td>
                                                <div className="admin-prod-cell-main">
                                                    <div className="admin-prod-thumb-wrap">
                                                        {thumb ? (
                                                            <img src={thumb} alt={title} className="admin-prod-thumb" />
                                                        ) : (
                                                            <div className="admin-prod-no-thumb">NO IMG</div>
                                                        )}
                                                    </div>
                                                    <div className="admin-prod-meta">
                                                        <span className="admin-prod-title" title={title}>
                                                            {title}
                                                        </span>
                                                        <span className="admin-prod-subtitle">
                                                            {product.brand ? `Brand: ${product.brand}` : "No brand specified"}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td>
                                                <span className="admin-sku-pill">
                                                    {product.sku || "—"}
                                                </span>
                                            </td>
                                            <td>
                                                <span className="admin-cat-pill">
                                                    {product.category || "General"}
                                                </span>
                                            </td>
                                            <td>
                                                <strong style={{ color: "#0f172a", fontSize: "14px" }}>
                                                    ₹{Number(sellingPrice).toLocaleString("en-IN")}
                                                </strong>
                                            </td>
                                            <td>
                                                {Number(originalPrice) > Number(sellingPrice) ? (
                                                    <del style={{ color: "#94a3b8", fontSize: "12px" }}>
                                                        ₹{Number(originalPrice).toLocaleString("en-IN")}
                                                    </del>
                                                ) : (
                                                    <span style={{ color: "#94a3b8", fontSize: "12px" }}>—</span>
                                                )}
                                            </td>
                                            <td>
                                                <strong style={{
                                                    fontSize: "13.5px",
                                                    color: stock <= 0 ? "#ef4444" : stock <= 5 ? "#d97706" : "#059669"
                                                }}>
                                                    {stock} units
                                                </strong>
                                            </td>
                                            <td>
                                                <span className={`admin-stock-badge ${statusClass}`}>
                                                    {statusText}
                                                </span>
                                            </td>
                                            <td>
                                                <div style={{ display: "flex", gap: "6px" }}>
                                                    <button
                                                        type="button"
                                                        className="admin-edit-button"
                                                        onClick={() => handleEdit(prodId)}
                                                    >
                                                        Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="admin-delete-button"
                                                        onClick={() => handleDelete(prodId)}
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    /* Grid / Card Presentation Mode */
                    <div className="admin-product-grid">
                        {paginatedProducts.map((product) => {
                            const images = Array.isArray(product.images)
                                ? product.images
                                : product.image
                                    ? [product.image]
                                    : [];
                            const productTitle = product.title || product.name || "Untitled Product";
                            const sellingPrice = product.discountPrice ?? product.price ?? 0;
                            const originalPrice = product.price ?? product.oldPrice ?? 0;
                            const stock = getStockQuantity(product);
                            const statusClass = stock <= 0 ? "out-of-stock" : stock <= 5 ? "low-stock" : "in-stock";
                            const statusText = stock <= 0 ? "Out of Stock" : stock <= 5 ? "Low Stock" : "In Stock";
                            const prodId = product.id ?? product._id;

                            return (
                                <div className="admin-product-card" key={prodId}>
                                    <div className="admin-product-image-area">
                                        {images.length > 0 ? (
                                            <img
                                                src={images[0]}
                                                alt={productTitle}
                                                className="admin-product-main-image"
                                            />
                                        ) : (
                                            <div className="admin-product-no-image">No Image</div>
                                        )}

                                        {images.length > 1 && (
                                            <div className="admin-product-image-count">
                                                +{images.length - 1}
                                            </div>
                                        )}

                                        <div style={{ position: "absolute", top: "10px", right: "10px" }}>
                                            <span className={`admin-stock-badge ${statusClass}`}>
                                                {statusText}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="admin-product-card-content" style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "6px" }}>
                                            <span className="admin-cat-pill">
                                                {product.category || "Uncategorized"}
                                            </span>
                                            {product.sku && (
                                                <span className="admin-sku-pill" style={{ fontSize: "10.5px" }}>
                                                    {product.sku}
                                                </span>
                                            )}
                                        </div>

                                        <h3 title={productTitle} style={{ minHeight: "42px" }}>
                                            {productTitle}
                                        </h3>

                                        <p className="admin-product-brand">
                                            {product.brand ? `Brand: ${product.brand}` : "No brand specified"}
                                        </p>

                                        <div className="admin-product-price-row" style={{ marginTop: "auto" }}>
                                            <strong>₹{Number(sellingPrice).toLocaleString("en-IN")}</strong>
                                            {Number(originalPrice) > Number(sellingPrice) && (
                                                <del style={{ color: "#94a3b8", fontSize: "12px", marginLeft: "6px" }}>
                                                    ₹{Number(originalPrice).toLocaleString("en-IN")}
                                                </del>
                                            )}
                                        </div>

                                        <div className="admin-product-stock" style={{ marginBottom: "12px" }}>
                                            <span>Available Stock:</span>
                                            <strong style={{ marginLeft: "4px" }}>{stock} units</strong>
                                        </div>

                                        <div className="admin-product-card-actions">
                                            <button
                                                type="button"
                                                className="admin-edit-button"
                                                onClick={() => handleEdit(prodId)}
                                                style={{ flex: 1 }}
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                className="admin-delete-button"
                                                onClick={() => handleDelete(prodId)}
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                {/* Pagination Controls */}
                {totalItems > 0 && (
                    <div className="admin-pagination-bar">
                        <div className="admin-pagination-info">
                            Showing page <strong>{safeCurrentPage}</strong> of <strong>{totalPages}</strong> ({totalItems} items total)
                        </div>

                        <div className="admin-pagination-controls">
                            <label style={{ fontSize: "12px", color: "#64748b" }}>Rows per page:</label>
                            <select
                                value={pageSize}
                                onChange={(e) => {
                                    setPageSize(Number(e.target.value));
                                    setCurrentPage(1);
                                }}
                                className="admin-page-size-select"
                            >
                                <option value={10}>10</option>
                                <option value={20}>20</option>
                                <option value={50}>50</option>
                                <option value={100}>100</option>
                            </select>

                            <button
                                type="button"
                                className="admin-page-btn"
                                onClick={() => setCurrentPage(1)}
                                disabled={safeCurrentPage <= 1}
                                title="First Page"
                            >
                                «
                            </button>
                            <button
                                type="button"
                                className="admin-page-btn"
                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                disabled={safeCurrentPage <= 1}
                                title="Previous Page"
                            >
                                ‹
                            </button>

                            {/* Dynamic page numbers */}
                            {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                                let pageNum;
                                if (totalPages <= 5) {
                                    pageNum = i + 1;
                                } else if (safeCurrentPage <= 3) {
                                    pageNum = i + 1;
                                } else if (safeCurrentPage >= totalPages - 2) {
                                    pageNum = totalPages - 4 + i;
                                } else {
                                    pageNum = safeCurrentPage - 2 + i;
                                }
                                return (
                                    <button
                                        key={pageNum}
                                        type="button"
                                        className={`admin-page-btn ${safeCurrentPage === pageNum ? "active" : ""}`}
                                        onClick={() => setCurrentPage(pageNum)}
                                    >
                                        {pageNum}
                                    </button>
                                );
                            })}

                            <button
                                type="button"
                                className="admin-page-btn"
                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                disabled={safeCurrentPage >= totalPages}
                                title="Next Page"
                            >
                                ›
                            </button>
                            <button
                                type="button"
                                className="admin-page-btn"
                                onClick={() => setCurrentPage(totalPages)}
                                disabled={safeCurrentPage >= totalPages}
                                title="Last Page"
                            >
                                »
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

export default AdminProducts;