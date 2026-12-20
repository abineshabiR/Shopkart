const mongoose = require("mongoose");

const Product =
    require("../models/Product");


/*
 * ---------------------------------------------------------
 * BUILD PRODUCT VARIANTS
 * ---------------------------------------------------------
 */
function buildVariantsForProduct(product) {
    if (Array.isArray(product.variants) && product.variants.length > 0) {
        return product.variants.map((v, idx) => ({
            variantId: v.variantId || `${product._id || product.id || "var"}-${idx}`,
            sku: v.sku || `${product.sku || "SK"}-V${idx + 1}`,
            color: v.color || "",
            storage: v.storage || "",
            price: Number(v.price || product.discountPrice || product.price || 0),
            oldPrice: Number(v.oldPrice || product.oldPrice || product.price || 0),
            stock: Number(v.stock ?? product.stock ?? 0),
            inStock: Number(v.stock ?? product.stock ?? 0) > 0,
            image: v.image || product.image || (Array.isArray(product.images) ? product.images[0] : ""),
            isVerified: v.isVerified !== false
        }));
    }

    const options = product.options || {};
    const colors = Array.isArray(options.Color || options.color || options.colors)
        ? (options.Color || options.color || options.colors)
        : [];
    const storages = Array.isArray(options.Storage || options.storage || options.storages)
        ? (options.Storage || options.storage || options.storages)
        : [];

    const basePrice = Number(product.discountPrice ?? product.price ?? product.originalPrice ?? 0);
    const baseOldPrice = Number(product.oldPrice ?? product.originalPrice ?? basePrice);
    const totalStock = typeof product.stock === "object" && product.stock !== null
        ? Number(product.stock.quantity ?? product.stock.count ?? 0)
        : Number(product.stock ?? 0);
    const colorImages = product.colorImages || product.imagesByColor || {};
    const storagePrices = product.storagePrices || product.storagePricing || {};

    const variants = [];
    const mainImg = product.image || (Array.isArray(product.images) ? product.images[0] : (Array.isArray(product.imageUrls) ? product.imageUrls[0] : ""));

    if (colors.length > 0 && storages.length > 0) {
        const perVariantStock = totalStock > 0 ? Math.max(1, Math.floor(totalStock / (colors.length * storages.length))) : 0;
        colors.forEach((col) => {
            storages.forEach((stg) => {
                const varColorImg = colorImages[col] || colorImages[col.toLowerCase()] || mainImg;
                const explicitPrice = storagePrices[stg] || storagePrices[stg.toLowerCase()];
                const varPrice = explicitPrice ? Number(explicitPrice) : basePrice;
                variants.push({
                    variantId: `${product._id || product.id || "var"}-${col.toLowerCase().replace(/[^a-z0-9]/g, "")}-${stg.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
                    sku: `${product.sku || "SK"}-${col.slice(0, 3).toUpperCase()}-${stg.replace(/[^0-9A-Z]/gi, "")}`,
                    color: String(col).trim(),
                    storage: String(stg).trim(),
                    price: varPrice,
                    oldPrice: baseOldPrice + (varPrice - basePrice),
                    stock: perVariantStock,
                    inStock: perVariantStock > 0,
                    image: varColorImg,
                    isVerified: true
                });
            });
        });
    } else if (colors.length > 0) {
        const perVariantStock = totalStock > 0 ? Math.max(1, Math.floor(totalStock / colors.length)) : 0;
        colors.forEach((col) => {
            const varColorImg = colorImages[col] || colorImages[col.toLowerCase()] || mainImg;
            variants.push({
                variantId: `${product._id || product.id || "var"}-${col.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
                sku: `${product.sku || "SK"}-${col.slice(0, 3).toUpperCase()}`,
                color: String(col).trim(),
                storage: "",
                price: basePrice,
                oldPrice: baseOldPrice,
                stock: perVariantStock,
                inStock: perVariantStock > 0,
                image: varColorImg,
                isVerified: true
            });
        });
    } else if (storages.length > 0) {
        const perVariantStock = totalStock > 0 ? Math.max(1, Math.floor(totalStock / storages.length)) : 0;
        storages.forEach((stg) => {
            const explicitPrice = storagePrices[stg] || storagePrices[stg.toLowerCase()];
            const varPrice = explicitPrice ? Number(explicitPrice) : basePrice;
            variants.push({
                variantId: `${product._id || product.id || "var"}-${stg.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
                sku: `${product.sku || "SK"}-${stg.replace(/[^0-9A-Z]/gi, "")}`,
                color: "",
                storage: String(stg).trim(),
                price: varPrice,
                oldPrice: baseOldPrice + (varPrice - basePrice),
                stock: perVariantStock,
                inStock: perVariantStock > 0,
                image: mainImg,
                isVerified: true
            });
        });
    }

    return variants;
}

/*
 * ---------------------------------------------------------
 * NORMALIZE PRODUCT
 * ---------------------------------------------------------
 */
function normalizeProduct(product) {
    if (!product) {
        return null;
    }

    const imageUrls =
        Array.isArray(product.imageUrls)
            ? product.imageUrls
            : Array.isArray(product.images)
                ? product.images
                : product.image
                    ? [product.image]
                    : [];

    const mainImage =
        product.image ||
        imageUrls[0] ||
        "";

    const sellingPrice =
        Number(
            product.discountPrice ??
            product.price ??
            product.originalPrice ??
            0
        );

    const originalPrice =
        Number(
            product.oldPrice ??
            product.originalPrice ??
            product.price ??
            sellingPrice
        );

    const stock =
        typeof product.stock === "object" && product.stock !== null
            ? Number(product.stock.quantity ?? product.stock.count ?? product.stock.stock ?? 0)
            : Number(product.stock ?? 0);

    const variants = buildVariantsForProduct(product);

    // Dynamic brand & specifications resolution
    const brand = product.brand || "";
    const specs = product.specifications || {};

    // Warranty normalization
    const warranty = product.warranty && Object.keys(product.warranty).length > 0
        ? product.warranty
        : (specs.Warranty
            ? {
                duration: specs.Warranty,
                provider: brand || "Brand Warranty",
                coverage: "Covers hardware malfunctions and manufacturing defects.",
                exclusions: "Accidental physical drops, unauthorized liquid exposure.",
                claimProcess: "Contact authorized brand service centre or reach out to ShopKart support."
            }
            : {
                duration: "1 Year Brand Warranty",
                provider: brand || "ShopKart Assured",
                coverage: "Comprehensive coverage against internal component defects.",
                exclusions: "Physical damage and third-party alterations.",
                claimProcess: "Avail doorstep pickup via ShopKart Help Center with order invoice."
            });

    // Manufacturer normalization
    const manufacturer = product.manufacturer && Object.keys(product.manufacturer).length > 0
        ? product.manufacturer
        : {
            name: brand || "ShopKart Partner Brands",
            brand: brand || "Genuine Brand",
            model: specs["Model Number"] || product.sku || "SK-GEN-2026",
            origin: specs.Origin || "India",
            contact: "support@" + (brand ? String(brand).toLowerCase().replace(/[^a-z0-9]/g, "") : "shopkart") + ".com"
        };

    // Exchange & Return policy
    const exchangePolicy = product.exchangePolicy && Object.keys(product.exchangePolicy).length > 0
        ? product.exchangePolicy
        : {
            available: true,
            windowDays: 7,
            conditions: "Item must be in pristine condition with original box, tags, and accessories intact. Free replacement for damaged, defective, or incorrect items.",
            fee: 0
        };

    // Protection plans
    const protectionPlans = Array.isArray(product.protectionPlans) && product.protectionPlans.length > 0
        ? product.protectionPlans
        : (sellingPrice >= 5000
            ? [
                {
                    id: "plan-extended",
                    name: "1-Year Extended Warranty",
                    duration: "12 Months",
                    price: Math.max(299, Math.round(sellingPrice * 0.04)),
                    coverage: "100% cashless repairs for mechanical and electrical breakdowns after manufacturer warranty expires."
                },
                {
                    id: "plan-damage",
                    name: "Complete Damage Protection",
                    duration: "12 Months",
                    price: Math.max(499, Math.round(sellingPrice * 0.07)),
                    coverage: "Accidental drops, screen cracks, liquid spills & power surges with free doorstep pickup."
                }
            ]
            : []);

    // Highlights
    const highlights = Array.isArray(product.highlights) && product.highlights.length > 0
        ? product.highlights
        : (Array.isArray(product.offerTags) && product.offerTags.length > 0
            ? product.offerTags
            : [
                "100% Genuine Brand Certified Product",
                "Free Express Delivery with Real-time GPS Tracking",
                "7 Days Free Replacement Guarantee",
                "GST Tax Invoice & Manufacturer Warranty Included"
            ]);

    return {
        ...product,

        id:
            product.id ||
            product.productId ||
            String(product._id),

        productId:
            product.productId ||
            String(product._id),

        productName:
            product.productName ||
            product.name ||
            product.title ||
            "",

        name:
            product.name ||
            product.productName ||
            product.title ||
            "",

        title:
            product.title ||
            product.name ||
            product.productName ||
            "",

        brand:
            brand,

        price:
            sellingPrice,

        discountPrice:
            sellingPrice,

        oldPrice:
            originalPrice,

        originalPrice:
            originalPrice,

        stock:
            stock,

        inStock:
            stock > 0,

        isVerified:
            product.isVerified !== false,

        image:
            mainImage,

        images:
            imageUrls,

        imageUrls:
            imageUrls,

        currency:
            product.currency ||
            "INR",

        rating:
            Number(product.rating) || 0,

        ratingCount:
            Number(product.ratingCount) || 0,

        reviewCount:
            Number(product.reviewCount) || 0,

        purchaseCount:
            Number(product.purchaseCount) || 0,

        deliveryDays:
            Number(product.deliveryDays) || 0,

        offerTags:
            Array.isArray(product.offerTags)
                ? product.offerTags
                : [],

        specifications:
            specs,

        options:
            product.options ||
            {},

        colorImages:
            product.colorImages ||
            product.imagesByColor ||
            {},

        storagePrices:
            product.storagePrices ||
            product.storagePricing ||
            product.priceByStorage ||
            {},

        variants:
            variants,

        warranty:
            warranty,

        manufacturer:
            manufacturer,

        exchangePolicy:
            exchangePolicy,

        protectionPlans:
            protectionPlans,

        highlights:
            highlights,

        isActive:
            product.isActive !== false
    };
}


/*
 * ---------------------------------------------------------
 * GET ALL PRODUCTS
 * ---------------------------------------------------------
 */
exports.getProducts =
    async (
        req,
        res
    ) => {
        try {
            const products =
                await Product
                    .find({})
                    .sort({
                        createdAt: -1
                    })
                    .lean();


            const normalizedProducts =
                products.map(
                    normalizeProduct
                );


            return res.json(
                {
                    success: true,

                    count:
                        normalizedProducts.length,

                    products:
                        normalizedProducts
                }
            );

        } catch (error) {
            console.error(
                "GET PRODUCTS ERROR:",
                error
            );


            return res.status(500).json(
                {
                    success: false,

                    message:
                        "Failed to fetch products",

                    error:
                        error.message
                }
            );
        }
    };


/*
 * ---------------------------------------------------------
 * GET SINGLE PRODUCT
 * ---------------------------------------------------------
 */
exports.getProduct =
    async (
        req,
        res
    ) => {
        try {
            const id =
                String(
                    req.params.id || ""
                ).trim();


            let product =
                null;


            /*
             * 1. MongoDB _id
             */
            if (
                /^[0-9a-fA-F]{24}$/.test(id) &&
                mongoose.Types.ObjectId.isValid(
                    id
                )
            ) {
                product =
                    await Product
                        .findById(id)
                        .lean();
            }


            /*
             * 2. productId
             *
             * productId is now STRING.
             */
            if (!product) {
                product =
                    await Product
                        .findOne({
                            productId:
                                id
                        })
                        .lean();
            }


            /*
             * 3. SKU
             */
            if (!product) {
                product =
                    await Product
                        .findOne({
                            sku:
                                id
                        })
                        .lean();
            }


            if (!product) {
                return res.status(404).json(
                    {
                        success: false,

                        message:
                            "Product not found"
                    }
                );
            }


            return res.json(
                {
                    success: true,

                    product:
                        normalizeProduct(
                            product
                        )
                }
            );

        } catch (error) {
            console.error(
                "GET PRODUCT ERROR:",
                error
            );


            return res.status(500).json(
                {
                    success: false,

                    message:
                        "Failed to fetch product",

                    error:
                        error.message
                }
            );
        }
    };


/*
 * ---------------------------------------------------------
 * CREATE PRODUCT
 * ---------------------------------------------------------
 */
exports.createProduct =
    async (
        req,
        res
    ) => {
        try {
            const data = {
                ...req.body
            };


            /*
             * Do not allow the frontend to create
             * a conflicting MongoDB _id.
             */
            delete data._id;


            const product =
                await Product.create(
                    data
                );


            return res.status(201).json(
                {
                    success: true,

                    message:
                        "Product created successfully",

                    product:
                        normalizeProduct(
                            product.toObject()
                        )
                }
            );

        } catch (error) {
            console.error(
                "CREATE PRODUCT ERROR:",
                error
            );

            const statusCode = (error.name === "ValidationError" || error.name === "CastError")
                ? 400
                : (error.code === 11000 ? 409 : 500);

            return res.status(statusCode).json(
                {
                    success: false,

                    message:
                        error.message ||
                        "Failed to create product",

                    error:
                        error.message
                }
            );
        }
    };


/*
 * ---------------------------------------------------------
 * UPDATE PRODUCT
 * ---------------------------------------------------------
 *
 * THIS IS THE IMPORTANT FIX.
 *
 * Existing MongoDB product:
 *
 * _id:
 * 6ac091f1a9717686670e13cb
 *
 * productId:
 * "6ac091f1a9717686670e13cb"
 *
 * We locate the document using _id.
 *
 * We NEVER update:
 *
 * _id
 * id
 * productId
 * createdAt
 * updatedAt
 *
 * This prevents the productId Number casting error.
 * ---------------------------------------------------------
 */
exports.updateProduct =
    async (
        req,
        res
    ) => {
        try {
            const id =
                String(
                    req.params.id || ""
                ).trim();

            console.log("================================");
            console.log("SHOPKART UPDATE PRODUCT");
            console.log("Product Identifier:", id);
            console.log("================================");

            let existing = null;
            if (/^[0-9a-fA-F]{24}$/.test(id) && mongoose.Types.ObjectId.isValid(id)) {
                existing = await Product.findById(id);
            }
            if (!existing) {
                existing = await Product.findOne({ productId: id });
            }
            if (!existing) {
                existing = await Product.findOne({ sku: id });
            }

            if (!existing) {
                return res.status(404).json({
                    success: false,
                    message: "Product not found"
                });
            }

            const updateData = {
                ...req.body
            };

            delete updateData._id;
            delete updateData.id;
            delete updateData.productId;
            delete updateData.createdAt;
            delete updateData.updatedAt;

            // 1. Variant-level stock update
            if (updateData.variantId && updateData.variantStock !== undefined) {
                const targetVarId = String(updateData.variantId).trim();
                const newVarStock = Math.max(0, Math.floor(Number(updateData.variantStock) || 0));

                let currentVariants = Array.isArray(existing.variants) && existing.variants.length > 0
                    ? existing.variants
                    : buildVariantsForProduct(existing.toObject ? existing.toObject() : existing);

                let matched = false;
                currentVariants = currentVariants.map((v) => {
                    if (String(v.variantId || v.sku) === targetVarId) {
                        matched = true;
                        return {
                            ...v,
                            stock: newVarStock,
                            inStock: newVarStock > 0
                        };
                    }
                    return v;
                });

                if (matched) {
                    updateData.variants = currentVariants;
                    updateData.stock = currentVariants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
                    updateData.inStock = updateData.stock > 0;
                }
                delete updateData.variantId;
                delete updateData.variantStock;
            }
            // 2. Full variants array update
            else if (Array.isArray(updateData.variants) && updateData.variants.length > 0) {
                updateData.variants = updateData.variants.map((v) => {
                    const st = Math.max(0, Math.floor(Number(v.stock) || 0));
                    return {
                        ...v,
                        stock: st,
                        inStock: st > 0
                    };
                });
                if (updateData.stock === undefined) {
                    updateData.stock = updateData.variants.reduce((sum, v) => sum + (Number(v.stock) || 0), 0);
                }
            }

            // 3. Product-level stock update
            if (updateData.stock !== undefined) {
                const nextStock = Math.max(0, Math.floor(Number(updateData.stock) || 0));
                updateData.stock = nextStock;
                updateData.inStock = nextStock > 0;

                // If product already has variants, sync variant stocks so they remain accurate
                if (Array.isArray(existing.variants) && existing.variants.length > 0 && !updateData.variants) {
                    const currentVarTotal = existing.variants.reduce((s, v) => s + (Number(v.stock) || 0), 0);
                    if (currentVarTotal === 0 && nextStock > 0) {
                        // Distribute stock across variants
                        const perVar = Math.max(1, Math.floor(nextStock / existing.variants.length));
                        updateData.variants = existing.variants.map((v) => ({
                            ...(typeof v.toObject === "function" ? v.toObject() : v),
                            stock: perVar,
                            inStock: true
                        }));
                    } else if (nextStock === 0) {
                        // All variants become 0
                        updateData.variants = existing.variants.map((v) => ({
                            ...(typeof v.toObject === "function" ? v.toObject() : v),
                            stock: 0,
                            inStock: false
                        }));
                    }
                }
            }

            const product =
                await Product
                    .findOneAndUpdate(
                        {
                            _id: existing._id
                        },
                        {
                            $set:
                                updateData
                        },
                        {
                            returnDocument:
                                "after",
                            runValidators:
                                true,
                            _skipProductNotificationHook:
                                true
                        }
                    )
                    .lean();

            if (!product) {
                return res.status(404).json(
                    {
                        success: false,
                        message: "Product not found"
                    }
                );
            }


            console.log(
                "================================"
            );

            console.log(
                "SHOPKART PRODUCT UPDATED"
            );

            console.log(
                "MongoDB ID:",
                product._id
            );

            console.log(
                "Product:",
                product.productName ||
                product.name ||
                product.title
            );

            console.log(
                "Price:",
                product.discountPrice ??
                product.price
            );

            console.log(
                "Stock:",
                product.stock
            );

            console.log(
                "================================"
            );

            // Generate notifications for customers who wishlisted this product upon price/stock changes
            try {
                const { notifyWishlistCustomersOnProductUpdate } = require("../services/productNotificationService");
                await notifyWishlistCustomersOnProductUpdate({
                    previousProduct: existing,
                    updatedProduct: product,
                });
            } catch (notifErr) {
                console.error("Notice: Failed to process wishlist notifications on product update:", notifErr.message);
            }

            return res.json(
                {
                    success: true,

                    message:
                        "Product updated successfully",

                    product:
                        normalizeProduct(
                            product
                        )
                }
            );

        } catch (error) {
            console.error(
                "================================"
            );

            console.error(
                "SHOPKART UPDATE PRODUCT ERROR"
            );

            console.error(
                "Message:",
                error.message
            );

            console.error(
                "Name:",
                error.name
            );

            console.error(
                "Code:",
                error.code
            );

            console.error(
                "================================"
            );


            const statusCode = (error.name === "ValidationError" || error.name === "CastError")
                ? 400
                : (error.code === 11000 ? 409 : 500);

            return res.status(statusCode).json(
                {
                    success: false,

                    message:
                        error.message ||
                        "Failed to update product",

                    error:
                        error.message
                }
            );
        }
    };


/*
 * ---------------------------------------------------------
 * DELETE PRODUCT
 * ---------------------------------------------------------
 */
exports.deleteProduct =
    async (
        req,
        res
    ) => {
        try {
            const id =
                String(
                    req.params.id || ""
                ).trim();


            let result =
                null;


            /*
             * MongoDB _id
             */
            if (
                /^[0-9a-fA-F]{24}$/.test(id) &&
                mongoose.Types.ObjectId.isValid(
                    id
                )
            ) {
                result =
                    await Product.deleteOne(
                        {
                            _id:
                                id
                        }
                    );
            }


            /*
             * productId
             */
            if (
                !result ||
                result.deletedCount === 0
            ) {
                result =
                    await Product.deleteOne(
                        {
                            productId:
                                id
                        }
                    );
            }


            /*
             * SKU
             */
            if (
                !result ||
                result.deletedCount === 0
            ) {
                result =
                    await Product.deleteOne(
                        {
                            sku:
                                id
                        }
                    );
            }


            if (
                !result ||
                result.deletedCount === 0
            ) {
                return res.status(404).json(
                    {
                        success: false,

                        message:
                            "Product not found"
                    }
                );
            }


            return res.json(
                {
                    success: true,

                    message:
                        "Product deleted successfully"
                }
            );

        } catch (error) {
            console.error(
                "DELETE PRODUCT ERROR:",
                error
            );


            return res.status(500).json(
                {
                    success: false,

                    message:
                        "Failed to delete product",

                    error:
                        error.message
                }
            );
        }
    };