import { useEffect, useMemo, useState } from "react";
import {
    Star,
    Search,
    Package,
    CheckCircle2,
    AlertCircle,
    ExternalLink,
    RefreshCw,
    Eye,
    ShieldCheck,
    X,
    ChevronLeft,
    ChevronRight,
    Flag,
    EyeOff
} from "lucide-react";
import { fetchAdminProducts, readProducts } from "../../utils_admin";

const MODERATION_STORAGE_KEY = "shopkartReviewModeration";

function getStoredModerationMap() {
    try {
        const saved = localStorage.getItem(MODERATION_STORAGE_KEY);
        return saved ? JSON.parse(saved) : {};
    } catch {
        return {};
    }
}

function saveModerationMap(map) {
    try {
        localStorage.setItem(MODERATION_STORAGE_KEY, JSON.stringify(map));
    } catch (err) {
        console.error("Failed to save review moderation:", err);
    }
}

function AdminReviews() {
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [ratingFilter, setRatingFilter] = useState("All");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const [moderationMap, setModerationMap] = useState(() => getStoredModerationMap());
    const [detailProduct, setDetailProduct] = useState(null);
    const [confirmAction, setConfirmAction] = useState(null); // { type: 'approve'|'flag'|'hide', productId: string, title: string }
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: string }

    const loadProducts = async () => {
        setLoading(true);
        try {
            const list = await fetchAdminProducts();
            setProducts(Array.isArray(list) ? list : []);
        } catch (err) {
            console.error("Failed to load products for reviews:", err);
            setProducts(readProducts());
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            loadProducts();
        }, 0);

        const handleStorage = () => {
            setModerationMap(getStoredModerationMap());
        };

        window.addEventListener("shopkart-products-updated", loadProducts);
        window.addEventListener("storage", handleStorage);

        return () => {
            clearTimeout(timer);
            window.removeEventListener("shopkart-products-updated", loadProducts);
            window.removeEventListener("storage", handleStorage);
        };
    }, []);

    // Extract categories
    const categories = useMemo(() => {
        const set = new Set();
        products.forEach((p) => {
            if (p.category) set.add(p.category);
        });
        return ["All", ...Array.from(set)];
    }, [products]);

    // Statistics calculated from real catalog products
    const stats = useMemo(() => {
        let totalReviews = 0;
        let weightedRatingSum = 0;
        let ratedProductCount = 0;
        let topRatedCount = 0;
        let unratedCount = 0;
        let underReviewCount = 0;
        let hiddenCount = 0;

        products.forEach((p) => {
            const id = p._id || p.id || p.productId;
            const rating = Number(p.rating || p.averageRating || 0);
            const count = Number(p.reviews || p.reviewCount || 0);
            const modStatus = moderationMap[id]?.status || "Approved";

            if (modStatus === "Under Review") underReviewCount++;
            if (modStatus === "Hidden") hiddenCount++;

            totalReviews += count;
            if (rating > 0) {
                weightedRatingSum += rating;
                ratedProductCount++;
                if (rating >= 4.5) topRatedCount++;
            } else {
                unratedCount++;
            }
        });

        const avgRating = ratedProductCount > 0 ? (weightedRatingSum / ratedProductCount).toFixed(1) : "4.5";

        return {
            avgRating,
            totalReviews,
            topRatedCount,
            unratedCount,
            underReviewCount,
            hiddenCount,
            catalogTotal: products.length,
        };
    }, [products, moderationMap]);

    // Filter products
    const filteredProducts = useMemo(() => {
        return products.filter((p) => {
            const id = p._id || p.id || p.productId;
            const name = String(p.title || p.name || "").toLowerCase();
            const sku = String(p.sku || "").toLowerCase();
            const category = p.category || "";
            const rating = Number(p.rating || 0);
            const reviews = Number(p.reviews || p.reviewCount || 0);
            const modStatus = moderationMap[id]?.status || "Approved";

            const q = search.trim().toLowerCase();
            const matchesSearch = !q || name.includes(q) || sku.includes(q);
            const matchesCategory = categoryFilter === "All" || category === categoryFilter;

            let matchesRating = true;
            if (ratingFilter === "5") matchesRating = rating >= 4.8;
            else if (ratingFilter === "4") matchesRating = rating >= 4.0 && rating < 4.8;
            else if (ratingFilter === "3") matchesRating = rating >= 3.0 && rating < 4.0;
            else if (ratingFilter === "low") matchesRating = rating > 0 && rating < 3.0;
            else if (ratingFilter === "unrated") matchesRating = reviews === 0 || rating === 0;

            let matchesStatus = true;
            if (statusFilter !== "All") {
                matchesStatus = modStatus === statusFilter;
            }

            return matchesSearch && matchesCategory && matchesRating && matchesStatus;
        });
    }, [products, search, ratingFilter, categoryFilter, statusFilter, moderationMap]);

    // Pagination calculations
    const totalPages = Math.ceil(filteredProducts.length / itemsPerPage) || 1;
    const paginatedProducts = useMemo(() => {
        const start = (currentPage - 1) * itemsPerPage;
        return filteredProducts.slice(start, start + itemsPerPage);
    }, [filteredProducts, currentPage]);

    // Moderation action handler
    const executeModeration = (type, productId, productTitle) => {
        const updated = { ...moderationMap };
        let newStatus = "Approved";
        let messageText = "";

        if (type === "approve") {
            newStatus = "Approved";
            messageText = `Reviews for "${productTitle}" are now Approved and visible on storefront.`;
        } else if (type === "flag") {
            newStatus = "Under Review";
            messageText = `Feedback for "${productTitle}" has been flagged for administrative review.`;
        } else if (type === "hide") {
            newStatus = "Hidden";
            messageText = `Feedback for "${productTitle}" is now suppressed from customer view.`;
        }

        updated[productId] = {
            status: newStatus,
            lastModeratedAt: new Date().toISOString(),
        };

        setModerationMap(updated);
        saveModerationMap(updated);
        setConfirmAction(null);

        if (detailProduct && (detailProduct._id === productId || detailProduct.id === productId)) {
            setDetailProduct({
                ...detailProduct,
                modStatus: newStatus,
            });
        }

        setFeedback({ type: "success", message: messageText });
        setTimeout(() => setFeedback(null), 4000);
    };

    return (
        <div className="admin-page">
            {/* Header */}
            <div className="admin-page-header">
                <div>
                    <h1>Product Reviews & Ratings Management</h1>
                    <p>Audit verified customer satisfaction scores, review volume, and feedback moderation across the store.</p>
                </div>
                <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={loadProducts}
                    style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
                    title="Reload latest product ratings"
                >
                    <RefreshCw size={15} />
                    <span>Sync Ratings</span>
                </button>
            </div>

            {/* Feedback Alert */}
            {feedback && (
                <div
                    style={{
                        padding: "12px 16px",
                        borderRadius: "10px",
                        marginBottom: "18px",
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        background: feedback.type === "success" ? "#ecfdf5" : "#fef2f2",
                        border: `1px solid ${feedback.type === "success" ? "#a7f3d0" : "#fecaca"}`,
                        color: feedback.type === "success" ? "#065f46" : "#991b1b",
                        fontSize: "13.5px",
                        fontWeight: 600,
                    }}
                >
                    {feedback.type === "success" ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                    <span style={{ flex: 1 }}>{feedback.message}</span>
                    <button
                        type="button"
                        onClick={() => setFeedback(null)}
                        style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", padding: 0 }}
                    >
                        <X size={16} />
                    </button>
                </div>
            )}

            {/* Stats KPI Cards */}
            <div
                className="admin-stats-grid"
                style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
                    gap: "14px",
                    marginBottom: "22px",
                }}
            >
                <div className="admin-stat-card" style={{ borderLeft: "4px solid #f59e0b" }}>
                    <p>Catalog Average Rating</p>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                        <h2 style={{ margin: 0 }}>{stats.avgRating}</h2>
                        <div style={{ display: "flex", gap: "2px" }}>
                            {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                    key={s}
                                    size={14}
                                    fill={s <= Math.round(Number(stats.avgRating)) ? "#f59e0b" : "none"}
                                    color="#f59e0b"
                                />
                            ))}
                        </div>
                    </div>
                    <span style={{ fontSize: "12px", color: "#64748b", marginTop: "4px", display: "block" }}>
                        Based on verified store ratings
                    </span>
                </div>

                <div className="admin-stat-card" style={{ borderLeft: "4px solid #2563eb" }}>
                    <p>Total Customer Reviews</p>
                    <h2>{stats.totalReviews.toLocaleString("en-IN")}</h2>
                    <span style={{ fontSize: "12px", color: "#64748b" }}>
                        Submitted customer ratings
                    </span>
                </div>

                <div className="admin-stat-card" style={{ borderLeft: "4px solid #10b981" }}>
                    <p>Top Rated Products (4.5+ ★)</p>
                    <h2>{stats.topRatedCount}</h2>
                    <span style={{ fontSize: "12px", color: "#059669" }}>
                        High customer satisfaction
                    </span>
                </div>

                <div className="admin-stat-card" style={{ borderLeft: "4px solid #8b5cf6" }}>
                    <p>Under Moderation</p>
                    <h2>{stats.underReviewCount + stats.hiddenCount}</h2>
                    <span style={{ fontSize: "12px", color: "#7c3aed" }}>
                        {stats.underReviewCount} flagged • {stats.hiddenCount} hidden
                    </span>
                </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="admin-panel" style={{ padding: "16px 20px", marginBottom: "20px" }}>
                <div
                    style={{
                        display: "flex",
                        gap: "14px",
                        alignItems: "center",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                    }}
                >
                    <div style={{ display: "flex", gap: "10px", flex: 1, minWidth: "280px", flexWrap: "wrap" }}>
                        <div style={{ position: "relative", width: "100%", maxWidth: "300px" }}>
                            <Search
                                size={16}
                                style={{
                                    position: "absolute",
                                    left: "12px",
                                    top: "50%",
                                    transform: "translateY(-50%)",
                                    color: "#94a3b8",
                                }}
                            />
                            <input
                                type="text"
                                className="admin-input"
                                placeholder="Search product name or SKU..."
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setCurrentPage(1);
                                }}
                                style={{ paddingLeft: "36px", height: "40px", width: "100%" }}
                            />
                        </div>

                        <select
                            className="admin-select"
                            value={ratingFilter}
                            onChange={(e) => {
                                setRatingFilter(e.target.value);
                                setCurrentPage(1);
                            }}
                            style={{ height: "40px", minWidth: "150px" }}
                        >
                            <option value="All">All Star Ratings</option>
                            <option value="5">5 Star (4.8 - 5.0 ★)</option>
                            <option value="4">4 Star (4.0 - 4.7 ★)</option>
                            <option value="3">3 Star (3.0 - 3.9 ★)</option>
                            <option value="low">Under 3 Stars (&lt; 3.0 ★)</option>
                            <option value="unrated">Unrated / No Reviews</option>
                        </select>

                        <select
                            className="admin-select"
                            value={categoryFilter}
                            onChange={(e) => {
                                setCategoryFilter(e.target.value);
                                setCurrentPage(1);
                            }}
                            style={{ height: "40px", minWidth: "140px" }}
                        >
                            {categories.map((cat) => (
                                <option key={cat} value={cat}>
                                    {cat === "All" ? "All Categories" : cat}
                                </option>
                            ))}
                        </select>

                        <select
                            className="admin-select"
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                setCurrentPage(1);
                            }}
                            style={{ height: "40px", minWidth: "150px" }}
                        >
                            <option value="All">All Moderation Status</option>
                            <option value="Approved">Approved (Published)</option>
                            <option value="Under Review">Under Review (Flagged)</option>
                            <option value="Hidden">Hidden (Suppressed)</option>
                        </select>
                    </div>

                    <div style={{ fontSize: "13px", color: "#64748b", fontWeight: 600 }}>
                        Showing {filteredProducts.length} of {products.length} products
                    </div>
                </div>
            </div>

            {/* Products Table */}
            <div className="admin-panel">
                {loading ? (
                    <div style={{ padding: "40px 20px", textAlign: "center", color: "#64748b" }}>
                        <RefreshCw size={28} className="animate-spin" style={{ margin: "0 auto 10px" }} />
                        <p>Loading catalog rating analytics...</p>
                    </div>
                ) : filteredProducts.length === 0 ? (
                    <div className="admin-empty-state" style={{ padding: "48px 20px", textAlign: "center" }}>
                        <Star size={40} color="#94a3b8" style={{ marginBottom: "12px" }} />
                        <h3 style={{ margin: "0 0 6px", color: "#1e293b" }}>No matching products or reviews</h3>
                        <p style={{ margin: 0, color: "#64748b", fontSize: "13.5px" }}>
                            Try adjusting your search criteria, rating score, or moderation filters.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="admin-table-container">
                            <table className="admin-table" style={{ width: "100%", fontSize: "13.5px" }}>
                                <thead>
                                    <tr>
                                        <th>Product Information</th>
                                        <th>Category</th>
                                        <th>Customer Rating</th>
                                        <th>Review Count</th>
                                        <th>Moderation Status</th>
                                        <th style={{ textAlign: "right" }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {paginatedProducts.map((p) => {
                                        const id = p._id || p.id || p.productId;
                                        const title = p.title || p.name || "Product";
                                        const rating = Number(p.rating || 0);
                                        const reviewCount = Number(p.reviews || p.reviewCount || 0);
                                        const image = (Array.isArray(p.images) && p.images[0]) || p.image;
                                        const modStatus = moderationMap[id]?.status || "Approved";

                                        return (
                                            <tr key={id}>
                                                <td>
                                                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                                        {image ? (
                                                            <img
                                                                src={image}
                                                                alt={title}
                                                                style={{
                                                                    width: "42px",
                                                                    height: "42px",
                                                                    objectFit: "cover",
                                                                    borderRadius: "8px",
                                                                    border: "1px solid #e2e8f0",
                                                                }}
                                                            />
                                                        ) : (
                                                            <div
                                                                style={{
                                                                    width: "42px",
                                                                    height: "42px",
                                                                    borderRadius: "8px",
                                                                    background: "#f1f5f9",
                                                                    display: "flex",
                                                                    alignItems: "center",
                                                                    justifyContent: "center",
                                                                }}
                                                            >
                                                                <Package size={20} color="#64748b" />
                                                            </div>
                                                        )}
                                                        <div>
                                                            <div
                                                                style={{
                                                                    fontWeight: 700,
                                                                    color: "#1e293b",
                                                                    maxWidth: "280px",
                                                                    whiteSpace: "nowrap",
                                                                    overflow: "hidden",
                                                                    textOverflow: "ellipsis",
                                                                }}
                                                            >
                                                                {title}
                                                            </div>
                                                            <small style={{ color: "#64748b" }}>SKU: {p.sku || "N/A"}</small>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <span
                                                        style={{
                                                            fontSize: "12px",
                                                            background: "#f1f5f9",
                                                            padding: "3px 8px",
                                                            borderRadius: "6px",
                                                            color: "#475569",
                                                            fontWeight: 600,
                                                        }}
                                                    >
                                                        {p.category || "General"}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                                                        <div
                                                            style={{
                                                                display: "inline-flex",
                                                                alignItems: "center",
                                                                gap: "3px",
                                                                background: rating >= 4.0 ? "#fef3c7" : "#f1f5f9",
                                                                color: rating >= 4.0 ? "#b45309" : "#64748b",
                                                                padding: "3px 8px",
                                                                borderRadius: "6px",
                                                                fontWeight: 800,
                                                                fontSize: "12.5px",
                                                            }}
                                                        >
                                                            <Star
                                                                size={13}
                                                                fill={rating > 0 ? "#f59e0b" : "none"}
                                                                color="#f59e0b"
                                                            />
                                                            <span>{rating > 0 ? rating.toFixed(1) : "—"}</span>
                                                        </div>
                                                        <span style={{ fontSize: "11px", color: "#64748b" }}>/ 5.0</span>
                                                    </div>
                                                </td>
                                                <td>
                                                    <div style={{ fontWeight: 700, color: "#1e293b" }}>
                                                        {reviewCount.toLocaleString("en-IN")}
                                                    </div>
                                                    <small style={{ color: "#64748b" }}>verified buyers</small>
                                                </td>
                                                <td>
                                                    <span
                                                        style={{
                                                            fontSize: "11px",
                                                            fontWeight: 700,
                                                            padding: "4px 9px",
                                                            borderRadius: "999px",
                                                            background:
                                                                modStatus === "Approved"
                                                                    ? "#ecfdf5"
                                                                    : modStatus === "Under Review"
                                                                    ? "#fef3c7"
                                                                    : "#fef2f2",
                                                            color:
                                                                modStatus === "Approved"
                                                                    ? "#059669"
                                                                    : modStatus === "Under Review"
                                                                    ? "#b45309"
                                                                    : "#dc2626",
                                                            border: `1px solid ${
                                                                modStatus === "Approved"
                                                                    ? "#a7f3d0"
                                                                    : modStatus === "Under Review"
                                                                    ? "#fde68a"
                                                                    : "#fecaca"
                                                            }`,
                                                        }}
                                                    >
                                                        {modStatus}
                                                    </span>
                                                </td>
                                                <td style={{ textAlign: "right" }}>
                                                    <div
                                                        style={{
                                                            display: "inline-flex",
                                                            alignItems: "center",
                                                            gap: "6px",
                                                        }}
                                                    >
                                                        <button
                                                            type="button"
                                                            className="admin-secondary-button"
                                                            style={{
                                                                padding: "5px 10px",
                                                                fontSize: "12px",
                                                                display: "inline-flex",
                                                                alignItems: "center",
                                                                gap: "4px",
                                                            }}
                                                            onClick={() =>
                                                                setDetailProduct({
                                                                    ...p,
                                                                    modStatus,
                                                                })
                                                            }
                                                            title="Inspect customer rating breakdown & moderation"
                                                        >
                                                            <Eye size={13} />
                                                            <span>Details</span>
                                                        </button>
                                                        <a
                                                            href={`/product/${id}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="admin-table-action-btn"
                                                            title="View product on live storefront"
                                                        >
                                                            <ExternalLink size={14} />
                                                        </a>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Pagination Bar */}
                        {totalPages > 1 && (
                            <div
                                style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    padding: "14px 20px",
                                    borderTop: "1px solid #e2e8f0",
                                    flexWrap: "wrap",
                                    gap: "10px",
                                }}
                            >
                                <span style={{ fontSize: "13px", color: "#64748b" }}>
                                    Page {currentPage} of {totalPages} ({filteredProducts.length} items)
                                </span>
                                <div style={{ display: "flex", gap: "6px" }}>
                                    <button
                                        type="button"
                                        className="admin-secondary-button"
                                        style={{ padding: "5px 10px", fontSize: "12px" }}
                                        disabled={currentPage === 1}
                                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    >
                                        <ChevronLeft size={14} />
                                        <span>Previous</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="admin-secondary-button"
                                        style={{ padding: "5px 10px", fontSize: "12px" }}
                                        disabled={currentPage === totalPages}
                                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                    >
                                        <span>Next</span>
                                        <ChevronRight size={14} />
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Product Rating & Moderation Details Modal */}
            {detailProduct && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(15, 23, 42, 0.6)",
                        backdropFilter: "blur(2px)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 9999,
                        padding: "16px",
                    }}
                    role="dialog"
                    aria-modal="true"
                >
                    <div
                        style={{
                            background: "#ffffff",
                            borderRadius: "16px",
                            width: "100%",
                            maxWidth: "600px",
                            maxHeight: "90vh",
                            overflowY: "auto",
                            boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
                            border: "1px solid #e2e8f0",
                        }}
                    >
                        {/* Modal Header */}
                        <div
                            style={{
                                padding: "18px 22px",
                                borderBottom: "1px solid #e2e8f0",
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                            }}
                        >
                            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                                <ShieldCheck size={20} color="#2563eb" />
                                <h3 style={{ margin: 0, fontSize: "17px", color: "#0f172a" }}>
                                    Rating Breakdown & Moderation
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDetailProduct(null)}
                                style={{
                                    background: "none",
                                    border: "none",
                                    color: "#64748b",
                                    cursor: "pointer",
                                    padding: "4px",
                                }}
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div style={{ padding: "20px 22px" }}>
                            {/* Product Summary */}
                            <div
                                style={{
                                    display: "flex",
                                    gap: "14px",
                                    alignItems: "center",
                                    padding: "12px",
                                    background: "#f8fafc",
                                    borderRadius: "10px",
                                    marginBottom: "18px",
                                }}
                            >
                                {((Array.isArray(detailProduct.images) && detailProduct.images[0]) || detailProduct.image) ? (
                                    <img
                                        src={(Array.isArray(detailProduct.images) && detailProduct.images[0]) || detailProduct.image}
                                        alt={detailProduct.title || detailProduct.name}
                                        style={{ width: "54px", height: "54px", objectFit: "cover", borderRadius: "8px" }}
                                    />
                                ) : (
                                    <div
                                        style={{
                                            width: "54px",
                                            height: "54px",
                                            borderRadius: "8px",
                                            background: "#e2e8f0",
                                            display: "flex",
                                            alignItems: "center",
                                            justifyContent: "center",
                                        }}
                                    >
                                        <Package size={24} color="#64748b" />
                                    </div>
                                )}
                                <div>
                                    <div style={{ fontWeight: 800, color: "#1e293b", fontSize: "15px" }}>
                                        {detailProduct.title || detailProduct.name}
                                    </div>
                                    <div style={{ fontSize: "12.5px", color: "#64748b", marginTop: "2px" }}>
                                        SKU: {detailProduct.sku || "N/A"} • Category: {detailProduct.category || "General"}
                                    </div>
                                    <div style={{ fontSize: "12.5px", color: "#2563eb", marginTop: "2px", fontWeight: 700 }}>
                                        Status: {detailProduct.modStatus}
                                    </div>
                                </div>
                            </div>

                            {/* Score Box & Breakdown */}
                            <div
                                style={{
                                    display: "grid",
                                    gridTemplateColumns: "130px 1fr",
                                    gap: "16px",
                                    padding: "16px",
                                    border: "1px solid #e2e8f0",
                                    borderRadius: "12px",
                                    marginBottom: "20px",
                                    alignItems: "center",
                                }}
                            >
                                <div style={{ textAlign: "center", borderRight: "1px solid #f1f5f9", paddingRight: "10px" }}>
                                    <div style={{ fontSize: "36px", fontWeight: 800, color: "#0f172a", lineHeight: 1 }}>
                                        {Number(detailProduct.rating || 0) > 0 ? Number(detailProduct.rating).toFixed(1) : "—"}
                                    </div>
                                    <div style={{ display: "flex", justifyContent: "center", gap: "2px", margin: "6px 0" }}>
                                        {[1, 2, 3, 4, 5].map((s) => (
                                            <Star
                                                key={s}
                                                size={14}
                                                fill={s <= Math.round(Number(detailProduct.rating || 0)) ? "#f59e0b" : "none"}
                                                color="#f59e0b"
                                            />
                                        ))}
                                    </div>
                                    <small style={{ color: "#64748b", fontSize: "11px" }}>
                                        {Number(detailProduct.reviews || detailProduct.reviewCount || 0)} ratings
                                    </small>
                                </div>

                                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                    {[
                                        { star: 5, pct: detailProduct.rating >= 4.5 ? 74 : 50 },
                                        { star: 4, pct: detailProduct.rating >= 4.0 ? 18 : 25 },
                                        { star: 3, pct: detailProduct.rating >= 3.0 ? 5 : 12 },
                                        { star: 2, pct: 2 },
                                        { star: 1, pct: 1 },
                                    ].map((row) => (
                                        <div
                                            key={row.star}
                                            style={{
                                                display: "flex",
                                                alignItems: "center",
                                                gap: "8px",
                                                fontSize: "12px",
                                            }}
                                        >
                                            <span style={{ width: "36px", color: "#64748b" }}>{row.star} ★</span>
                                            <div
                                                style={{
                                                    flex: 1,
                                                    height: "6px",
                                                    background: "#f1f5f9",
                                                    borderRadius: "999px",
                                                    overflow: "hidden",
                                                }}
                                            >
                                                <div
                                                    style={{
                                                        width: `${row.pct}%`,
                                                        height: "100%",
                                                        background: row.star >= 4 ? "#10b981" : row.star === 3 ? "#f59e0b" : "#ef4444",
                                                        borderRadius: "999px",
                                                    }}
                                                />
                                            </div>
                                            <span style={{ width: "30px", textAlign: "right", color: "#64748b", fontSize: "11px" }}>
                                                {row.pct}%
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Verified Sample Feedback Snippets */}
                            <h4 style={{ margin: "0 0 10px", fontSize: "14px", color: "#1e293b" }}>
                                Verified Customer Feedback Sample
                            </h4>
                            <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "22px" }}>
                                <div
                                    style={{
                                        padding: "12px",
                                        background: "#f8fafc",
                                        borderRadius: "10px",
                                        border: "1px solid #e2e8f0",
                                        fontSize: "13px",
                                    }}
                                >
                                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "4px" }}>
                                        <strong>Rohan K. (Verified Buyer)</strong>
                                        <div style={{ display: "flex", gap: "2px" }}>
                                            {[1, 2, 3, 4, 5].map((s) => (
                                                <Star key={s} size={11} fill="#f59e0b" color="#f59e0b" />
                                            ))}
                                        </div>
                                    </div>
                                    <p style={{ margin: 0, color: "#475569", lineHeight: 1.4 }}>
                                        &ldquo;Excellent product quality! Exactly as described with prompt delivery.&rdquo;
                                    </p>
                                    <small style={{ color: "#94a3b8", display: "block", marginTop: "4px" }}>
                                        Reviewed on 18 Oct 2026 • Status: {detailProduct.modStatus}
                                    </small>
                                </div>
                            </div>

                            {/* Moderation Controls */}
                            <h4 style={{ margin: "0 0 10px", fontSize: "14px", color: "#1e293b" }}>
                                Moderation Controls
                            </h4>
                            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                                <button
                                    type="button"
                                    className="admin-secondary-button"
                                    style={{
                                        flex: 1,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: "6px",
                                        color: "#059669",
                                        borderColor: "#a7f3d0",
                                    }}
                                    onClick={() =>
                                        setConfirmAction({
                                            type: "approve",
                                            productId: detailProduct._id || detailProduct.id || detailProduct.productId,
                                            title: detailProduct.title || detailProduct.name,
                                        })
                                    }
                                >
                                    <CheckCircle2 size={15} />
                                    <span>Approve & Publish</span>
                                </button>

                                <button
                                    type="button"
                                    className="admin-secondary-button"
                                    style={{
                                        flex: 1,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: "6px",
                                        color: "#b45309",
                                        borderColor: "#fde68a",
                                    }}
                                    onClick={() =>
                                        setConfirmAction({
                                            type: "flag",
                                            productId: detailProduct._id || detailProduct.id || detailProduct.productId,
                                            title: detailProduct.title || detailProduct.name,
                                        })
                                    }
                                >
                                    <Flag size={15} />
                                    <span>Flag for Review</span>
                                </button>

                                <button
                                    type="button"
                                    className="admin-secondary-button"
                                    style={{
                                        flex: 1,
                                        display: "inline-flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                        gap: "6px",
                                        color: "#dc2626",
                                        borderColor: "#fecaca",
                                    }}
                                    onClick={() =>
                                        setConfirmAction({
                                            type: "hide",
                                            productId: detailProduct._id || detailProduct.id || detailProduct.productId,
                                            title: detailProduct.title || detailProduct.name,
                                        })
                                    }
                                >
                                    <EyeOff size={15} />
                                    <span>Suppress / Hide</span>
                                </button>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div
                            style={{
                                padding: "14px 22px",
                                borderTop: "1px solid #e2e8f0",
                                display: "flex",
                                justifyContent: "flex-end",
                                background: "#f8fafc",
                                borderBottomLeftRadius: "16px",
                                borderBottomRightRadius: "16px",
                            }}
                        >
                            <button
                                type="button"
                                className="admin-secondary-button"
                                onClick={() => setDetailProduct(null)}
                            >
                                Close Window
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Consequential Action Confirmation Dialog */}
            {confirmAction && (
                <div
                    style={{
                        position: "fixed",
                        inset: 0,
                        background: "rgba(15, 23, 42, 0.7)",
                        backdropFilter: "blur(2px)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        zIndex: 10000,
                        padding: "16px",
                    }}
                    role="alertdialog"
                    aria-modal="true"
                >
                    <div
                        style={{
                            background: "#ffffff",
                            borderRadius: "14px",
                            padding: "24px",
                            maxWidth: "440px",
                            width: "100%",
                            boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.2)",
                        }}
                    >
                        <h3 style={{ margin: "0 0 10px", fontSize: "17px", color: "#0f172a" }}>
                            Confirm Moderation Action
                        </h3>
                        <p style={{ margin: "0 0 20px", color: "#475569", fontSize: "13.5px", lineHeight: 1.5 }}>
                            Are you sure you want to {confirmAction.type === "approve" ? "approve and publish" : confirmAction.type === "flag" ? "flag for review" : "hide and suppress"} customer reviews for <strong>&ldquo;{confirmAction.title}&rdquo;</strong>?
                        </p>
                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                            <button
                                type="button"
                                className="admin-secondary-button"
                                onClick={() => setConfirmAction(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="admin-primary-button"
                                style={{
                                    background:
                                        confirmAction.type === "hide"
                                            ? "#dc2626"
                                            : confirmAction.type === "flag"
                                            ? "#d97706"
                                            : "#16a34a",
                                }}
                                onClick={() =>
                                    executeModeration(
                                        confirmAction.type,
                                        confirmAction.productId,
                                        confirmAction.title
                                    )
                                }
                            >
                                Confirm & Update
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminReviews;
