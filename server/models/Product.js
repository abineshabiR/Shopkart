const mongoose = require("mongoose");


const productSchema = new mongoose.Schema(
    {
        /*
         * IMPORTANT:
         *
         * ShopKart products already stored in MongoDB use
         * MongoDB-style string IDs in productId.
         *
         * Therefore productId MUST be String, not Number.
         */
        productId: {
            type: String,
            required: false,
            unique: true,
            sparse: true,
            trim: true
        },

        productName: {
            type: String,
            trim: true,
            default: ""
        },

        name: {
            type: String,
            trim: true,
            default: ""
        },

        title: {
            type: String,
            trim: true,
            default: ""
        },

        description: {
            type: String,
            default: ""
        },

        category: {
            type: String,
            default: ""
        },

        brand: {
            type: String,
            default: ""
        },

        sku: {
            type: String,
            default: ""
        },

        price: {
            type: Number,
            default: 0
        },

        originalPrice: {
            type: Number,
            default: 0
        },

        oldPrice: {
            type: Number,
            default: 0
        },

        discountPrice: {
            type: Number,
            default: 0
        },

        discountPercentage: {
            type: Number,
            default: 0
        },

        currency: {
            type: String,
            default: "INR"
        },

        rating: {
            type: Number,
            default: 0
        },

        ratingCount: {
            type: Number,
            default: 0
        },

        reviewCount: {
            type: Number,
            default: 0
        },

        reviews: {
            type: Number,
            default: 0
        },

        purchaseCount: {
            type: Number,
            default: 0
        },

        /*
         * Stock can come from the old catalog in different
         * formats, so keep it flexible.
         */
        stock: {
            type: mongoose.Schema.Types.Mixed,
            default: 0
        },

        isVerified: {
            type: Boolean,
            default: true
        },

        inStock: {
            type: Boolean,
            default: true
        },

        variants: [
            {
                variantId: { type: String, trim: true },
                sku: { type: String, trim: true },
                color: { type: String, trim: true, default: "" },
                storage: { type: String, trim: true, default: "" },
                price: { type: Number, default: 0 },
                oldPrice: { type: Number, default: 0 },
                stock: { type: Number, default: 0 },
                inStock: { type: Boolean, default: true },
                image: { type: String, default: "" },
                isVerified: { type: Boolean, default: true }
            }
        ],

        colorImages: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        storagePrices: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        warranty: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        manufacturer: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        exchangePolicy: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        protectionPlans: [
            {
                type: mongoose.Schema.Types.Mixed
            }
        ],

        highlights: {
            type: [String],
            default: []
        },

        deliveryDays: {
            type: Number,
            default: 0
        },

        offerTags: {
            type: [String],
            default: []
        },

        specifications: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        imageUrls: {
            type: [String],
            default: []
        },

        image: {
            type: String,
            default: ""
        },

        images: {
            type: [String],
            default: []
        },

        options: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true,

        /*
         * Keep compatibility with the existing ShopKart
         * MongoDB catalog.
         */
        strict: false
    }
);


/*
 * ---------------------------------------------------------
 * PRODUCT UPDATE NOTIFICATION HOOKS
 * ---------------------------------------------------------
 *
 * These hooks create backend notification events whenever:
 *
 * 1. Product price changes
 * 2. Product becomes out of stock
 * 3. Product comes back in stock
 *
 * Existing notification functionality is preserved.
 * ---------------------------------------------------------
 */


/*
 * Store the old product before an update.
 */
productSchema.pre(
    "findOneAndUpdate",
    async function () {
        try {
            if (this.getOptions()?._skipProductNotificationHook) {
                return;
            }
            this._shopkartPreviousProduct =
                await this.model
                    .findOne(this.getQuery())
                    .lean();
        } catch (error) {
            console.error(
                "Product pre findOneAndUpdate hook error:",
                error
            );
        }
    }
);


/*
 * Create notification events after the product is updated.
 */
productSchema.post(
    "findOneAndUpdate",
    async function (updatedProduct) {
        try {
            if (!updatedProduct || this.getOptions()?._skipProductNotificationHook) {
                return;
            }

            const previousProduct =
                this._shopkartPreviousProduct;

            if (!previousProduct) {
                return;
            }

            const ProductNotification =
                require("./ProductNotification");


            const oldPrice = Number(
                previousProduct.discountPrice ??
                previousProduct.price ??
                previousProduct.originalPrice ??
                0
            );

            const newPrice = Number(
                updatedProduct.discountPrice ??
                updatedProduct.price ??
                updatedProduct.originalPrice ??
                0
            );


            const oldStock = Number(
                typeof previousProduct.stock === "object" && previousProduct.stock !== null
                    ? (previousProduct.stock.quantity ?? previousProduct.stock.count ?? 0)
                    : (previousProduct.stock ?? 0)
            );

            const newStock = Number(
                typeof updatedProduct.stock === "object" && updatedProduct.stock !== null
                    ? (updatedProduct.stock.quantity ?? updatedProduct.stock.count ?? 0)
                    : (updatedProduct.stock ?? 0)
            );


            const productId =
                String(
                    updatedProduct._id ||
                    updatedProduct.productId ||
                    updatedProduct.sku ||
                    ""
                );


            const productName =
                updatedProduct.productName ||
                updatedProduct.name ||
                updatedProduct.title ||
                "Product";


            const sku =
                updatedProduct.sku ||
                "";


            /*
             * PRICE CHANGE
             */
            if (
                Number.isFinite(oldPrice) &&
                Number.isFinite(newPrice) &&
                oldPrice !== newPrice
            ) {
                const isPriceDrop =
                    newPrice < oldPrice;


                const eventVersion =
                    Date.now();


                const eventKey =
                    `price-${productId}-${eventVersion}`;


                await ProductNotification.create(
                    {
                        type: "price",

                        title:
                            isPriceDrop
                                ? "Price Drop Alert"
                                : "Price Updated",

                        message:
                            isPriceDrop
                                ? `${productName} is now ₹${newPrice.toLocaleString("en-IN")}.`
                                : `${productName} price has been updated to ₹${newPrice.toLocaleString("en-IN")}.`,

                        productId:
                            productId,

                        productName:
                            productName,

                        sku:
                            sku,

                        oldPrice:
                            oldPrice,

                        newPrice:
                            newPrice,

                        oldStock:
                            oldStock,

                        newStock:
                            newStock,

                        eventKey:
                            eventKey,

                        eventVersion:
                            eventVersion
                    }
                );
            }


            /*
             * OUT OF STOCK
             */
            if (
                oldStock > 0 &&
                newStock <= 0
            ) {
                const eventVersion =
                    Date.now();


                const eventKey =
                    `stock-out-${productId}-${eventVersion}`;


                await ProductNotification.create(
                    {
                        type: "stock",

                        title:
                            "Out of Stock Alert",

                        message:
                            `${productName} is now out of stock.`,

                        productId:
                            productId,

                        productName:
                            productName,

                        sku:
                            sku,

                        oldPrice:
                            oldPrice,

                        newPrice:
                            newPrice,

                        oldStock:
                            oldStock,

                        newStock:
                            newStock,

                        eventKey:
                            eventKey,

                        eventVersion:
                            eventVersion
                    }
                );
            }


            /*
             * BACK IN STOCK
             */
            if (
                oldStock <= 0 &&
                newStock > 0
            ) {
                const eventVersion =
                    Date.now();


                const eventKey =
                    `stock-back-${productId}-${eventVersion}`;


                await ProductNotification.create(
                    {
                        type: "stock",

                        title:
                            "Back in Stock",

                        message:
                            `${productName} is back in stock.`,

                        productId:
                            productId,

                        productName:
                            productName,

                        sku:
                            sku,

                        oldPrice:
                            oldPrice,

                        newPrice:
                            newPrice,

                        oldStock:
                            oldStock,

                        newStock:
                            newStock,

                        eventKey:
                            eventKey,

                        eventVersion:
                            eventVersion
                    }
                );
            }

        } catch (error) {
            /*
             * Notification failure must NEVER prevent
             * the actual product update from succeeding.
             */
            console.error(
                "PRODUCT NOTIFICATION ERROR:",
                error
            );
        }
    }
);


module.exports =
    mongoose.model(
        "Product",
        productSchema
    );