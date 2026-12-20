const mongoose = require("mongoose");
const User = require("../models/User");
const Notification = require("../models/Notification");
const ProductNotification = require("../models/ProductNotification");
const { dispatchWishlistWhatsAppAlert } = require("./whatsappService");
const { emitNotificationCreated } = require("./supportSocketService");

/**
 * Service to notify wishlisting customers when a product's price or stock availability changes.
 * Generates in-app notifications and dispatches corresponding WhatsApp messages via the existing WhatsApp service.
 * Uses the canonical Notification and WhatsAppDelivery models with deterministic deduplication.
 *
 * @param {Object} params
 * @param {Object} params.previousProduct - Product state before update
 * @param {Object} params.updatedProduct - Product state after update
 */
async function notifyWishlistCustomersOnProductUpdate({ previousProduct, updatedProduct }) {
    if (!previousProduct || !updatedProduct) {
        return [];
    }

    try {
        // 1. Price comparison (evaluating active customer selling price: discountPrice ?? price)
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

        const priceChanged =
            Number.isFinite(oldPrice) &&
            Number.isFinite(newPrice) &&
            oldPrice > 0 &&
            newPrice > 0 &&
            oldPrice !== newPrice;

        const isPriceDrop = priceChanged && newPrice < oldPrice;
        const isPriceIncrease = priceChanged && newPrice > oldPrice;

        // 2. Stock availability comparison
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

        const becameOutOfStock = oldStock > 0 && newStock <= 0;
        const becameBackInStock = oldStock <= 0 && newStock > 0;

        // If no price change and no availability transition, exit early
        if (!priceChanged && !becameOutOfStock && !becameBackInStock) {
            return [];
        }

        // 3. Resolve the product's canonical MongoDB ObjectId
        // User.wishlist stores strictly MongoDB ObjectIds referencing Product._id.
        // Raw SKU strings, product ID strings, or variant strings must never be passed to User.wishlist query.
        const Product = require("../models/Product");
        const validObjectIds = [];
        const rawCandidate = updatedProduct?._id || previousProduct?._id;

        if (rawCandidate) {
            if (rawCandidate instanceof mongoose.Types.ObjectId) {
                validObjectIds.push(rawCandidate);
            } else if (typeof rawCandidate === "string" && mongoose.Types.ObjectId.isValid(rawCandidate) && /^[0-9a-fA-F]{24}$/.test(rawCandidate)) {
                validObjectIds.push(new mongoose.Types.ObjectId(rawCandidate));
            }
        }

        // If no valid ObjectId on the input objects, resolve via Product collection using candidate identifiers (sku, productId, variants)
        if (validObjectIds.length === 0) {
            const rawIdentifiers = [
                rawCandidate,
                updatedProduct?.productId,
                previousProduct?.productId,
                updatedProduct?.sku,
                previousProduct?.sku,
                ...(Array.isArray(updatedProduct?.variants) ? updatedProduct.variants.map((v) => String(v.sku || v.variantId)).filter(Boolean) : []),
                ...(Array.isArray(previousProduct?.variants) ? previousProduct.variants.map((v) => String(v.sku || v.variantId)).filter(Boolean) : []),
            ].filter(Boolean).map(String);

            if (rawIdentifiers.length > 0) {
                const matchedProduct = await Product.findOne({
                    $or: [
                        { sku: { $in: rawIdentifiers } },
                        { productId: { $in: rawIdentifiers } },
                        { "variants.sku": { $in: rawIdentifiers } },
                        { "variants.variantId": { $in: rawIdentifiers } },
                    ]
                }).select("_id");

                if (matchedProduct?._id) {
                    validObjectIds.push(new mongoose.Types.ObjectId(matchedProduct._id));
                }
            }
        }

        if (validObjectIds.length === 0) {
            // Cannot resolve a valid Product ObjectId to query customer wishlists
            return [];
        }

        const prodId = validObjectIds[0].toString();

        const users = await User.find({
            wishlist: { $in: validObjectIds },
        }).select("_id name fullName email phone mobileNumber");

        const productName =
            updatedProduct.productName ||
            updatedProduct.name ||
            updatedProduct.title ||
            previousProduct.productName ||
            previousProduct.name ||
            previousProduct.title ||
            "Product";

        const productImage =
            updatedProduct.image ||
            (Array.isArray(updatedProduct.images) ? updatedProduct.images[0] : "") ||
            previousProduct.image ||
            (Array.isArray(previousProduct.images) ? previousProduct.images[0] : "");

        const formattedNewPrice = newPrice.toLocaleString("en-IN");
        const formattedOldPrice = oldPrice.toLocaleString("en-IN");

        const createdNotifications = [];

        // 4. Create customer in-app notifications and WhatsApp alerts for Price Changes
        if (priceChanged && users.length > 0) {
            const title = isPriceDrop ? "Price Drop Alert" : "Price Update";
            const message = isPriceDrop
                ? `Price Drop Alert! ${productName} is now ₹${formattedNewPrice}, down from ₹${formattedOldPrice}. Visit ShopKart to check it out.`
                : `Price Update: The price of ${productName} has changed from ₹${formattedOldPrice} to ₹${formattedNewPrice}. Visit ShopKart for details.`;

            const waPriceMessage = isPriceDrop
                ? `Price Drop Alert! ${productName} is now ₹${formattedNewPrice}, down from ₹${formattedOldPrice}. Visit ShopKart to check it out.`
                : `Price Update: The price of ${productName} has changed from ₹${formattedOldPrice} to ₹${formattedNewPrice}. Visit ShopKart for details.`;

            for (const user of users) {
                const eventKey = `${user._id}_price_${prodId}_${oldPrice}_${newPrice}`;
                try {
                    const existing = await Notification.findOne({ eventKey });
                    if (!existing) {
                        const notif = await Notification.create({
                            recipientId: user._id.toString(),
                            userId: user._id,
                            recipientRole: "user",
                            type: "price",
                            title,
                            message,
                            productId: String(prodId),
                            productName,
                            productImage,
                            oldPrice,
                            newPrice,
                            oldStock,
                            newStock,
                            eventKey,
                            read: false,
                            isRead: false,
                        });
                        createdNotifications.push(notif);
                        emitNotificationCreated(notif);
                    }
                } catch (err) {
                    if (err.code !== 11000) {
                        console.error("Failed to emit price notification for user:", user._id, err.message);
                    }
                }

                // WhatsApp dispatch (Safe & Non-blocking)
                const phone = user.phone || user.mobileNumber;
                if (phone) {
                    const waEventKey = `wa_${user._id}_price_${prodId}_${oldPrice}_${newPrice}`;
                    dispatchWishlistWhatsAppAlert({
                        eventKey: waEventKey,
                        type: "wishlist-price",
                        phone,
                        customerName: user.name || user.fullName || "Customer",
                        messageText: waPriceMessage,
                        productId: String(prodId),
                        metadata: { oldPrice, newPrice, isPriceDrop },
                    }).catch((waErr) => {
                        console.error(`[WhatsApp] Non-blocking price alert error for user ${user._id}:`, waErr.message);
                    });
                }
            }
        }

        // 5. Create customer in-app notifications and WhatsApp alerts for Stock Transitions
        if ((becameOutOfStock || becameBackInStock) && users.length > 0) {
            const title = becameOutOfStock ? "Out of Stock" : "Back in Stock";
            const message = becameOutOfStock
                ? `Out of Stock: ${productName} from your wishlist is currently unavailable.`
                : `Back in Stock: ${productName} from your wishlist is available again!`;

            const waStockMessage = becameOutOfStock
                ? `ShopKart Stock Alert: ${productName} from your wishlist is now out of stock.`
                : `ShopKart Back in Stock Alert: Good news! ${productName} from your wishlist is available again. Visit ShopKart to check it out.`;

            for (const user of users) {
                const eventKey = `${user._id}_stock_${becameOutOfStock ? "out" : "back"}_${prodId}_${newStock}`;
                try {
                    const existing = await Notification.findOne({ eventKey });
                    if (!existing) {
                        const notif = await Notification.create({
                            recipientId: user._id.toString(),
                            userId: user._id,
                            recipientRole: "user",
                            type: "stock",
                            title,
                            message,
                            productId: String(prodId),
                            productName,
                            productImage,
                            oldPrice,
                            newPrice,
                            oldStock,
                            newStock,
                            eventKey,
                            read: false,
                            isRead: false,
                        });
                        createdNotifications.push(notif);
                        emitNotificationCreated(notif);
                    }
                } catch (err) {
                    if (err.code !== 11000) {
                        console.error("Failed to emit stock notification for user:", user._id, err.message);
                    }
                }

                // WhatsApp dispatch (Safe & Non-blocking)
                const phone = user.phone || user.mobileNumber;
                if (phone) {
                    const waEventKey = `wa_${user._id}_stock_${becameOutOfStock ? "out" : "back"}_${prodId}_${newStock}`;
                    dispatchWishlistWhatsAppAlert({
                        eventKey: waEventKey,
                        type: "wishlist-stock",
                        phone,
                        customerName: user.name || user.fullName || "Customer",
                        messageText: waStockMessage,
                        productId: String(prodId),
                        metadata: { oldStock, newStock, becameOutOfStock, becameBackInStock },
                    }).catch((waErr) => {
                        console.error(`[WhatsApp] Non-blocking stock alert error for user ${user._id}:`, waErr.message);
                    });
                }
            }
        }

        // 6. Emit to ProductNotification stream for backward-compatibility
        try {
            if (priceChanged) {
                const eventVersion = Date.now();
                await ProductNotification.create({
                    type: "price",
                    title: isPriceDrop ? "Price Drop Alert" : "Price Update",
                    message: isPriceDrop
                        ? `${productName} is now ₹${formattedNewPrice}.`
                        : `${productName} price has been updated to ₹${formattedNewPrice}.`,
                    productId: String(prodId),
                    productName,
                    productImage,
                    oldPrice,
                    newPrice,
                    oldStock,
                    newStock,
                    eventKey: `price-${prodId}-${eventVersion}`,
                    eventVersion: String(eventVersion),
                });
            }

            if (becameOutOfStock) {
                const eventVersion = Date.now();
                await ProductNotification.create({
                    type: "stock",
                    title: "Out of Stock",
                    message: `${productName} is now out of stock.`,
                    productId: String(prodId),
                    productName,
                    productImage,
                    oldPrice,
                    newPrice,
                    oldStock,
                    newStock,
                    eventKey: `stock-out-${prodId}-${eventVersion}`,
                    eventVersion: String(eventVersion),
                });
            }

            if (becameBackInStock) {
                const eventVersion = Date.now();
                await ProductNotification.create({
                    type: "stock",
                    title: "Back in Stock",
                    message: `${productName} is back in stock.`,
                    productId: String(prodId),
                    productName,
                    productImage,
                    oldPrice,
                    newPrice,
                    oldStock,
                    newStock,
                    eventKey: `stock-back-${prodId}-${eventVersion}`,
                    eventVersion: String(eventVersion),
                });
            }
        } catch (pnErr) {
            if (pnErr.code !== 11000) {
                console.warn("ProductNotification stream notice:", pnErr.message);
            }
        }

        return createdNotifications;
    } catch (error) {
        console.error("notifyWishlistCustomersOnProductUpdate error:", error.message);
        return [];
    }
}

module.exports = {
    notifyWishlistCustomersOnProductUpdate,
};
