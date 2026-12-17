const Product = require("../models/Product");
const seedProducts = require("../data/seedProducts");

async function seedProductsIfEmpty() {
    const count = await Product.countDocuments();
    if (count > 0) return { seeded: false, count };

    const documents = seedProducts.map((product) => ({
        productId: Number(product.id),
        name: product.name,
        title: product.name,
        description: product.description || "",
        category: product.category || "",
        brand: product.brand || "",
        sku: product.sku || `SKU-${product.id}`,
        price: Number(product.price || 0),
        oldPrice: Number(product.oldPrice ?? product.price ?? 0),
        discountPrice: Number(product.price || 0),
        rating: Number(product.rating || 0),
        reviews: Number(product.reviews || 0),
        stock: Number(product.stock || 0),
        image: product.image || "",
        images: Array.isArray(product.images) && product.images.length ? product.images : [product.image].filter(Boolean),
        options: product.options || {},
    }));

    await Product.insertMany(documents, { ordered: true });
    return { seeded: true, count: documents.length };
}

module.exports = seedProductsIfEmpty;
