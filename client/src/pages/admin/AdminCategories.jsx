import { useEffect, useMemo, useState } from "react";
import { readProducts, writeProducts, updateProductOnServer } from "../../utils_admin";
import { clearProductsCache } from "../../api/products";
import API_BASE_URL from "../../config/api";

const defaultCategories = [
    "Mobiles",
    "Laptops",
    "Electronics",
    "Fashion",
    "Home & Kitchen",
    "Beauty",
    "Accessories"
];

function AdminCategories() {
    const [categories, setCategories] = useState(defaultCategories);
    const [products, setProducts] = useState([]);
    const [categoryName, setCategoryName] = useState("");
    const [search, setSearch] = useState("");
    const [editingCategory, setEditingCategory] = useState(null);
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error' | 'warning', message: '' }
    const [deleteBlockedModal, setDeleteBlockedModal] = useState(null); // { category, count, sampleTitles }

    /*
     * Load Categories & Products cleanly in adherence to React 19 rules
     */
    useEffect(() => {
        let isMounted = true;

        const loadData = () => {
            let loadedCategories = [...defaultCategories];

            // 1. Read stored categories
            try {
                const savedCategories = localStorage.getItem("shopkartCategories");
                if (savedCategories) {
                    const parsed = JSON.parse(savedCategories);
                    if (Array.isArray(parsed) && parsed.length > 0) {
                        loadedCategories = parsed;
                    }
                }
            } catch (error) {
                console.error("Unable to load categories:", error);
            }

            // 2. Read products from local storage / cache
            let localProducts;
            try {
                localProducts = readProducts() || [];
            } catch {
                localProducts = [];
            }

            // Merge any product categories into category set
            const catSet = new Set(loadedCategories);
            localProducts.forEach((p) => {
                if (p.category && typeof p.category === "string" && p.category.trim()) {
                    catSet.add(p.category.trim());
                }
            });

            if (isMounted) {
                setCategories(Array.from(catSet));
                setProducts(localProducts);
            }

            // Also synchronize with backend API products
            fetch(`${API_BASE_URL}/api/products`)
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    if (isMounted && Array.isArray(data?.products) && data.products.length > 0) {
                        setProducts(data.products);
                        const updatedSet = new Set(Array.from(catSet));
                        data.products.forEach((p) => {
                            if (p.category && typeof p.category === "string" && p.category.trim()) {
                                updatedSet.add(p.category.trim());
                            }
                        });
                        setCategories(Array.from(updatedSet));
                    }
                })
                .catch((err) => {
                    console.warn("Categories backend sync:", err.message);
                });
        };

        const timer = setTimeout(loadData, 0);
        return () => {
            isMounted = false;
            clearTimeout(timer);
        };
    }, []);

    // Save categories to localStorage whenever they change
    useEffect(() => {
        try {
            localStorage.setItem("shopkartCategories", JSON.stringify(categories));
        } catch (e) {
            console.error("Failed to save categories:", e);
        }
    }, [categories]);

    // Compute live product counts per category
    const categoryStats = useMemo(() => {
        const counts = {};
        products.forEach((p) => {
            const cat = String(p.category || "").trim().toLowerCase();
            if (cat) {
                counts[cat] = (counts[cat] || 0) + 1;
            }
        });
        return counts;
    }, [products]);

    const getAssignedCount = (category) => {
        return categoryStats[category.trim().toLowerCase()] || 0;
    };

    const getAssignedProducts = (category) => {
        const target = category.trim().toLowerCase();
        return products.filter((p) => String(p.category || "").trim().toLowerCase() === target);
    };

    // Filter categories by search
    const filteredCategories = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return categories;
        return categories.filter((category) => category.toLowerCase().includes(q));
    }, [categories, search]);

    const handleFormSubmit = (event) => {
        event.preventDefault();
        const name = categoryName.trim();

        if (!name) {
            setFeedback({ type: "error", message: "Category name cannot be empty." });
            return;
        }

        const isDuplicate = categories.some(
            (c) => c.toLowerCase() === name.toLowerCase() && c.toLowerCase() !== (editingCategory || "").toLowerCase()
        );

        if (isDuplicate) {
            setFeedback({ type: "error", message: `Category "${name}" already exists.` });
            return;
        }

        if (editingCategory !== null) {
            const oldName = editingCategory;
            const updatedCategories = categories.map((cat) => (cat === oldName ? name : cat));
            setCategories(updatedCategories);

            // Reassign existing products from oldName to newName (local + MongoDB)
            const affectedProducts = products.filter(
                (prod) => String(prod.category || "").trim().toLowerCase() === oldName.toLowerCase()
            );
            const assignedCount = affectedProducts.length;
            if (assignedCount > 0) {
                const updatedProducts = products.map((prod) => {
                    if (String(prod.category || "").trim().toLowerCase() === oldName.toLowerCase()) {
                        return { ...prod, category: name };
                    }
                    return prod;
                });
                writeProducts(updatedProducts);
                setProducts(updatedProducts);
                clearProductsCache();
                window.dispatchEvent(new Event("shopkart-products-updated"));

                Promise.allSettled(
                    affectedProducts.map((p) => {
                        const targetId = p._id || p.productId || p.id;
                        return targetId ? updateProductOnServer(targetId, { category: name }) : Promise.resolve();
                    })
                ).catch(() => {});
            }

            setFeedback({
                type: "success",
                message: assignedCount > 0
                    ? `Category renamed to "${name}" and updated across ${assignedCount} assigned product(s)!`
                    : `Category renamed to "${name}" successfully!`
            });
            setEditingCategory(null);
        } else {
            setCategories([...categories, name]);
            setFeedback({ type: "success", message: `Category "${name}" created successfully!` });
        }

        setCategoryName("");
    };

    const handleEdit = (category) => {
        setEditingCategory(category);
        setCategoryName(category);
        setFeedback(null);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const handleDeleteCategory = (category) => {
        setFeedback(null);
        const assigned = getAssignedProducts(category);

        // Mandatory Preservation Rule: Block deletion if products are assigned
        if (assigned.length > 0) {
            const sampleTitles = assigned.slice(0, 3).map((p) => p.title || p.name || p.productName);
            setDeleteBlockedModal({
                category,
                count: assigned.length,
                sampleTitles
            });
            return;
        }

        const confirmed = window.confirm(
            `Are you sure you want to delete category "${category}"? No products are currently assigned to this category.`
        );
        if (!confirmed) return;

        setCategories((prev) => prev.filter((item) => item !== category));
        setFeedback({ type: "success", message: `Category "${category}" deleted successfully.` });
    };

    const totalInUse = useMemo(() => {
        return categories.filter((c) => (categoryStats[c.trim().toLowerCase()] || 0) > 0).length;
    }, [categories, categoryStats]);

    return (
        <div className="admin-page">
            {/* Header */}
            <div className="admin-page-header">
                <div>
                    <h1>Category Management</h1>
                    <p>Organize your product taxonomy and department classifications.</p>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                    <div className="admin-cat-pill" style={{ padding: "6px 14px", fontSize: "13px" }}>
                        {categories.length} Total Categories
                    </div>
                </div>
            </div>

            {/* Alert Feedback Banner */}
            {feedback && (
                <div className={`admin-alert-banner ${feedback.type}`}>
                    <span>
                        {feedback.type === "success" ? "✓ " : feedback.type === "warning" ? "⚠ " : "✕ "}
                        {feedback.message}
                    </span>
                    <button
                        type="button"
                        onClick={() => setFeedback(null)}
                        style={{ border: 0, background: "transparent", cursor: "pointer", fontSize: "16px", fontWeight: "bold" }}
                    >
                        ×
                    </button>
                </div>
            )}

            {/* Top KPI Stat Row */}
            <div className="admin-category-stat-row">
                <div className="admin-stat-card">
                    <div>
                        <p>Total Departments</p>
                        <h2>{categories.length}</h2>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Categories in Active Use</p>
                        <h2 style={{ color: "#059669" }}>{totalInUse}</h2>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Unassigned Categories</p>
                        <h2 style={{ color: "#64748b" }}>{Math.max(0, categories.length - totalInUse)}</h2>
                    </div>
                </div>
                <div className="admin-stat-card">
                    <div>
                        <p>Total Catalog Products</p>
                        <h2 style={{ color: "#2563eb" }}>{products.length}</h2>
                    </div>
                </div>
            </div>

            {/* Add / Edit Category Panel */}
            <div className="admin-panel" style={{ borderLeft: editingCategory ? "4px solid #f59e0b" : "4px solid #2563eb" }}>
                <div className="admin-panel-header">
                    <div>
                        <h2>{editingCategory ? `Edit Category: ${editingCategory}` : "Create New Category"}</h2>
                        <p>
                            {editingCategory
                                ? "Updating the category name will also automatically keep all assigned products synchronized."
                                : "Add a new department category for your catalog products."}
                        </p>
                    </div>
                </div>

                <form className="admin-category-form" onSubmit={handleFormSubmit}>
                    <div className="admin-category-input-wrapper">
                        <label style={{ display: "block", fontSize: "13px", fontWeight: 600, marginBottom: "6px", color: "#334155" }}>
                            Category Name <span className="admin-input-required">*</span>
                        </label>
                        <input
                            type="text"
                            className="admin-input"
                            value={categoryName}
                            onChange={(event) => setCategoryName(event.target.value)}
                            placeholder="e.g. Smart Home, Gaming, Footwear"
                            autoFocus={editingCategory !== null}
                        />
                    </div>

                    <div className="admin-category-form-actions" style={{ display: "flex", gap: "8px", alignItems: "flex-end" }}>
                        {editingCategory && (
                            <button
                                type="button"
                                className="admin-secondary-button"
                                onClick={() => {
                                    setEditingCategory(null);
                                    setCategoryName("");
                                    setFeedback(null);
                                }}
                            >
                                Cancel
                            </button>
                        )}
                        <button type="submit" className="admin-primary-button">
                            {editingCategory ? "Update Category" : "+ Add Category"}
                        </button>
                    </div>
                </form>
            </div>

            {/* Categories Directory Panel */}
            <div className="admin-panel">
                <div className="admin-panel-header">
                    <div>
                        <h2>All Categories ({filteredCategories.length})</h2>
                        <p>Search and manage existing categories and inspect assigned product inventory.</p>
                    </div>

                    <div style={{ width: "min(320px, 100%)" }}>
                        <input
                            type="text"
                            className="admin-input"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search categories..."
                        />
                    </div>
                </div>

                {filteredCategories.length === 0 ? (
                    <div className="admin-empty-state">
                        <div className="admin-empty-icon">🏷️</div>
                        <h3>No categories found</h3>
                        <p>No category names matched "{search}".</p>
                        <button
                            type="button"
                            className="admin-secondary-button"
                            onClick={() => setSearch("")}
                            style={{ marginTop: "12px" }}
                        >
                            Clear Search
                        </button>
                    </div>
                ) : (
                    <div className="admin-category-grid">
                        {filteredCategories.map((category) => {
                            const count = getAssignedCount(category);
                            const hasProducts = count > 0;
                            const initials = category.slice(0, 2).toUpperCase();

                            return (
                                <div className="admin-category-card" key={category}>
                                    <div style={{ display: "flex", alignItems: "center", gap: "14px", minWidth: 0 }}>
                                        <div className="admin-category-emblem">
                                            {initials}
                                        </div>

                                        <div style={{ minWidth: 0 }}>
                                            <h3 style={{ margin: 0, fontSize: "15px", color: "#0f172a", fontWeight: 700 }}>
                                                {category}
                                            </h3>
                                            <div className={`admin-category-prod-count ${hasProducts ? "has-items" : ""}`}>
                                                <span>{hasProducts ? "●" : "○"}</span>
                                                <strong>{count}</strong> {count === 1 ? "product" : "products"} assigned
                                            </div>
                                        </div>
                                    </div>

                                    <div style={{ display: "flex", gap: "6px" }}>
                                        <button
                                            type="button"
                                            className="admin-edit-button"
                                            onClick={() => handleEdit(category)}
                                            title="Edit Category"
                                        >
                                            Edit
                                        </button>
                                        <button
                                            type="button"
                                            className="admin-delete-button"
                                            onClick={() => handleDeleteCategory(category)}
                                            title={hasProducts ? `Protected: In use by ${count} product(s)` : "Delete Category"}
                                            style={{
                                                opacity: hasProducts ? 0.8 : 1
                                            }}
                                        >
                                            Delete
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Category Deletion Safety Guard Modal */}
            {deleteBlockedModal && (
                <div className="admin-modal-overlay">
                    <div className="admin-modal" style={{ maxWidth: "520px" }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#b45309", marginBottom: "12px" }}>
                            <span style={{ fontSize: "24px" }}>⚠️</span>
                            <h2 style={{ margin: 0, fontSize: "18px", color: "#92400e" }}>
                                Category Protected from Deletion
                            </h2>
                        </div>

                        <p style={{ fontSize: "14px", color: "#334155", lineHeight: "1.5", marginBottom: "14px" }}>
                            Category <strong>"{deleteBlockedModal.category}"</strong> cannot be deleted because it currently has{" "}
                            <strong style={{ color: "#b45309" }}>{deleteBlockedModal.count} active product(s)</strong> assigned to it.
                        </p>

                        <div style={{ background: "#f8fafc", padding: "12px 14px", borderRadius: "8px", border: "1px solid #e2e8f0", marginBottom: "16px" }}>
                            <span style={{ fontSize: "12px", fontWeight: 700, color: "#64748b", textTransform: "uppercase" }}>
                                Example Assigned Products:
                            </span>
                            <ul style={{ margin: "6px 0 0 16px", padding: 0, fontSize: "13px", color: "#1e293b" }}>
                                {deleteBlockedModal.sampleTitles.map((title, i) => (
                                    <li key={i} style={{ marginBottom: "3px" }}>{title}</li>
                                ))}
                                {deleteBlockedModal.count > deleteBlockedModal.sampleTitles.length && (
                                    <li style={{ color: "#64748b", fontStyle: "italic" }}>
                                        ...and {deleteBlockedModal.count - deleteBlockedModal.sampleTitles.length} more products
                                    </li>
                                )}
                            </ul>
                        </div>

                        <p style={{ fontSize: "12.5px", color: "#64748b", margin: "0 0 20px" }}>
                            To protect catalog integrity and avoid creating orphaned products on the customer storefront, please reassign or delete these products in Product Management before deleting this category.
                        </p>

                        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
                            <button
                                type="button"
                                className="admin-primary-button"
                                onClick={() => setDeleteBlockedModal(null)}
                            >
                                Understood
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AdminCategories;