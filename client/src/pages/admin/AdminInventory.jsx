import { Fragment, useEffect, useMemo, useState } from "react";
import { fetchAdminProducts, updateProductStockOnServer, writeProducts } from "../../utils_admin";
import { clearProductsCache } from "../../api/products";

function AdminInventory() {
    const [products, setProducts] = useState([]);
    const [search, setSearch] = useState("");
    const [filter, setFilter] = useState("All");
    const [selectedCategory, setSelectedCategory] = useState("");
    const [sortBy, setSortBy] = useState("stock-asc");
    const [adjusting, setAdjusting] = useState(null); // { product, variant: null | variantObj }
    const [amount, setAmount] = useState("");
    const [mode, setMode] = useState("set"); // "set" (exact) or "delta" (+/-)
    const [error, setError] = useState("");
    const [successMsg, setSuccessMsg] = useState("");
    const [loading, setLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [expandedProductId, setExpandedProductId] = useState(null);

    // Pagination
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(20);

    const load = async () => {
        try {
            setLoading(true);
            const prods = await fetchAdminProducts();
            setProducts(prods || []);
            setError("");
        } catch {
            setError("Unable to load live inventory from server. Please verify your connection.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            load();
        }, 0);

        const handleSync = () => load();
        window.addEventListener("shopkart-products-updated", handleSync);
        window.addEventListener("storage", handleSync);

        return () => {
            clearTimeout(timer);
            window.removeEventListener("shopkart-products-updated", handleSync);
            window.removeEventListener("storage", handleSync);
        };
    }, []);

    const categories = useMemo(() => {
        return [
            ...new Set(
                products
                    .map((p) => String(p.category || "").trim())
                    .filter(Boolean)
            )
        ].sort((a, b) => a.localeCompare(b));
    }, [products]);

    const getNumericStock = (p) => {
        if (typeof p?.stock === "object" && p.stock !== null) {
            return Number(p.stock.quantity ?? p.stock.count ?? p.stock.stock ?? 0) || 0;
        }
        return Number(p?.stock ?? 0) || 0;
    };

    const stats = useMemo(() => {
        const totalUnits = products.reduce((sum, p) => sum + getNumericStock(p), 0);
        const low = products.filter((p) => {
            const s = getNumericStock(p);
            return s > 0 && s <= 5;
        }).length;
        const out = products.filter((p) => getNumericStock(p) <= 0).length;
        const inStock = products.filter((p) => getNumericStock(p) > 5).length;

        return {
            totalUnits,
            inStock,
            low,
            out,
            totalItems: products.length
        };
    }, [products]);

    const filtered = useMemo(() => {
        const q = search.trim().toLowerCase();

        const filteredList = products.filter((product) => {
            const matchesSearch =
                !q ||
                [product.title, product.name, product.sku, product.category, product.brand].some((v) =>
                    String(v || "").toLowerCase().includes(q)
                );

            const matchesCategory =
                !selectedCategory ||
                String(product.category || "").toLowerCase() === selectedCategory.toLowerCase();

            const stock = getNumericStock(product);
            const matchesFilter =
                filter === "All" ||
                (filter === "Low Stock" && stock > 0 && stock <= 5) ||
                (filter === "Out of Stock" && stock <= 0) ||
                (filter === "In Stock" && stock > 5);

            return matchesSearch && matchesCategory && matchesFilter;
        });

        // Sorting
        return filteredList.sort((a, b) => {
            const stockA = getNumericStock(a);
            const stockB = getNumericStock(b);
            const nameA = String(a.title || a.name || "");
            const nameB = String(b.title || b.name || "");

            switch (sortBy) {
                case "stock-asc":
                    return stockA - stockB;
                case "stock-desc":
                    return stockB - stockA;
                case "name-asc":
                    return nameA.localeCompare(nameB);
                case "name-desc":
                    return nameB.localeCompare(nameA);
                default:
                    return 0;
            }
        });
    }, [products, search, selectedCategory, filter, sortBy]);

    // Reset pagination to 1 when filters change without cascading render
    useEffect(() => {
        const timer = setTimeout(() => {
            setCurrentPage(1);
        }, 0);
        return () => clearTimeout(timer);
    }, [search, selectedCategory, filter, sortBy]);

    // Pagination Slicing
    const totalItems = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    const safeCurrentPage = Math.min(currentPage, totalPages);
    const startIndex = (safeCurrentPage - 1) * pageSize;
    const paginatedProducts = useMemo(() => {
        return filtered.slice(startIndex, startIndex + pageSize);
    }, [filtered, startIndex, pageSize]);

    const handleSaveStock = async () => {
        if (!adjusting || isSaving) return;

        const val = Number(amount);
        if (!Number.isFinite(val) || !Number.isInteger(val)) {
            setError("Please enter a valid whole integer for stock.");
            return;
        }

        const targetProduct = adjusting.product;
        const targetVariant = adjusting.variant;
        const currentStock = targetVariant ? Number(targetVariant.stock) || 0 : Number(targetProduct.stock) || 0;

        let nextStock = currentStock;
        if (mode === "set") {
            if (val < 0) {
                setError("Stock quantity cannot be negative.");
                return;
            }
            nextStock = val;
        } else {
            // Delta mode
            if (val === 0) {
                setError("Please enter a non-zero adjustment (+/-).");
                return;
            }
            if (currentStock + val < 0) {
                setError(`Deduction of ${Math.abs(val)} exceeds current available stock (${currentStock}). Resulting stock cannot be negative.`);
                return;
            }
            nextStock = currentStock + val;
        }

        try {
            setIsSaving(true);
            setError("");
            const productId = targetProduct._id || targetProduct.id || targetProduct.productId;
            const variantId = targetVariant ? (targetVariant.variantId || targetVariant.sku) : null;

            // Update in MongoDB via backend API
            const updatedProduct = await updateProductStockOnServer(productId, nextStock, variantId);

            // Clear in-memory client product cache so customer view immediately refreshes
            clearProductsCache();

            // Update local state
            const updatedList = products.map((item) => {
                const itemId = item._id || item.id || item.productId;
                if (String(itemId) === String(productId)) {
                    return updatedProduct || { ...item, stock: nextStock };
                }
                return item;
            });

            writeProducts(updatedList);
            setProducts(updatedList);

            setSuccessMsg(
                targetVariant
                    ? `Updated stock for variant [${targetVariant.color || ""} ${targetVariant.storage || ""}] to ${nextStock} units in MongoDB!`
                    : `Updated stock for "${targetProduct.title || targetProduct.name}" to ${nextStock} units in MongoDB!`
            );

            setAdjusting(null);
            setAmount("");
            setTimeout(() => setSuccessMsg(""), 5000);
        } catch (err) {
            setError(err.message || "Failed to update stock on backend server.");
        } finally {
            setIsSaving(false);
        }
    };

    const toggleExpand = (productId) => {
        setExpandedProductId((prev) => (prev === productId ? null : productId));
    };

    const applyQuickDelta = (delta) => {
        if (mode === "set") {
            const current = Number(amount) || 0;
            setAmount(String(Math.max(0, current + delta)));
        } else {
            const current = Number(amount) || 0;
            setAmount(String(current + delta));
        }
    };

    return (
        <div className="admin-page">
            {/* Header */}
            <div className="admin-page-header">
                <div>
                    <h1>Inventory Management</h1>
                    <p>Live inventory control synchronized directly with MongoDB and the customer storefront.</p>
                </div>
                <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={load}
                    disabled={loading}
                    style={{ fontSize: "12.5px" }}
                >
                    {loading ? "Refreshing..." : "↻ Refresh Stock"}
                </button>
            </div>

            {/* Error & Success Feedback Banners */}
            {error && (
                <div className="admin-alert-banner error">
                    <span>⚠ {error}</span>
                    <button type="button" onClick={() => setError("")} style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: "16px", fontWeight: "bold" }}>×</button>
                </div>
            )}
            {successMsg && (
                <div className="admin-alert-banner success">
                    <span>✓ {successMsg}</span>
                    <button type="button" onClick={() => setSuccessMsg("")} style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: "16px", fontWeight: "bold" }}>×</button>
                </div>
            )}

            {/* KPI Summary Cards */}
            <div className="admin-stats-grid">
                <div className="admin-stat-card">
                    <div>
                        <p>Total Stock Volume</p>
                        <h2>{stats.totalUnits.toLocaleString("en-IN")} units</h2>
                        <small style={{ color: "#64748b" }}>Across {stats.totalItems} catalog products</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>In Stock (&gt; 5 units)</p>
                        <h2 style={{ color: "#059669" }}>{stats.inStock} items</h2>
                        <small style={{ color: "#059669" }}>Healthy inventory</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Low Stock Warning (1–5 units)</p>
                        <h2 style={{ color: "#d97706" }}>{stats.low} items</h2>
                        <small style={{ color: "#d97706" }}>Restock recommended</small>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Out of Stock (0 units)</p>
                        <h2 style={{ color: "#dc2626" }}>{stats.out} items</h2>
                        <small style={{ color: "#dc2626" }}>Requires immediate attention</small>
                    </div>
                </div>
            </div>

            {/* Catalog Stock Controller Panel */}
            <div className="admin-panel">
                <div className="admin-panel-header">
                    <div>
                        <h2>Catalog Stock Controller</h2>
                        <p>Search products, filter by department or stock level, and adjust variant quantities.</p>
                    </div>
                </div>

                {/* Filter and Search Controls */}
                <div className="admin-product-filter-panel" style={{ marginBottom: "16px" }}>
                    <div className="admin-product-search-wrapper" style={{ marginBottom: "12px" }}>
                        <span className="admin-product-search-icon">🔎</span>
                        <input
                            type="text"
                            className="admin-product-search-input"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by product name, SKU, brand or category..."
                        />
                    </div>

                    <div className="admin-product-filter-grid" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
                        <div className="admin-filter-group">
                            <label>Department Category</label>
                            <select
                                value={selectedCategory}
                                onChange={(e) => setSelectedCategory(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="">All Categories ({categories.length})</option>
                                {categories.map((c) => (
                                    <option key={c} value={c}>
                                        {c}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="admin-filter-group">
                            <label>Stock Status Filter</label>
                            <div className="admin-filter-bar" style={{ margin: 0, padding: "4px", border: "1px solid #d7dee9" }}>
                                {["All", "In Stock", "Low Stock", "Out of Stock"].map((item) => (
                                    <button
                                        key={item}
                                        type="button"
                                        className={filter === item ? "admin-filter-button active" : "admin-filter-button"}
                                        onClick={() => setFilter(item)}
                                        style={{ padding: "6px 10px", fontSize: "11.5px" }}
                                    >
                                        {item}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="admin-filter-group">
                            <label>Sort Stock Order</label>
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value)}
                                className="admin-filter-select"
                            >
                                <option value="stock-asc">Stock: Low to High (Restock priority)</option>
                                <option value="stock-desc">Stock: High to Low</option>
                                <option value="name-asc">Product Name: A to Z</option>
                                <option value="name-desc">Product Name: Z to A</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* Loading / Empty / Table */}
                {loading ? (
                    <div style={{ padding: "48px", textAlign: "center", color: "#64748b" }}>
                        <div style={{ fontSize: "24px", marginBottom: "8px" }}>⏳</div>
                        Connecting to MongoDB inventory database...
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="admin-empty-state">
                        <div className="admin-empty-icon">📊</div>
                        <h3>No inventory records found</h3>
                        <p>No products match your search query or filter criteria.</p>
                        <button
                            type="button"
                            className="admin-secondary-button"
                            onClick={() => {
                                setSearch("");
                                setSelectedCategory("");
                                setFilter("All");
                            }}
                            style={{ marginTop: "12px" }}
                        >
                            Reset Filters
                        </button>
                    </div>
                ) : (
                    <div className="admin-table-wrapper">
                        <table className="admin-product-table">
                            <thead>
                                <tr>
                                    <th>Product Details</th>
                                    <th>SKU</th>
                                    <th>Category</th>
                                    <th>Available Stock</th>
                                    <th>Status Badge</th>
                                    <th>Variants Matrix</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paginatedProducts.map((product) => {
                                    const stock = Number(product.stock) || 0;
                                    const status = stock <= 0 ? "Out of Stock" : stock <= 5 ? "Low Stock" : "In Stock";
                                    const statusClass = stock <= 0 ? "out-of-stock" : stock <= 5 ? "low-stock" : "in-stock";
                                    const prodId = product._id || product.id || product.productId || product.sku;
                                    const hasVariants = Array.isArray(product.variants) && product.variants.length > 0;
                                    const isExpanded = expandedProductId === prodId;

                                    const images = Array.isArray(product.images)
                                        ? product.images
                                        : product.image
                                            ? [product.image]
                                            : [];
                                    const thumb = images[0] || "";

                                    return (
                                        <Fragment key={prodId}>
                                            <tr style={{ background: isExpanded ? "#f8fafc" : "transparent" }}>
                                                <td>
                                                    <div className="admin-prod-cell-main">
                                                        <div className="admin-prod-thumb-wrap">
                                                            {thumb ? (
                                                                <img src={thumb} alt={product.title || product.name} className="admin-prod-thumb" />
                                                            ) : (
                                                                <div className="admin-prod-no-thumb">NO IMG</div>
                                                            )}
                                                        </div>
                                                        <div className="admin-prod-meta">
                                                            <span className="admin-prod-title">
                                                                {product.title || product.name || "Product"}
                                                            </span>
                                                            <span className="admin-prod-subtitle">
                                                                {product.brand ? `Brand: ${product.brand}` : "Unbranded"}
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
                                                    <strong style={{
                                                        fontSize: "14.5px",
                                                        color: stock <= 0 ? "#ef4444" : stock <= 5 ? "#d97706" : "#059669"
                                                    }}>
                                                        {stock} units
                                                    </strong>
                                                </td>
                                                <td>
                                                    <span className={`admin-stock-badge ${statusClass}`}>
                                                        {status}
                                                    </span>
                                                </td>
                                                <td>
                                                    {hasVariants ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleExpand(prodId)}
                                                            className="admin-page-btn"
                                                            style={{
                                                                fontSize: "11.5px",
                                                                padding: "4px 10px",
                                                                height: "auto",
                                                                background: isExpanded ? "#2563eb" : "#f1f5f9",
                                                                color: isExpanded ? "#ffffff" : "#0f172a",
                                                                borderColor: isExpanded ? "#2563eb" : "#cbd5e1"
                                                            }}
                                                        >
                                                            {isExpanded ? "▲ Hide Matrix" : `▼ ${product.variants.length} Variants`}
                                                        </button>
                                                    ) : (
                                                        <span style={{ color: "#94a3b8", fontSize: "12px" }}>Single SKU</span>
                                                    )}
                                                </td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="admin-edit-button"
                                                        onClick={() => {
                                                            setAdjusting({ product, variant: null });
                                                            setAmount(String(stock));
                                                            setMode("set");
                                                            setError("");
                                                        }}
                                                    >
                                                        Adjust Stock
                                                    </button>
                                                </td>
                                            </tr>

                                            {/* EXPANDED VARIANTS SUB-TABLE */}
                                            {isExpanded && hasVariants && (
                                                <tr style={{ background: "#f8fafc" }}>
                                                    <td colSpan="7" style={{ padding: "14px 20px" }}>
                                                        <div style={{ background: "#ffffff", padding: "16px", borderRadius: "10px", border: "1px solid #cbd5e1" }}>
                                                            <div style={{ fontWeight: 700, marginBottom: "10px", fontSize: "13px", color: "#1e293b" }}>
                                                                Color & Storage Variant Inventory for: {product.title || product.name}
                                                            </div>
                                                            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "12px" }}>
                                                                <thead>
                                                                    <tr style={{ borderBottom: "1px solid #e2e8f0", textAlign: "left", color: "#64748b" }}>
                                                                        <th style={{ padding: "8px" }}>Color</th>
                                                                        <th style={{ padding: "8px" }}>Storage</th>
                                                                        <th style={{ padding: "8px" }}>Variant SKU</th>
                                                                        <th style={{ padding: "8px" }}>Selling Price</th>
                                                                        <th style={{ padding: "8px" }}>Variant Stock</th>
                                                                        <th style={{ padding: "8px" }}>Availability</th>
                                                                        <th style={{ padding: "8px" }}>Action</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody>
                                                                    {product.variants.map((v, vIdx) => {
                                                                        const vStock = Number(v.stock) || 0;
                                                                        const vAvailable = vStock > 0;
                                                                        return (
                                                                            <tr key={v.variantId || v.sku || vIdx} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                                                                <td style={{ padding: "8px", fontWeight: 600 }}>{v.color || "Standard"}</td>
                                                                                <td style={{ padding: "8px" }}>{v.storage || "Base"}</td>
                                                                                <td style={{ padding: "8px" }}><code>{v.sku || "—"}</code></td>
                                                                                <td style={{ padding: "8px" }}>₹{Number(v.price || 0).toLocaleString("en-IN")}</td>
                                                                                <td style={{ padding: "8px" }}>
                                                                                    <strong style={{ color: vAvailable ? "#059669" : "#ef4444" }}>
                                                                                        {vStock} units
                                                                                    </strong>
                                                                                </td>
                                                                                <td style={{ padding: "8px" }}>
                                                                                    <span className={`admin-stock-badge ${vStock <= 0 ? "out-of-stock" : vStock <= 5 ? "low-stock" : "in-stock"}`}>
                                                                                        {vStock <= 0 ? "Out of Stock" : vStock <= 5 ? "Low Stock" : "In Stock"}
                                                                                    </span>
                                                                                </td>
                                                                                <td style={{ padding: "8px" }}>
                                                                                    <button
                                                                                        type="button"
                                                                                        className="admin-edit-button"
                                                                                        style={{ padding: "3px 8px", fontSize: "11px" }}
                                                                                        onClick={() => {
                                                                                            setAdjusting({ product, variant: v });
                                                                                            setAmount(String(vStock));
                                                                                            setMode("set");
                                                                                            setError("");
                                                                                        }}
                                                                                    >
                                                                                        Adjust
                                                                                    </button>
                                                                                </td>
                                                                            </tr>
                                                                        );
                                                                    })}
                                                                </tbody>
                                                            </table>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )}
                                        </Fragment>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Pagination Controls */}
                {totalItems > 0 && (
                    <div className="admin-pagination-bar">
                        <div className="admin-pagination-info">
                            Showing page <strong>{safeCurrentPage}</strong> of <strong>{totalPages}</strong> ({totalItems} records total)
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

            {/* ADJUST STOCK MODAL */}
            {adjusting && (
                <div className="admin-modal-overlay">
                    <div className="admin-modal" style={{ maxWidth: "480px" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
                            <div>
                                <h2 style={{ margin: 0, fontSize: "18px", color: "#0f172a" }}>Adjust Inventory Stock Level</h2>
                                <p style={{ margin: "4px 0 0", color: "#64748b", fontSize: "13px" }}>
                                    {adjusting.product.title || adjusting.product.name}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setAdjusting(null)}
                                style={{ border: 0, background: "transparent", fontSize: "20px", color: "#94a3b8", cursor: "pointer" }}
                            >
                                ×
                            </button>
                        </div>

                        {adjusting.variant && (
                            <div style={{ padding: "8px 12px", background: "#eff6ff", borderRadius: "6px", color: "#1d4ed8", fontSize: "12.5px", fontWeight: 600, marginBottom: "14px" }}>
                                Target Variant: {adjusting.variant.color ? `Color: ${adjusting.variant.color}` : ""} {adjusting.variant.storage ? `| Storage: ${adjusting.variant.storage}` : ""}
                            </div>
                        )}

                        {/* Mode Switcher */}
                        <div style={{ display: "flex", gap: "8px", marginBottom: "16px" }}>
                            <button
                                type="button"
                                style={{
                                    flex: 1,
                                    padding: "9px",
                                    borderRadius: "8px",
                                    border: "1px solid #cbd5e1",
                                    background: mode === "set" ? "#2563eb" : "#ffffff",
                                    color: mode === "set" ? "#ffffff" : "#0f172a",
                                    fontWeight: 700,
                                    fontSize: "13px",
                                    cursor: "pointer",
                                    transition: "all 0.15s ease"
                                }}
                                onClick={() => {
                                    setMode("set");
                                    setAmount(String(adjusting.variant ? (Number(adjusting.variant.stock) || 0) : (Number(adjusting.product.stock) || 0)));
                                    setError("");
                                }}
                            >
                                Set Exact Stock
                            </button>
                            <button
                                type="button"
                                style={{
                                    flex: 1,
                                    padding: "9px",
                                    borderRadius: "8px",
                                    border: "1px solid #cbd5e1",
                                    background: mode === "delta" ? "#2563eb" : "#ffffff",
                                    color: mode === "delta" ? "#ffffff" : "#0f172a",
                                    fontWeight: 700,
                                    fontSize: "13px",
                                    cursor: "pointer",
                                    transition: "all 0.15s ease"
                                }}
                                onClick={() => {
                                    setMode("delta");
                                    setAmount("");
                                    setError("");
                                }}
                            >
                                Add / Deduct (+/-)
                            </button>
                        </div>

                        {/* Quick Action Adjustment Pills */}
                        <div style={{ marginBottom: "14px" }}>
                            <div style={{ fontSize: "11.5px", color: "#64748b", fontWeight: 600, marginBottom: "6px" }}>
                                Quick Increment / Decrement:
                            </div>
                            <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                                <button type="button" className="admin-quick-num-btn" onClick={() => applyQuickDelta(1)}>+1</button>
                                <button type="button" className="admin-quick-num-btn" onClick={() => applyQuickDelta(5)}>+5</button>
                                <button type="button" className="admin-quick-num-btn" onClick={() => applyQuickDelta(10)}>+10</button>
                                <button type="button" className="admin-quick-num-btn" onClick={() => applyQuickDelta(25)}>+25</button>
                                <button type="button" className="admin-quick-num-btn" onClick={() => applyQuickDelta(-1)}>-1</button>
                                <button type="button" className="admin-quick-num-btn" onClick={() => applyQuickDelta(-5)}>-5</button>
                            </div>
                        </div>

                        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px", color: "#334155" }}>
                            {mode === "set" ? "New Total Available Units:" : "Adjustment Quantity (e.g. +10 or -5):"}
                        </label>
                        <input
                            className="admin-input"
                            type="number"
                            step="1"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            placeholder={mode === "set" ? "Example: 25" : "Example: 10 or -5"}
                            autoFocus
                        />

                        {error && (
                            <div style={{ color: "#ef4444", fontSize: "12.5px", marginTop: "8px", fontWeight: 600 }}>
                                ⚠ {error}
                            </div>
                        )}

                        <div className="admin-modal-actions" style={{ marginTop: "20px", display: "flex", justifyContent: "flex-end", gap: "8px" }}>
                            <button
                                type="button"
                                className="admin-secondary-button"
                                onClick={() => setAdjusting(null)}
                                disabled={isSaving}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="admin-primary-button"
                                onClick={handleSaveStock}
                                disabled={isSaving}
                            >
                                {isSaving ? "Saving to MongoDB..." : "Save Stock to MongoDB"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminInventory;
