const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config();

const MONGO_URI =
    process.env.MONGO_URI ||
    "mongodb://localhost:27017/shopkart";

const PRODUCT_COUNT_PER_CATEGORY = 50;

const catalog = [
    {
        category: "Smartphones",
        code: "SM",
        brands: ["Samsung", "Oppo", "Vivo", "Motorola", "Poco", "Xiaomi", "OnePlus", "Realme", "iQOO", "Nothing"],
        prefixes: ["Galaxy", "Reno", "V Series", "Moto G", "M Series", "Redmi Note", "Nord", "Narzo", "Z Series", "Phone"],
        minPrice: 12999,
        maxPrice: 89999,
        image: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80"
    },
    {
        category: "Speakers",
        code: "SP",
        brands: ["Sony", "Philips", "Ubon", "JBL", "Boat", "Zebronics", "Portronics", "Marshall", "Anker", "Bose"],
        prefixes: ["SRS", "Audio", "Bass", "Xtreme", "Stone", "Sound", "Soundbar", "Acton", "Soundcore", "Home Speaker"],
        minPrice: 999,
        maxPrice: 39999,
        image: "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=80"
    },
    {
        category: "Laptops",
        code: "LP",
        brands: ["HP", "Dell", "Lenovo", "Asus", "Acer", "Apple", "MSI", "Samsung", "LG", "Microsoft"],
        prefixes: ["Pavilion", "Inspiron", "IdeaPad", "VivoBook", "Aspire", "MacBook", "Modern", "Galaxy Book", "Gram", "Surface"],
        minPrice: 29999,
        maxPrice: 199999,
        image: "https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=900&q=80"
    },
    {
        category: "Televisions",
        code: "TV",
        brands: ["Samsung", "LG", "Sony", "TCL", "OnePlus", "Xiaomi", "Vu", "Hisense", "Toshiba", "Acer"],
        prefixes: ["Crystal", "UR", "Bravia", "QLED", "Y Series", "X Pro", "Master", "U Series", "C Series", "Advanced"],
        minPrice: 14999,
        maxPrice: 149999,
        image: "https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?auto=format&fit=crop&w=900&q=80"
    },
    {
        category: "Headphones",
        code: "HP",
        brands: ["Sony", "JBL", "Boat", "Noise", "Boult", "Sennheiser", "Bose", "Anker", "Realme", "OnePlus"],
        prefixes: ["WH", "Tune", "Rockerz", "Airwave", "Z20", "Momentum", "QuietComfort", "Soundcore", "Buds", "Nord Buds"],
        minPrice: 799,
        maxPrice: 49999,
        image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80"
    },
    {
        category: "Smart Watches",
        code: "SW",
        brands: ["Apple", "Samsung", "Noise", "Boat", "Fire-Boltt", "Fastrack", "Amazfit", "Garmin", "OnePlus", "Realme"],
        prefixes: ["Watch", "Galaxy Watch", "ColorFit", "Lunar", "Phoenix", "Reflex", "GTS", "Forerunner", "Watch Nord", "Watch S"],
        minPrice: 1499,
        maxPrice: 59999,
        image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80"
    },
    {
        category: "Cameras",
        code: "CA",
        brands: ["Canon", "Nikon", "Sony", "Fujifilm", "Panasonic", "GoPro", "DJI", "Insta360", "Kodak", "Olympus"],
        prefixes: ["EOS", "Z Series", "Alpha", "X Series", "Lumix", "HERO", "Osmo", "X Series", "PixPro", "OM-D"],
        minPrice: 24999,
        maxPrice: 249999,
        image: "https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80"
    },
    {
        category: "Home Appliances",
        code: "HA",
        brands: ["LG", "Samsung", "Whirlpool", "IFB", "Bosch", "Godrej", "Voltas", "Haier", "Panasonic", "Philips"],
        prefixes: ["Smart", "Digital", "Pro", "Elite", "Series 5", "Eon", "Beko", "Inverter", "Prime", "Easy"],
        minPrice: 1999,
        maxPrice: 89999,
        image: "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?auto=format&fit=crop&w=900&q=80"
    },
    {
        category: "Fashion",
        code: "FA",
        brands: ["Levis", "Puma", "Adidas", "Nike", "Allen Solly", "Peter England", "Van Heusen", "U.S. Polo Assn.", "Roadster", "HRX"],
        prefixes: ["Classic", "Essential", "Urban", "Sport", "Premium", "Slim", "Comfort", "Casual", "Active", "Daily"],
        minPrice: 499,
        maxPrice: 9999,
        image: "https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&w=900&q=80"
    },
    {
        category: "Shoes",
        code: "SH",
        brands: ["Nike", "Adidas", "Puma", "Skechers", "Reebok", "New Balance", "Asics", "Bata", "Campus", "Woodland"],
        prefixes: ["Running", "Sport", "Air", "Flex", "Street", "Comfort", "Trainer", "Classic", "Active", "Trail"],
        minPrice: 799,
        maxPrice: 14999,
        image: "https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=900&q=80"
    }
];

function priceFor(index, min, max) {
    const step = (max - min) / (PRODUCT_COUNT_PER_CATEGORY - 1);
    return Math.round((min + step * index) / 100) * 100;
}

function getStock(index) {
    return {
        quantity: 10 + (index % 41),
        status: "In Stock"
    };
}

function buildProduct(group, index) {
    const brand = group.brands[index % group.brands.length];
    const prefix = group.prefixes[index % group.prefixes.length];
    const modelNumber = 100 + index + 1;
    const number = index + 1;
    const price = priceFor(index, group.minPrice, group.maxPrice);
    const originalPrice = Math.round((price * 1.12) / 100) * 100;
    const discountPercentage = Math.max(
        5,
        Math.round(((originalPrice - price) / originalPrice) * 100)
    );
    const productName = `${brand} ${prefix} ${modelNumber}`;
    const sku = `SHOPKART-${group.code}-${String(number).padStart(3, "0")}`;
    const stock = getStock(index);

    return {
        sku,
        productName,
        brand,
        category: group.category,
        description:
            `${productName} by ${brand}. Designed for everyday use with reliable performance, modern features and a premium ShopKart shopping experience.`,
        specifications: {
            Brand: brand,
            Category: group.category,
            Model: String(modelNumber),
            Warranty: "1 Year",
            Availability: "In Stock"
        },
        price,
        currency: "INR",
        originalPrice,
        discountPercentage,
        rating: Number((4.1 + ((index * 7) % 9) / 10).toFixed(1)),
        ratingCount: 10 + index * 3,
        reviewCount: 10 + index * 7,
        purchaseCount: 20 + index * 5,
        stock,
        deliveryDays: 2 + (index % 5),
        offerTags: ["New Arrival", "Best Seller"],
        imageUrls: [
            group.image,
            group.image
        ],
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date()
    };
}

async function main() {
    console.log("========================================");
    console.log(" SHOPKART LEGACY CATALOG EXPANSION");
    console.log("========================================");

    await mongoose.connect(MONGO_URI);

    const db = mongoose.connection.db;
    const productsCollection = db.collection("products");

    const groups = catalog;
    const generatedProducts = [];

    for (const group of groups) {
        for (let index = 0; index < PRODUCT_COUNT_PER_CATEGORY; index += 1) {
            generatedProducts.push(buildProduct(group, index));
        }
    }

    const skus = generatedProducts.map((product) => product.sku);

    const existingSkuDocs = await productsCollection
        .find({ sku: { $in: skus } }, { projection: { sku: 1 } })
        .toArray();

    const existingSkus = new Set(
        existingSkuDocs
            .map((item) => item.sku)
            .filter(Boolean)
    );

    const newProducts = generatedProducts.filter(
        (product) => !existingSkus.has(product.sku)
    );

    console.log(`Existing products before: ${await productsCollection.countDocuments()}`);
    console.log(`Generated: ${generatedProducts.length}`);
    console.log(`Already present from expansion: ${generatedProducts.length - newProducts.length}`);
    console.log(`To insert: ${newProducts.length}`);

    if (newProducts.length > 0) {
        await productsCollection.insertMany(newProducts, { ordered: false });
    }

    const finalCount = await productsCollection.countDocuments();

    console.log("----------------------------------------");
    console.log(`Products after: ${finalCount}`);
    console.log("Existing products were preserved.");
    console.log("No products were deleted.");
    console.log("========================================");

    await mongoose.disconnect();
}

main().catch(async (error) => {
    console.error("CATALOG EXPANSION FAILED");
    console.error(error);

    try {
        await mongoose.disconnect();
    } catch (_) {
        // Ignore disconnect errors.
    }

    process.exit(1);
});
