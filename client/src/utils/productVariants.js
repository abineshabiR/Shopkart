/**
 * Product Variant Utilities for ShopKart
 *
 * Handles:
 * 1. Color swatches and metallic/gradient styling
 * 2. Color-to-image dynamic matching
 * 3. Storage capacity parsing, validation, and dynamic tier pricing
 * 4. Safe variant option extraction and formatting
 */

// Color Swatch Styling (CSS colors, gradients, and borders)
export const COLOR_SWATCH_MAP = {
    // Titanium Series
    "natural titanium": {
        background: "linear-gradient(135deg, #d3c7b6, #b7a996)",
        border: "#a89985",
        text: "#2b2620",
    },
    "blue titanium": {
        background: "linear-gradient(135deg, #37475a, #1f2a37)",
        border: "#202e3d",
        text: "#ffffff",
    },
    "white titanium": {
        background: "linear-gradient(135deg, #f7f7f8, #e2e4e8)",
        border: "#cbd5e1",
        text: "#1e293b",
    },
    "black titanium": {
        background: "linear-gradient(135deg, #2a2b2e, #141517)",
        border: "#0f172a",
        text: "#ffffff",
    },
    "titanium black": {
        background: "linear-gradient(135deg, #2c2d30, #161719)",
        border: "#0f172a",
        text: "#ffffff",
    },
    "titanium gray": {
        background: "linear-gradient(135deg, #8a8d91, #63676d)",
        border: "#4b5563",
        text: "#ffffff",
    },
    "titanium violet": {
        background: "linear-gradient(135deg, #5b556b, #3b3548)",
        border: "#312e38",
        text: "#ffffff",
    },

    // Standard & Metallic
    black: { background: "#18181b", border: "#09090b", text: "#ffffff" },
    "bold black": { background: "#09090b", border: "#000000", text: "#ffffff" },
    "silky black": { background: "#1f242d", border: "#111827", text: "#ffffff" },
    white: { background: "#ffffff", border: "#cbd5e1", text: "#0f172a" },
    "pure white": { background: "#ffffff", border: "#cbd5e1", text: "#0f172a" },
    silver: { background: "linear-gradient(135deg, #f3f4f6, #d1d5db)", border: "#9ca3af", text: "#1f2937" },
    grey: { background: "#6b7280", border: "#4b5563", text: "#ffffff" },
    gray: { background: "#6b7280", border: "#4b5563", text: "#ffffff" },
    "dark grey": { background: "#374151", border: "#1f2937", text: "#ffffff" },
    gold: { background: "linear-gradient(135deg, #fef08a, #ca8a04)", border: "#a16207", text: "#713f12" },
    "rose gold": { background: "linear-gradient(135deg, #fbcfe8, #f472b6)", border: "#db2777", text: "#831843" },

    // Chromatics & Hues
    blue: { background: "linear-gradient(135deg, #3b82f6, #1d4ed8)", border: "#1e40af", text: "#ffffff" },
    "midnight blue": { background: "linear-gradient(135deg, #1e3a8a, #0f172a)", border: "#172554", text: "#ffffff" },
    "submarine blue": { background: "linear-gradient(135deg, #0284c7, #0369a1)", border: "#075985", text: "#ffffff" },
    "cider cyan": { background: "linear-gradient(135deg, #06b6d4, #0891b2)", border: "#0e7490", text: "#ffffff" },
    cyan: { background: "#06b6d4", border: "#0891b2", text: "#ffffff" },
    green: { background: "linear-gradient(135deg, #22c55e, #15803d)", border: "#166534", text: "#ffffff" },
    "emerald green": { background: "linear-gradient(135deg, #10b981, #047857)", border: "#065f46", text: "#ffffff" },
    red: { background: "linear-gradient(135deg, #ef4444, #b91c1c)", border: "#991b1b", text: "#ffffff" },
    brown: { background: "#78350f", border: "#451a03", text: "#ffffff" },
    tan: { background: "#d97706", border: "#b45309", text: "#ffffff" },
    "luxe lavender": { background: "linear-gradient(135deg, #c084fc, #9333ea)", border: "#7e22ce", text: "#ffffff" },
    lavender: { background: "#e9d5ff", border: "#c084fc", text: "#581c87" },
    purple: { background: "linear-gradient(135deg, #a855f7, #7e22ce)", border: "#6b21a8", text: "#ffffff" },
    yellow: { background: "#facc15", border: "#eab308", text: "#713f12" },
    beige: { background: "#f5f5dc", border: "#d4d4aa", text: "#444422" },
    wood: { background: "linear-gradient(135deg, #b45309, #78350f)", border: "#451a03", text: "#ffffff" },
    orange: { background: "linear-gradient(135deg, #f97316, #c2410c)", border: "#9a3412", text: "#ffffff" },
    pink: { background: "linear-gradient(135deg, #f472b6, #db2777)", border: "#be185d", text: "#ffffff" },
};

export function getColorSwatch(colorName) {
    if (!colorName) {
        return { background: "#94a3b8", border: "#64748b", text: "#ffffff" };
    }
    const normalized = String(colorName).trim().toLowerCase();
    if (COLOR_SWATCH_MAP[normalized]) {
        return COLOR_SWATCH_MAP[normalized];
    }
    // Check partial matches (e.g. "dark grey" -> grey)
    for (const [key, swatch] of Object.entries(COLOR_SWATCH_MAP)) {
        if (normalized.includes(key) || key.includes(normalized)) {
            return swatch;
        }
    }
    return { background: "#64748b", border: "#475569", text: "#ffffff" };
}

// Curated high-resolution images for popular models & colors
export const CURATED_COLOR_IMAGES = {
    // iPhone 15 Pro Max
    "iphone 15 pro max": {
        "natural titanium": "https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=900&q=80",
        "blue titanium": "https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?auto=format&fit=crop&w=900&q=80",
        "white titanium": "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=900&q=80",
        "black titanium": "https://images.unsplash.com/photo-1512499617640-c74ae3a79d37?auto=format&fit=crop&w=900&q=80",
    },
    // Samsung Galaxy S24 Ultra
    "galaxy s24 ultra": {
        "titanium black": "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=900&q=80",
        "titanium gray": "https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=900&q=80",
        "titanium violet": "https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=900&q=80",
    },
    // OnePlus 12
    "oneplus 12": {
        "emerald green": "https://images.unsplash.com/photo-1565630916779-e303be97b6f5?auto=format&fit=crop&w=900&q=80",
        "silky black": "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=80",
    },
    // Nothing Phone
    "nothing phone": {
        "dark grey": "https://images.unsplash.com/photo-1567581935884-3349723552ca?auto=format&fit=crop&w=900&q=80",
        white: "https://images.unsplash.com/photo-1592750475338-74b7b21085ab?auto=format&fit=crop&w=900&q=80",
    },
    // Samsung Smartphone
    smartphone: {
        black: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80",
        blue: "https://images.unsplash.com/photo-1575695342320-d2d2d2f9b73f?auto=format&fit=crop&w=900&q=80",
        silver: "https://images.unsplash.com/photo-1580910051074-3eb694886505?auto=format&fit=crop&w=900&q=80",
    },
    // HP Laptop
    laptop: {
        silver: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80",
        black: "https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?auto=format&fit=crop&w=900&q=80",
    },
    // Wireless Headphones
    "wireless headphones": {
        black: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
        blue: "https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=900&q=80",
        white: "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=80",
    },
    // Smart Watch
    "smart watch": {
        black: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80",
        silver: "https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1?auto=format&fit=crop&w=900&q=80",
        blue: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=900&q=80",
    },
    // Running Shoes
    "running shoes": {
        blue: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80",
        black: "https://images.unsplash.com/photo-1595950653106-6c9ebd614d3a?auto=format&fit=crop&w=900&q=80",
        brown: "https://images.unsplash.com/photo-1539185441755-769473a23570?auto=format&fit=crop&w=900&q=80",
    },
    // Casual Backpack
    "casual backpack": {
        black: "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80",
        blue: "https://images.unsplash.com/photo-1622560480605-d83c853bc5c3?auto=format&fit=crop&w=900&q=80",
        brown: "https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=900&q=80",
    },
    // Cotton T Shirt
    "cotton t shirt": {
        black: "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80",
        white: "https://images.unsplash.com/photo-1581655353564-df123a1eb820?auto=format&fit=crop&w=900&q=80",
        blue: "https://images.unsplash.com/photo-1618354691373-d851c5c3a990?auto=format&fit=crop&w=900&q=80",
        grey: "https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?auto=format&fit=crop&w=900&q=80",
    },
    // Bluetooth Speaker
    "bluetooth speaker": {
        black: "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=80",
        blue: "https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=900&q=80",
        red: "https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=900&q=80",
    },
    // Sunglasses
    sunglasses: {
        black: "https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&w=900&q=80",
        brown: "https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=900&q=80",
        gold: "https://images.unsplash.com/photo-1577803645773-f96470509666?auto=format&fit=crop&w=900&q=80",
    },
    // Boat Airdopes
    "boat airdopes": {
        "bold black": "https://images.unsplash.com/photo-1606220588913-b3aacb4d2f46?auto=format&fit=crop&w=900&q=80",
        "pure white": "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80",
        "cider cyan": "https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=900&q=80",
    },
    // Sony WH-1000XM5
    "sony wh-1000xm5": {
        black: "https://images.unsplash.com/photo-1577174881658-0f30ed549adc?auto=format&fit=crop&w=900&q=80",
        silver: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
        "midnight blue": "https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=900&q=80",
    },
    // Razer Headset
    "razer blackshark": {
        black: "https://images.unsplash.com/photo-1599669454699-248893623440?auto=format&fit=crop&w=900&q=80",
        green: "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=80",
        white: "https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=900&q=80",
    },
};

/**
 * Dynamically resolves the best product image for a chosen color.
 */
export function getColorImage(product, colorName) {
    if (!product || !colorName) return null;

    const normalizedColor = String(colorName).trim().toLowerCase();

    // 1. Direct explicit mapping on product (colorImages or imagesByColor)
    const colorImages = product.colorImages || product.imagesByColor;
    if (colorImages && typeof colorImages === "object") {
        for (const [key, val] of Object.entries(colorImages)) {
            if (key.trim().toLowerCase() === normalizedColor && typeof val === "string") {
                return val;
            }
        }
    }

    // 2. Variants array check
    if (Array.isArray(product.variants)) {
        const matchingVariant = product.variants.find((v) => {
            const vColor = v.color || v.Color || v?.options?.Color;
            return vColor && String(vColor).trim().toLowerCase() === normalizedColor && v.image;
        });
        if (matchingVariant?.image) {
            return matchingVariant.image;
        }
    }

    // 3. Keyword matching in product image lists (images / imageUrls)
    const allImages = [
        ...(Array.isArray(product.images) ? product.images : []),
        ...(Array.isArray(product.imageUrls) ? product.imageUrls : []),
    ];

    if (allImages.length > 1) {
        // Look for exact color token in image url
        const cleanTokens = normalizedColor.split(/\s+/).filter((t) => t.length > 2);
        for (const img of allImages) {
            if (typeof img === "string") {
                const lowerImg = img.toLowerCase();
                if (lowerImg.includes(normalizedColor)) {
                    return img;
                }
                const matchAnyToken = cleanTokens.some((tok) => lowerImg.includes(tok));
                if (matchAnyToken) {
                    return img;
                }
            }
        }
    }

    // 4. Curated Model Lookup Table
    const productName = String(
        product.name || product.productName || product.title || ""
    ).toLowerCase();

    for (const [modelKey, colorMap] of Object.entries(CURATED_COLOR_IMAGES)) {
        if (productName.includes(modelKey)) {
            if (colorMap[normalizedColor]) {
                return colorMap[normalizedColor];
            }
            // partial match inside colorMap
            for (const [cKey, cVal] of Object.entries(colorMap)) {
                if (cKey.includes(normalizedColor) || normalizedColor.includes(cKey)) {
                    return cVal;
                }
            }
        }
    }

    return null;
}

/**
 * Parses numeric GB capacity from a string (e.g. "64GB", "128 GB", "1 TB")
 */
export function parseStorageGb(storageStr) {
    if (!storageStr) return 0;
    const str = String(storageStr).trim().toUpperCase();
    if (str.includes("TB")) {
        const num = parseFloat(str.replace(/[^0-9.]/g, ""));
        return (num || 1) * 1024;
    }
    const num = parseFloat(str.replace(/[^0-9.]/g, ""));
    return num || 0;
}

/**
 * Normalizes raw option values from array or delimited strings
 */
export function normalizeOptionValues(rawValues) {
    if (Array.isArray(rawValues)) {
        return rawValues.map((v) => String(v).trim()).filter(Boolean);
    }
    if (typeof rawValues === "string") {
        if (rawValues.includes(",")) {
            return rawValues.split(",").map((v) => v.trim()).filter(Boolean);
        }
        return rawValues.split(/\s+/).map((v) => v.trim()).filter(Boolean);
    }
    return [];
}

/**
 * Calculates dynamic pricing for a selected storage variant
 */
export function getStoragePricing(product, selectedStorage, allStorageOptions = []) {
    const basePrice = Number(product?.price ?? 0);
    const baseOldPrice = Number(product?.oldPrice ?? product?.originalPrice ?? basePrice);

    if (!selectedStorage) {
        return {
            price: basePrice,
            oldPrice: baseOldPrice,
            delta: 0,
            isBase: true,
            deltaLabel: "Base",
        };
    }

    // 1. Explicit storage pricing on product
    const explicitPrices = product?.storagePrices || product?.storagePricing || product?.priceByStorage;
    if (explicitPrices && typeof explicitPrices === "object") {
        const normSelected = String(selectedStorage).trim().toLowerCase();
        for (const [k, v] of Object.entries(explicitPrices)) {
            if (k.trim().toLowerCase() === normSelected) {
                const numericVal = Number(v);
                if (numericVal > 1000) {
                    const delta = numericVal - basePrice;
                    return {
                        price: numericVal,
                        oldPrice: baseOldPrice + delta,
                        delta,
                        isBase: delta === 0,
                        deltaLabel: delta > 0 ? `+₹${delta.toLocaleString("en-IN")}` : delta === 0 ? "Included" : `-₹${Math.abs(delta).toLocaleString("en-IN")}`,
                    };
                } else if (!isNaN(numericVal)) {
                    // Delta format
                    const delta = numericVal;
                    return {
                        price: basePrice + delta,
                        oldPrice: baseOldPrice + delta,
                        delta,
                        isBase: delta === 0,
                        deltaLabel: delta > 0 ? `+₹${delta.toLocaleString("en-IN")}` : delta === 0 ? "Included" : `-₹${Math.abs(delta).toLocaleString("en-IN")}`,
                    };
                }
            }
        }
    }

    // 2. Dynamic Tier-Based Pricing Heuristic
    const parsedOptions = allStorageOptions.map((opt) => ({
        original: opt,
        gb: parseStorageGb(opt),
    })).sort((a, b) => a.gb - b.gb);

    const baseGb = parsedOptions.length > 0 ? parsedOptions[0].gb : 0;
    const currentGb = parseStorageGb(selectedStorage);

    if (currentGb <= baseGb || baseGb === 0) {
        return {
            price: basePrice,
            oldPrice: baseOldPrice,
            delta: 0,
            isBase: true,
            deltaLabel: "Included",
        };
    }

    let delta = 0;
    // Tiered increments based on product price bracket
    if (basePrice >= 90000) {
        // Ultra-flagship (iPhone 15 Pro Max, S24 Ultra)
        if (currentGb >= 1024) {
            delta = baseGb === 256 ? 40000 : 20000;
        } else if (currentGb >= 512) {
            delta = 20000;
        } else if (currentGb >= 256) {
            delta = 10000;
        }
    } else if (basePrice >= 40000) {
        // Premium (OnePlus 12, HP Laptop)
        if (currentGb >= 1024) {
            delta = 12000;
        } else if (currentGb >= 512) {
            delta = 7000;
        } else if (currentGb >= 256) {
            delta = 4000;
        }
    } else if (basePrice >= 18000) {
        // Mid-range
        if (currentGb >= 512) {
            delta = 6000;
        } else if (currentGb >= 256) {
            delta = 3500;
        } else if (currentGb >= 128) {
            delta = 2000;
        }
    } else {
        // Budget smartphones (e.g. Samsung Smartphone 14,999)
        if (currentGb >= 512) {
            delta = 5000;
        } else if (currentGb >= 256) {
            delta = 3000;
        } else if (currentGb >= 128) {
            delta = 1500;
        }
    }

    const price = basePrice + delta;
    const oldPrice = baseOldPrice > basePrice
        ? basePrice + delta + Math.round((baseOldPrice - basePrice) * 1.05)
        : baseOldPrice + delta;

    return {
        price,
        oldPrice,
        delta,
        isBase: delta === 0,
        deltaLabel: delta > 0 ? `+₹${delta.toLocaleString("en-IN")}` : "Included",
    };
}
