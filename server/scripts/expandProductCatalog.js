const mongoose = require("mongoose");
const dotenv = require("dotenv");
const Product = require("../models/Product");

dotenv.config();

const catalog = [
    {
        category: "Smartphones",
        code: "SM",
        brands: ["Samsung", "Oppo", "Vivo", "Motorola", "Poco", "Xiaomi", "OnePlus", "Realme", "iQOO", "Nothing"],
        prefixes: ["Galaxy", "Reno", "V Series", "Moto G", "M Series", "Redmi Note", "Nord", "Narzo", "Z Series", "Phone"] ,
        minPrice: 12999,
        maxPrice: 89999
    },
    {
        category: "Speakers",
        code: "SP",
        brands: ["Sony", "Philips", "Ubon", "JBL", "Boat", "Zebronics", "Portronics", "Marshall", "Anker", "Bose"],
        prefixes: ["SRS", "Audio", "Bass", "Xtreme", "Stone", "Sound", "Soundbar", "Acton", "Soundcore", "Home Speaker"],
        minPrice: 999,
        maxPrice: 39999
    },
    {
        category: "Laptops",
        code: "LP",
        brands: ["HP", "Dell", "Lenovo", "Asus", "Acer", "Apple", "MSI", "Samsung", "LG", "Microsoft"],
        prefixes: ["Pavilion", "Inspiron", "IdeaPad", "VivoBook", "Aspire", "MacBook", "Modern", "Galaxy Book", "Gram", "Surface"],
        minPrice: 29999,
        maxPrice: 199999
    },
    {
        category: "Televisions",
        code: "TV",
        brands: ["Samsung", "LG", "Sony", "TCL", "OnePlus", "Xiaomi", "Vu", "Hisense", "Toshiba", "Acer"],
        prefixes: ["Crystal", "UR", "Bravia", "QLED", "Y Series", "X Pro", "Master", "U Series", "C Series", "Advanced"],
        minPrice: 14999,
        maxPrice: 149999
    },
    {
        category: "Headphones",
        code: "HP",
        brands: ["Sony", "JBL", "Boat", "Noise", "Boult", "Sennheiser", "Bose", "Anker", "Realme", "OnePlus"],
        prefixes: ["WH", "Tune", "Rockerz", "Airwave", "Z20", "Momentum", "QuietComfort", "Soundcore", "Buds", "Nord Buds"],
        minPrice: 799,
        maxPrice: 49999
    },
    {
        category: "Smart Watches",
        code: "SW",
        brands: ["Apple", "Samsung", "Noise", "Boat", "Fire-Boltt", "Fastrack", "Amazfit", "Garmin", "OnePlus", "Realme"],
        prefixes: ["Watch", "Galaxy Watch", "ColorFit", "Lunar", "Phoenix", "Reflex", "GTS", "Forerunner", "Watch Nord", "Watch S"],
        minPrice: 1499,
        maxPrice: 59999
    },
    {
        category: "Cameras",
        code: "CA",
        brands: ["Canon", "Nikon", "Sony", "Fujifilm", "Panasonic", "GoPro", "DJI", "Insta360", "Kodak", "Olympus"],
        prefixes: ["EOS", "Z Series", "Alpha", "X Series", "Lumix", "HERO", "Osmo", "X Series", "PixPro", "OM-D"],
        minPrice: 24999,
        maxPrice: 249999
    },
    {
        category: "Home Appliances",
        code: "HA",
        brands: ["LG", "Samsung", "Whirlpool", "IFB", "Bosch", "Godrej", "Voltas", "Haier", "Panasonic", "Philips"],
        prefixes: ["Smart", "Digital", "Pro", "Elite", "Series 5", "Eon", "Beko", "Inverter", "Prime", "Easy"],
        minPrice: 1999,
        maxPrice: 89999
    },
    {
        category: "Fashion",
        code: "FA",
        brands: ["Levis", "Puma", "Adidas", "Nike", "Allen Solly", "Peter England", "Van Heusen", "U.S. Polo Assn.", "Roadster", "HRX"],
        prefixes: ["Classic", "Essential", "Urban", "Sport", "Premium", "Slim", "Comfort", "Casual", "Active", "Daily"],
        minPrice: 499,
        maxPrice: 9999
    },
    {
        category: "Shoes",
        code: "SH",
        brands: ["Nike", "Adidas", "Puma", "Skechers", "Reebok", "Woodland", "Campus", "Bata", "Sparx", "Red Tape"],
        prefixes: ["Runner", "Street", "Flex", "Walk", "Sport", "Trail", "Comfort", "Classic", "Active", "Urban"],
        minPrice: 799,
        maxPrice: 14999
    }
];

function priceFor(itemIndex, min, max) {
    const fraction = itemIndex / 49;
    const raw = min + (max - min) * fraction;
    return Math.round(raw / 100) * 100;
}

function optionsFor(category, index) {
    if (category === "Smartphones") {
        return {
            Color: ["Black", "Blue", "Silver", "Green"],
            Storage: ["128 GB", "256 GB", "512 GB"],
            RAM: ["6 GB", "8 GB", "12 GB"]
        };
    }

    if (category === "Speakers") {
        return {
            Color: ["Black", "Blue", "Grey", "Red"],
            Connectivity: ["Bluetooth", "Bluetooth + AUX", "Bluetooth + USB"]
        };
    }

    if (category === "Laptops") {
        return {
            RAM: ["8 GB", "16 GB", "32 GB"],
            Storage: ["512 GB SSD", "1 TB SSD", "2 TB SSD"],
            Color: ["Silver", "Black", "Grey"]
        };
    }

    if (category === "Televisions") {
        return {
            ScreenSize: ["43 inch", "50 inch", "55 inch", "65 inch", "75 inch"],
            Resolution: ["4K UHD", "QLED", "OLED"]
        };
    }

    if (category === "Headphones") {
        return {
            Color: ["Black", "White", "Blue"],
            Type: ["Over Ear", "On Ear", "True Wireless"]
        };
    }

    if (category === "Smart Watches") {
        return {
            Color: ["Black", "Silver", "Blue", "Rose Gold"],
            Strap: ["Silicone", "Metal", "Leather"]
        };
    }

    if (category === "Cameras") {
        return {
            Type: ["Mirrorless", "DSLR", "Action", "Compact"],
            Color: ["Black", "Silver"]
        };
    }

    if (category === "Home Appliances") {
        return {
            Color: ["White", "Silver", "Black"],
            Warranty: ["1 Year", "2 Years", "3 Years"]
        };
    }

    if (category === "Fashion") {
        return {
            Size: ["S", "M", "L", "XL", "XXL"],
            Color: ["Black", "White", "Blue", "Grey"]
        };
    }

    return {
        Size: ["6", "7", "8", "9", "10", "11"],
        Color: ["Black", "White", "Blue", "Brown"]
    };
}

function buildProducts() {
    const products = [];

    for (const group of catalog) {
        for (let index = 0; index < 50; index += 1) {
            const brand = group.brands[index % group.brands.length];
            const prefix = group.prefixes[index % group.prefixes.length];
            const modelNumber = 100 + index + 1;
            const productNumber = index + 1;
            const price = priceFor(index, group.minPrice, group.maxPrice);
            const oldPrice = Math.round((price * 1.12) / 100) * 100;
            const discountPrice = price;

            const name = `${brand} ${prefix} ${modelNumber}`;
            const productId = `EXP-${group.code}-${String(productNumber).padStart(3, "0")}`;
            const sku = `SHOPKART-${group.code}-${String(productNumber).padStart(3, "0")}`;

            products.push({
                productId,
                name,
                title: name,
                description: `${name} from ${brand}. Designed for everyday use with reliable performance, modern features and official brand support.`,
                category: group.category,
                brand,
                sku,
                price,
                oldPrice,
                discountPrice,
                rating: Number((4.1 + ((index * 7) % 9) / 10).toFixed(1)),
                reviews: 10 + index * 7,
                stock: 10 + (index % 41),
                image: "",
                images: [],
                options: optionsFor(group.category, index)
            });
        }
    }

    return products;
}

async function run() {
    await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/shopkart");

    const products = buildProducts();
    const skus = products.map((product) => product.sku);
    const existing = await Product.find({ sku: { $in: skus } }).select("sku").lean();
    const existingSkus = new Set(existing.map((product) => product.sku));
    const newProducts = products.filter((product) => !existingSkus.has(product.sku));

    if (newProducts.length > 0) {
        await Product.insertMany(newProducts, { ordered: false });
    }

    console.log("========================================");
    console.log("SHOPKART PRODUCT CATALOG EXPANSION");
    console.log("========================================");
    console.log(`Generated: ${products.length}`);
    console.log(`Already present: ${products.length - newProducts.length}`);
    console.log(`Added: ${newProducts.length}`);
    console.log("Existing products were preserved.");
    console.log("========================================");

    await mongoose.disconnect();
}

run().catch(async (error) => {
    console.error("Catalog expansion failed:", error);
    await mongoose.disconnect();
    process.exit(1);
});
