const mongoose = require("mongoose");
const dotenv = require("dotenv");

dotenv.config();

const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/shopkart";

const newProductsList = [
    // =========================================================================
    // 1. AIRPODS & WIRELESS EARBUDS (Searching: "airpods", "airpod", "earbuds", "apple")
    // =========================================================================
    {
        sku: "SHOPKART-AP-001",
        productName: "Apple AirPods Pro (2nd Gen) with MagSafe Case (USB-C)",
        name: "Apple AirPods Pro (2nd Gen) with MagSafe Case (USB-C)",
        title: "Apple AirPods Pro (2nd Gen) with MagSafe Case (USB-C)",
        brand: "Apple",
        category: "Headphones",
        description: "Apple AirPods Pro (2nd Generation) with MagSafe Case (USB-C) features up to 2x more Active Noise Cancellation, Adaptive Audio, Transparency mode, and Personalized Spatial Audio with dynamic head tracking. Dust, sweat, and water resistant with up to 30 hours of listening time with the case.",
        specifications: {
            Brand: "Apple",
            Model: "AirPods Pro (2nd Gen)",
            Category: "Headphones",
            Type: "True Wireless Earbuds",
            Connectivity: "Bluetooth 5.3",
            "Noise Cancellation": "Active Noise Cancellation (ANC)",
            "Battery Life": "Up to 6 hours (30 hours with case)",
            Charging: "USB-C & MagSafe Wireless Charging",
            "Water Resistance": "IP54 Dust, Sweat and Water Resistant",
            Warranty: "1 Year Official Apple Warranty"
        },
        price: 24900,
        originalPrice: 26900,
        oldPrice: 26900,
        discountPrice: 24900,
        discountPercentage: 7,
        currency: "INR",
        rating: 4.9,
        ratingCount: 524,
        reviewCount: 318,
        purchaseCount: 840,
        stock: { quantity: 45, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["AirPods", "Apple Original", "Active Noise Cancellation", "Best Seller"],
        imageUrls: [
            "https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=900&q=80",
            "https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=900&q=80",
            "https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["White"],
            Case: ["USB-C MagSafe Case"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-AP-002",
        productName: "Apple AirPods (3rd Generation) with Lightning Charging Case",
        name: "Apple AirPods (3rd Generation) with Lightning Charging Case",
        title: "Apple AirPods (3rd Generation) with Lightning Charging Case",
        brand: "Apple",
        category: "Headphones",
        description: "Apple AirPods 3rd Gen brings Personalized Spatial Audio with dynamic head tracking that places sound all around you. All-new contoured design with force sensor control. Sweat and water resistant for daily workout and music.",
        specifications: {
            Brand: "Apple",
            Model: "AirPods (3rd Gen)",
            Category: "Headphones",
            Type: "True Wireless Earbuds",
            Connectivity: "Bluetooth 5.0",
            "Spatial Audio": "Yes with Dynamic Head Tracking",
            "Battery Life": "Up to 6 hours (30 hours total)",
            Warranty: "1 Year Official Apple Warranty"
        },
        price: 18900,
        originalPrice: 20900,
        oldPrice: 20900,
        discountPrice: 18900,
        discountPercentage: 10,
        currency: "INR",
        rating: 4.8,
        ratingCount: 380,
        reviewCount: 210,
        purchaseCount: 650,
        stock: { quantity: 38, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["AirPods", "Spatial Audio", "Apple"],
        imageUrls: [
            "https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=900&q=80",
            "https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["White"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-AP-003",
        productName: "Apple AirPods Max Wireless Over-Ear Headphones (Space Grey)",
        name: "Apple AirPods Max Wireless Over-Ear Headphones (Space Grey)",
        title: "Apple AirPods Max Wireless Over-Ear Headphones (Space Grey)",
        brand: "Apple",
        category: "Headphones",
        description: "Apple AirPods Max reimagines over-ear headphones. An Apple-designed dynamic driver provides immersive high-fidelity audio. Active Noise Cancellation with Transparency mode and computational audio with Apple H1 headphone chips in each cup.",
        specifications: {
            Brand: "Apple",
            Model: "AirPods Max",
            Category: "Headphones",
            Type: "Over-Ear Wireless Headset",
            Connectivity: "Bluetooth 5.0",
            "Noise Cancellation": "Pro-level Active Noise Cancellation",
            "Battery Life": "Up to 20 hours with ANC enabled",
            Warranty: "1 Year Official Apple Warranty"
        },
        price: 59900,
        originalPrice: 64900,
        oldPrice: 64900,
        discountPrice: 59900,
        discountPercentage: 8,
        currency: "INR",
        rating: 4.9,
        ratingCount: 198,
        reviewCount: 112,
        purchaseCount: 260,
        stock: { quantity: 15, status: "In Stock" },
        deliveryDays: 3,
        offerTags: ["AirPods Max", "Hi-Fi Audio", "Apple Premium"],
        imageUrls: [
            "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=80",
            "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1546435770-a3e426bf472b?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Space Grey", "Silver", "Sky Blue", "Pink"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-AP-004",
        productName: "Apple AirPods (2nd Generation) with Standard Charging Case",
        name: "Apple AirPods (2nd Generation) with Standard Charging Case",
        title: "Apple AirPods (2nd Generation) with Standard Charging Case",
        brand: "Apple",
        category: "Headphones",
        description: "The classic Apple AirPods with instant setup for all your Apple devices. Powered by the Apple H1 headphone chip, AirPods deliver a faster and more stable wireless connection to your devices with 'Hey Siri' voice activation.",
        specifications: {
            Brand: "Apple",
            Model: "AirPods (2nd Gen)",
            Category: "Headphones",
            Type: "True Wireless Earbuds",
            Connectivity: "Bluetooth 5.0",
            Chip: "Apple H1 Chip",
            "Battery Life": "Up to 5 hours (24 hours with case)",
            Warranty: "1 Year Official Apple Warranty"
        },
        price: 11999,
        originalPrice: 14900,
        oldPrice: 14900,
        discountPrice: 11999,
        discountPercentage: 19,
        currency: "INR",
        rating: 4.7,
        ratingCount: 780,
        reviewCount: 440,
        purchaseCount: 1400,
        stock: { quantity: 50, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["AirPods", "Budget Apple", "Top Seller"],
        imageUrls: [
            "https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1600294037681-c80b4cb5b434?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["White"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-AP-005",
        productName: "Apple AirPods 4 with Active Noise Cancellation (ANC)",
        name: "Apple AirPods 4 with Active Noise Cancellation (ANC)",
        title: "Apple AirPods 4 with Active Noise Cancellation (ANC)",
        brand: "Apple",
        category: "Headphones",
        description: "The latest Apple AirPods 4 featuring open-ear Active Noise Cancellation, Adaptive Audio, and Transparency mode powered by the H2 chip. Smaller USB-C wireless charging case with built-in speaker for Find My.",
        specifications: {
            Brand: "Apple",
            Model: "AirPods 4 ANC",
            Category: "Headphones",
            Type: "True Wireless Earbuds",
            Chip: "Apple H2 Chip",
            "Noise Cancellation": "Active Noise Cancellation in open-ear design",
            "Charging Case": "USB-C Wireless Charging Case with speaker",
            Warranty: "1 Year Official Apple Warranty"
        },
        price: 17900,
        originalPrice: 19900,
        oldPrice: 19900,
        discountPrice: 17900,
        discountPercentage: 10,
        currency: "INR",
        rating: 4.9,
        ratingCount: 165,
        reviewCount: 94,
        purchaseCount: 310,
        stock: { quantity: 28, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["New Arrival", "AirPods 4", "ANC", "H2 Chip"],
        imageUrls: [
            "https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1572536147248-ac59a8abfa4b?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["White"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-AP-006",
        productName: "Samsung Galaxy Buds2 Pro True Wireless Earbuds (Graphite)",
        name: "Samsung Galaxy Buds2 Pro True Wireless Earbuds (Graphite)",
        title: "Samsung Galaxy Buds2 Pro True Wireless Earbuds (Graphite)",
        brand: "Samsung",
        category: "Headphones",
        description: "Samsung Galaxy Buds2 Pro wireless earbuds with 24-bit Hi-Fi sound, intelligent Active Noise Canceling (ANC), 360 Audio with multi-channel sound, and IPX7 water resistance. The ultimate companion for Samsung Galaxy and Android mobiles.",
        specifications: {
            Brand: "Samsung",
            Model: "Galaxy Buds2 Pro",
            Category: "Headphones",
            Type: "True Wireless Earbuds",
            Connectivity: "Bluetooth 5.3",
            ANC: "Intelligent 3-Mic ANC",
            "Water Resistance": "IPX7 Water Resistant",
            "Battery Life": "Up to 29 hours total with case",
            Warranty: "1 Year Samsung Warranty"
        },
        price: 14999,
        originalPrice: 19999,
        oldPrice: 19999,
        discountPrice: 14999,
        discountPercentage: 25,
        currency: "INR",
        rating: 4.7,
        ratingCount: 412,
        reviewCount: 220,
        purchaseCount: 890,
        stock: { quantity: 35, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["AirPods Alternative", "24-bit Audio", "Samsung"],
        imageUrls: [
            "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Graphite", "White", "Bora Purple"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-AP-007",
        productName: "OnePlus Buds Pro 2 Wireless Noise Cancelling Earbuds",
        name: "OnePlus Buds Pro 2 Wireless Noise Cancelling Earbuds",
        title: "OnePlus Buds Pro 2 Wireless Noise Cancelling Earbuds",
        brand: "OnePlus",
        category: "Headphones",
        description: "OnePlus Buds Pro 2 co-created with Dynaudio features MelodyBoost Dual Drivers, up to 48dB Smart Adaptive Noise Cancellation, and Spatial Audio. Fast charging gives 10 hours from 10 minutes of charge.",
        specifications: {
            Brand: "OnePlus",
            Model: "Buds Pro 2",
            Category: "Headphones",
            Type: "True Wireless Earbuds",
            Connectivity: "Bluetooth 5.3",
            ANC: "Up to 48dB Smart ANC",
            "Battery Life": "Up to 39 hours total",
            Warranty: "1 Year Official Warranty"
        },
        price: 9999,
        originalPrice: 13999,
        oldPrice: 13999,
        discountPrice: 9999,
        discountPercentage: 29,
        currency: "INR",
        rating: 4.6,
        ratingCount: 310,
        reviewCount: 160,
        purchaseCount: 720,
        stock: { quantity: 40, status: "In Stock" },
        deliveryDays: 3,
        offerTags: ["OnePlus Audio", "Dual Drivers", "Fast Charge"],
        imageUrls: [
            "https://images.unsplash.com/photo-1628202926206-c63a34b1618f?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1628202926206-c63a34b1618f?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1628202926206-c63a34b1618f?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Obsidian Black", "Arbor Green"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-AP-008",
        productName: "Boat Airdopes 141 True Wireless Earbuds with 42H Playtime",
        name: "Boat Airdopes 141 True Wireless Earbuds with 42H Playtime",
        title: "Boat Airdopes 141 True Wireless Earbuds with 42H Playtime",
        brand: "Boat",
        category: "Headphones",
        description: "Boat Airdopes 141 TWS Earbuds offer an incredible 42 hours of total playback, 8mm drivers for boAt Signature Sound, ENx Technology for crisp calls, and Beast Mode low latency for mobile gaming.",
        specifications: {
            Brand: "Boat",
            Model: "Airdopes 141",
            Category: "Headphones",
            Type: "True Wireless Earbuds",
            Connectivity: "Bluetooth 5.1",
            "Playtime": "Up to 42 hours",
            Latency: "80ms Low Latency Beast Mode",
            "Water Resistance": "IPX4 Sweat Resistance",
            Warranty: "1 Year Brand Warranty"
        },
        price: 1299,
        originalPrice: 4490,
        oldPrice: 4490,
        discountPrice: 1299,
        discountPercentage: 71,
        currency: "INR",
        rating: 4.4,
        ratingCount: 1850,
        reviewCount: 920,
        purchaseCount: 3500,
        stock: { quantity: 120, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["Budget Earbuds", "Boat Bestseller", "Mega Deal"],
        imageUrls: [
            "https://images.unsplash.com/photo-1606220588913-b3aacb4d2f46?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1606220588913-b3aacb4d2f46?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1606220588913-b3aacb4d2f46?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Bold Black", "Cider Cyan", "Pure White"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-AP-009",
        productName: "Sony WF-1000XM5 Truly Wireless Noise Canceling Earbuds",
        name: "Sony WF-1000XM5 Truly Wireless Noise Canceling Earbuds",
        title: "Sony WF-1000XM5 Truly Wireless Noise Canceling Earbuds",
        brand: "Sony",
        category: "Headphones",
        description: "The best noise cancellation in earbuds from Sony. The WF-1000XM5 features cutting-edge technology for premium sound quality, Sony's best ever call quality, and multi-point Bluetooth connection.",
        specifications: {
            Brand: "Sony",
            Model: "WF-1000XM5",
            Category: "Headphones",
            Type: "True Wireless ANC Earbuds",
            Connectivity: "Bluetooth 5.3 (LDAC, AAC, SBC)",
            "Noise Cancellation": "Dual Processors ANC",
            "Battery Life": "Up to 24 hours total",
            Warranty: "1 Year Sony India Warranty"
        },
        price: 21990,
        originalPrice: 29990,
        oldPrice: 29990,
        discountPrice: 21990,
        discountPercentage: 27,
        currency: "INR",
        rating: 4.8,
        ratingCount: 290,
        reviewCount: 175,
        purchaseCount: 480,
        stock: { quantity: 22, status: "In Stock" },
        deliveryDays: 3,
        offerTags: ["Audiophile", "Best ANC", "Sony Premium"],
        imageUrls: [
            "https://images.unsplash.com/photo-1598331668826-20cecc596b86?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1598331668826-20cecc596b86?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1598331668826-20cecc596b86?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Black", "Silver"]
        },
        isActive: true
    },

    // =========================================================================
    // 2. HEADSETS (Gaming, Wireless, Bluetooth, Over-Ear with Mic)
    // =========================================================================
    {
        sku: "SHOPKART-HS-001",
        productName: "Razer BlackShark V2 X Gaming Headset with Mic (7.1 Surround)",
        name: "Razer BlackShark V2 X Gaming Headset with Mic (7.1 Surround)",
        title: "Razer BlackShark V2 X Gaming Headset with Mic (7.1 Surround)",
        brand: "Razer",
        category: "Headphones",
        description: "The Razer BlackShark V2 X is an esports headset icon. Features Razer TriForce 50mm drivers for cutting-edge audio, Razer HyperClear Cardioid Mic for crystal clear voice pickup, advanced passive noise cancellation, and ultra-lightweight 240g comfort.",
        specifications: {
            Brand: "Razer",
            Model: "BlackShark V2 X",
            Category: "Headphones",
            Type: "Wired Gaming Headset with Mic",
            Driver: "50mm Razer TriForce",
            Surround: "7.1 Surround Sound",
            Microphone: "Razer HyperClear Cardioid Boom Mic",
            Weight: "240g Ultra Lightweight",
            Compatibility: "PC, Mac, PS5, Xbox, Mobile",
            Warranty: "2 Years Brand Warranty"
        },
        price: 4499,
        originalPrice: 7999,
        oldPrice: 7999,
        discountPrice: 4499,
        discountPercentage: 44,
        currency: "INR",
        rating: 4.7,
        ratingCount: 890,
        reviewCount: 460,
        purchaseCount: 1650,
        stock: { quantity: 40, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["Gaming Headset", "Razer Esports", "7.1 Surround", "Best Mic"],
        imageUrls: [
            "https://images.unsplash.com/photo-1599669454699-248893623440?auto=format&fit=crop&w=900&q=80",
            "https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1599669454699-248893623440?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1599669454699-248893623440?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Classic Black", "Green", "White"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-HS-002",
        productName: "HyperX Cloud II Wireless Gaming Headset (DTS Spatial Audio)",
        name: "HyperX Cloud II Wireless Gaming Headset (DTS Spatial Audio)",
        title: "HyperX Cloud II Wireless Gaming Headset (DTS Spatial Audio)",
        brand: "HyperX",
        category: "Headphones",
        description: "Legendary HyperX comfort meets wireless freedom. The HyperX Cloud II Wireless offers up to 30 hours of battery life, fast 2.4GHz wireless connection, 53mm drivers, DTS Headphone:X Spatial Audio, and a noise-cancelling detachable mic with LED mute indicator.",
        specifications: {
            Brand: "HyperX",
            Model: "Cloud II Wireless",
            Category: "Headphones",
            Type: "Wireless Gaming Headset",
            Connectivity: "2.4GHz Low Latency Wireless",
            Driver: "53mm Neodymium Drivers",
            Audio: "DTS Headphone:X Spatial Audio",
            "Battery Life": "Up to 30 Hours",
            Microphone: "Detachable Noise-Cancelling Mic",
            Warranty: "2 Years Brand Warranty"
        },
        price: 9990,
        originalPrice: 14999,
        oldPrice: 14999,
        discountPrice: 9990,
        discountPercentage: 33,
        currency: "INR",
        rating: 4.8,
        ratingCount: 620,
        reviewCount: 380,
        purchaseCount: 1100,
        stock: { quantity: 25, status: "In Stock" },
        deliveryDays: 3,
        offerTags: ["Wireless Gaming Headset", "HyperX", "DTS Audio"],
        imageUrls: [
            "https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1583394838336-acd977736f90?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Red & Black", "Gunmetal"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-HS-003",
        productName: "Logitech G435 Lightspeed Wireless Gaming Headset with Mic",
        name: "Logitech G435 Lightspeed Wireless Gaming Headset with Mic",
        title: "Logitech G435 Lightspeed Wireless Gaming Headset with Mic",
        brand: "Logitech",
        category: "Headphones",
        description: "Logitech G435 is the first headset with LIGHTSPEED wireless and low latency Bluetooth connectivity. Ultra-light at just 165 grams, with built-in dual beamforming microphones that reduce background noise. Compatible with PC, PlayStation, and Mobile phones.",
        specifications: {
            Brand: "Logitech",
            Model: "G435 Lightspeed",
            Category: "Headphones",
            Type: "Wireless Gaming Headset",
            Connectivity: "LIGHTSPEED Wireless & Bluetooth",
            Weight: "165g Featherweight",
            "Battery Life": "Up to 18 Hours",
            Microphone: "Dual Embedded Beamforming Mics",
            Warranty: "2 Years Official Warranty"
        },
        price: 5499,
        originalPrice: 8995,
        oldPrice: 8995,
        discountPrice: 5499,
        discountPercentage: 39,
        currency: "INR",
        rating: 4.6,
        ratingCount: 740,
        reviewCount: 410,
        purchaseCount: 1450,
        stock: { quantity: 32, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["Lightweight Headset", "Logitech G", "Bluetooth + Lightspeed"],
        imageUrls: [
            "https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Black & Neon Yellow", "Blue & Raspberry", "Off-White & Lilac"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-HS-004",
        productName: "Boat Rockerz 550 Over-Ear Wireless Bluetooth Headset",
        name: "Boat Rockerz 550 Over-Ear Wireless Bluetooth Headset",
        title: "Boat Rockerz 550 Over-Ear Wireless Bluetooth Headset",
        brand: "Boat",
        category: "Headphones",
        description: "The boAt Rockerz 550 over-ear wireless headset is ergonomically designed with 50mm dynamic drivers, delivering powerful bass and crystal clear audio. Up to 20 hours of non-stop playback with physical noise isolation ear cushions.",
        specifications: {
            Brand: "Boat",
            Model: "Rockerz 550",
            Category: "Headphones",
            Type: "Over-Ear Wireless Headset",
            Driver: "50mm Dynamic Bass Drivers",
            Connectivity: "Bluetooth 5.0 + AUX Cable",
            "Battery Life": "Up to 20 Hours",
            Microphone: "In-line Mic for Calling",
            Warranty: "1 Year Brand Warranty"
        },
        price: 1799,
        originalPrice: 4999,
        oldPrice: 4999,
        discountPrice: 1799,
        discountPercentage: 64,
        currency: "INR",
        rating: 4.5,
        ratingCount: 1420,
        reviewCount: 780,
        purchaseCount: 2900,
        stock: { quantity: 65, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["Heavy Bass", "Wireless Headset", "Boat Original"],
        imageUrls: [
            "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Army Green", "Black Symphony", "Red"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-HS-005",
        productName: "Sony WH-1000XM5 Wireless Noise Canceling Headset",
        name: "Sony WH-1000XM5 Wireless Noise Canceling Headset",
        title: "Sony WH-1000XM5 Wireless Noise Canceling Headset",
        brand: "Sony",
        category: "Headphones",
        description: "Sony's flagship WH-1000XM5 noise-canceling headset sets the industry standard. Two processors control 8 microphones for unprecedented noise cancellation and exceptional call quality with 4 beamforming microphones. 30 hours battery life with quick charging.",
        specifications: {
            Brand: "Sony",
            Model: "WH-1000XM5",
            Category: "Headphones",
            Type: "Wireless ANC Over-Ear Headset",
            Connectivity: "Bluetooth 5.2 & 3.5mm AUX",
            "Noise Cancellation": "Auto NC Optimizer with V1 & QN1 Processors",
            "Battery Life": "Up to 30 Hours (40h without ANC)",
            FastCharge: "3 min charge = 3 hours playback",
            Warranty: "1 Year Sony India Warranty"
        },
        price: 26990,
        originalPrice: 34990,
        oldPrice: 34990,
        discountPrice: 26990,
        discountPercentage: 23,
        currency: "INR",
        rating: 4.9,
        ratingCount: 880,
        reviewCount: 520,
        purchaseCount: 1350,
        stock: { quantity: 20, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["Flagship ANC", "Sony Premium", "Studio Sound"],
        imageUrls: [
            "https://images.unsplash.com/photo-1577174881658-0f30ed549adc?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1577174881658-0f30ed549adc?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1577174881658-0f30ed549adc?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Black", "Silver", "Midnight Blue"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-HS-006",
        productName: "JBL Quantum 100 Wired Gaming Headset with Detachable Mic",
        name: "JBL Quantum 100 Wired Gaming Headset with Detachable Mic",
        title: "JBL Quantum 100 Wired Gaming Headset with Detachable Mic",
        brand: "JBL",
        category: "Headphones",
        description: "Turn your game into an epic event. Featuring JBL QuantumSOUND Signature, the JBL Quantum 100 headset puts you in the center of the action. Voice focus directional boom mic ensures clear multiplayer communications on PC, mobile and consoles.",
        specifications: {
            Brand: "JBL",
            Model: "Quantum 100",
            Category: "Headphones",
            Type: "Wired Gaming Headset",
            Driver: "40mm Dynamic Drivers",
            Microphone: "Detachable Boom Microphone",
            Connectivity: "3.5mm Audio Jack",
            Compatibility: "PC, PS5, Xbox, Mobile",
            Warranty: "1 Year Brand Warranty"
        },
        price: 1999,
        originalPrice: 3999,
        oldPrice: 3999,
        discountPrice: 1999,
        discountPercentage: 50,
        currency: "INR",
        rating: 4.4,
        ratingCount: 950,
        reviewCount: 480,
        purchaseCount: 1900,
        stock: { quantity: 45, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["JBL Quantum", "Budget Gaming Headset", "Clear Mic"],
        imageUrls: [
            "https://images.unsplash.com/photo-1545127398-14699f92334b?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1545127398-14699f92334b?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1545127398-14699f92334b?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Black", "Blue", "White"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-HS-007",
        productName: "Jabra Evolve2 65 UC Wireless Professional Headset with Boom Mic",
        name: "Jabra Evolve2 65 UC Wireless Professional Headset with Boom Mic",
        title: "Jabra Evolve2 65 UC Wireless Professional Headset with Boom Mic",
        brand: "Jabra",
        category: "Headphones",
        description: "Engineered to keep you agile. Work anywhere with superior wireless audio performance and 3-microphone call technology. Busy light is visible from all angles so coworkers know when you are on calls.",
        specifications: {
            Brand: "Jabra",
            Model: "Evolve2 65",
            Category: "Headphones",
            Type: "Professional Office Headset with Mic",
            Connectivity: "Bluetooth 5.0 + USB Bluetooth Adapter",
            "Battery Life": "Up to 37 Hours",
            Microphone: "3-Microphone Array with Noise Cancellation",
            Warranty: "2 Years Brand Warranty"
        },
        price: 17499,
        originalPrice: 24999,
        oldPrice: 24999,
        discountPrice: 17499,
        discountPercentage: 30,
        currency: "INR",
        rating: 4.8,
        ratingCount: 180,
        reviewCount: 95,
        purchaseCount: 320,
        stock: { quantity: 18, status: "In Stock" },
        deliveryDays: 3,
        offerTags: ["Office Headset", "Calling & Zoom", "Jabra Enterprise"],
        imageUrls: [
            "https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1484704849700-f032a568e944?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Black", "Beige"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-HS-008",
        productName: "SteelSeries Arctis Nova 7 Wireless Multi-Platform Gaming Headset",
        name: "SteelSeries Arctis Nova 7 Wireless Multi-Platform Gaming Headset",
        title: "SteelSeries Arctis Nova 7 Wireless Multi-Platform Gaming Headset",
        brand: "SteelSeries",
        category: "Headphones",
        description: "Nova Acoustic System with High Fidelity Drivers for superior audio quality with immersive 360 Spatial Audio. Simultaneous 2.4GHz wireless and Bluetooth lets you game and take mobile calls at the same time.",
        specifications: {
            Brand: "SteelSeries",
            Model: "Arctis Nova 7",
            Category: "Headphones",
            Type: "Dual Wireless Gaming Headset",
            Connectivity: "2.4GHz USB-C + Bluetooth",
            "Battery Life": "Up to 38 Hours",
            Microphone: "ClearCast Gen 2 Retractable Mic",
            Warranty: "1 Year Official Warranty"
        },
        price: 18999,
        originalPrice: 23999,
        oldPrice: 23999,
        discountPrice: 18999,
        discountPercentage: 21,
        currency: "INR",
        rating: 4.8,
        ratingCount: 240,
        reviewCount: 130,
        purchaseCount: 410,
        stock: { quantity: 20, status: "In Stock" },
        deliveryDays: 3,
        offerTags: ["SteelSeries", "Arctis Nova", "Simultaneous Bluetooth"],
        imageUrls: [
            "https://images.unsplash.com/photo-1524678606370-a47ad25cb82a?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1524678606370-a47ad25cb82a?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1524678606370-a47ad25cb82a?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Black", "White"]
        },
        isActive: true
    },

    // =========================================================================
    // 3. MOBILE PHONES & 5G SMARTPHONES (Searching: "mobile", "mobile phone", "5g mobile")
    // =========================================================================
    {
        sku: "SHOPKART-MB-001",
        productName: "Apple iPhone 15 Pro Max 5G Mobile Phone (256 GB, Natural Titanium)",
        name: "Apple iPhone 15 Pro Max 5G Mobile Phone (256 GB, Natural Titanium)",
        title: "Apple iPhone 15 Pro Max 5G Mobile Phone (256 GB, Natural Titanium)",
        brand: "Apple",
        category: "Smartphones",
        description: "Apple iPhone 15 Pro Max 5G Mobile Phone forged in titanium, featuring the groundbreaking A17 Pro chip, customizable Action button, a more versatile 48MP main camera system with 5x optical zoom telephoto lens, and USB-C connectivity with USB 3 speeds.",
        specifications: {
            Brand: "Apple",
            Model: "iPhone 15 Pro Max",
            Category: "Smartphones",
            Type: "5G Mobile Smartphone",
            Display: "6.7 inch Super Retina XDR OLED 120Hz ProMotion",
            Processor: "Apple A17 Pro (3nm)",
            Storage: "256 GB",
            RAM: "8 GB",
            Camera: "48MP Main + 12MP Ultra-Wide + 12MP 5x Telephoto",
            Battery: "4422 mAh with MagSafe Wireless Charging",
            OS: "iOS 17 Upgradable",
            Warranty: "1 Year Official Apple Warranty"
        },
        price: 134900,
        originalPrice: 159900,
        oldPrice: 159900,
        discountPrice: 134900,
        discountPercentage: 16,
        currency: "INR",
        rating: 4.9,
        ratingCount: 680,
        reviewCount: 390,
        purchaseCount: 950,
        stock: { quantity: 25, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["iPhone 15 Pro Max", "5G Mobile Phone", "Titanium", "Flagship Apple"],
        imageUrls: [
            "https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=900&q=80",
            "https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1695048133142-1a20484d2569?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Natural Titanium", "Blue Titanium", "White Titanium", "Black Titanium"],
            Storage: ["256 GB", "512 GB", "1 TB"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-MB-002",
        productName: "Apple iPhone 15 5G Mobile Phone (128 GB, Black)",
        name: "Apple iPhone 15 5G Mobile Phone (128 GB, Black)",
        title: "Apple iPhone 15 5G Mobile Phone (128 GB, Black)",
        brand: "Apple",
        category: "Smartphones",
        description: "Apple iPhone 15 5G Mobile features Dynamic Island, 48MP main camera with 2x Telephoto, durable color-infused back glass with aluminum design, and USB-C port. Powered by the powerful A16 Bionic chip.",
        specifications: {
            Brand: "Apple",
            Model: "iPhone 15",
            Category: "Smartphones",
            Type: "5G Mobile Smartphone",
            Display: "6.1 inch Super Retina XDR OLED",
            Processor: "Apple A16 Bionic",
            Storage: "128 GB",
            RAM: "6 GB",
            Camera: "48MP Dual Camera with 2x Telephoto",
            Battery: "3349 mAh all-day battery",
            Warranty: "1 Year Official Apple Warranty"
        },
        price: 69999,
        originalPrice: 79900,
        oldPrice: 79900,
        discountPrice: 69999,
        discountPercentage: 12,
        currency: "INR",
        rating: 4.8,
        ratingCount: 1120,
        reviewCount: 640,
        purchaseCount: 2200,
        stock: { quantity: 45, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["iPhone 15", "5G Mobile", "Dynamic Island", "Apple Bestseller"],
        imageUrls: [
            "https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Black", "Blue", "Green", "Yellow", "Pink"],
            Storage: ["128 GB", "256 GB", "512 GB"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-MB-003",
        productName: "Samsung Galaxy S24 Ultra 5G Mobile Phone (AI Smartphone, 256GB)",
        name: "Samsung Galaxy S24 Ultra 5G Mobile Phone (AI Smartphone, 256GB)",
        title: "Samsung Galaxy S24 Ultra 5G Mobile Phone (AI Smartphone, 256GB)",
        brand: "Samsung",
        category: "Smartphones",
        description: "Samsung Galaxy S24 Ultra 5G Mobile Phone with Galaxy AI. Features built-in S Pen, titanium exterior, 200MP camera system with 100x Space Zoom, Snapdragon 8 Gen 3 for Galaxy, and an anti-reflective flat 6.8 inch Dynamic AMOLED 2X display.",
        specifications: {
            Brand: "Samsung",
            Model: "Galaxy S24 Ultra 5G",
            Category: "Smartphones",
            Type: "5G AI Mobile Phone",
            Display: "6.8 inch QHD+ Dynamic AMOLED 2X 120Hz",
            Processor: "Snapdragon 8 Gen 3 for Galaxy (4nm)",
            Storage: "256 GB UFS 4.0",
            RAM: "12 GB LPDDR5X",
            Camera: "200MP + 50MP 5x + 10MP 3x + 12MP Ultra-Wide",
            Battery: "5000 mAh with 45W Fast Charging",
            "Special Feature": "Integrated S Pen & Galaxy AI Suite",
            Warranty: "1 Year Official Samsung Warranty"
        },
        price: 119999,
        originalPrice: 134999,
        oldPrice: 134999,
        discountPrice: 119999,
        discountPercentage: 11,
        currency: "INR",
        rating: 4.9,
        ratingCount: 790,
        reviewCount: 480,
        purchaseCount: 1250,
        stock: { quantity: 30, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["Galaxy AI", "5G Mobile Phone", "200MP Camera", "S Pen"],
        imageUrls: [
            "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1610945415295-d9bbf067e59c?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Titanium Black", "Titanium Gray", "Titanium Violet", "Titanium Yellow"],
            Storage: ["256 GB", "512 GB", "1 TB"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-MB-004",
        productName: "OnePlus 12 5G Mobile Phone (16GB RAM, 512GB Storage, Emerald Green)",
        name: "OnePlus 12 5G Mobile Phone (16GB RAM, 512GB Storage, Emerald Green)",
        title: "OnePlus 12 5G Mobile Phone (16GB RAM, 512GB Storage, Emerald Green)",
        brand: "OnePlus",
        category: "Smartphones",
        description: "The OnePlus 12 5G Mobile Phone is the pinnacle of speed and performance. Equipped with Snapdragon 8 Gen 3, 4th Gen Hasselblad Camera for Mobile with 64MP periscope telephoto, 2K 120Hz ProXDR display, and 100W SUPERVOOC charging.",
        specifications: {
            Brand: "OnePlus",
            Model: "OnePlus 12 5G",
            Category: "Smartphones",
            Type: "5G Flagship Mobile",
            Display: "6.82 inch 2K 120Hz LTPO ProXDR",
            Processor: "Snapdragon 8 Gen 3 (4nm)",
            Storage: "512 GB UFS 4.0",
            RAM: "16 GB LPDDR5X",
            Camera: "50MP Sony LYT-808 + 64MP 3x Periscope + 48MP UW",
            Battery: "5400 mAh with 100W SUPERVOOC Charging",
            Warranty: "1 Year Official Warranty"
        },
        price: 64999,
        originalPrice: 69999,
        oldPrice: 69999,
        discountPrice: 64999,
        discountPercentage: 7,
        currency: "INR",
        rating: 4.8,
        ratingCount: 540,
        reviewCount: 310,
        purchaseCount: 920,
        stock: { quantity: 35, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["OnePlus 12", "5G Mobile", "100W Charging", "Hasselblad"],
        imageUrls: [
            "https://images.unsplash.com/photo-1565630916779-e303be97b6f5?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1565630916779-e303be97b6f5?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1565630916779-e303be97b6f5?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Emerald Green", "Silky Black"],
            RAM: ["12 GB", "16 GB"],
            Storage: ["256 GB", "512 GB"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-MB-005",
        productName: "Xiaomi Redmi Note 13 Pro+ 5G Mobile Phone (Fusion Purple, 256GB)",
        name: "Xiaomi Redmi Note 13 Pro+ 5G Mobile Phone (Fusion Purple, 256GB)",
        title: "Xiaomi Redmi Note 13 Pro+ 5G Mobile Phone (Fusion Purple, 256GB)",
        brand: "Xiaomi",
        category: "Smartphones",
        description: "Redmi Note 13 Pro+ 5G Mobile Phone brings a flagship 200MP camera with OIS, 3D Curved 1.5K AMOLED display with 120Hz refresh rate, 120W HyperCharge that charges to 100% in 19 minutes, and IP68 water resistance.",
        specifications: {
            Brand: "Xiaomi",
            Model: "Redmi Note 13 Pro+ 5G",
            Category: "Smartphones",
            Type: "5G Midrange Mobile",
            Display: "6.67 inch 1.5K Curved AMOLED 120Hz",
            Processor: "MediaTek Dimensity 7200-Ultra (4nm)",
            Storage: "256 GB",
            RAM: "8 GB / 12 GB",
            Camera: "200MP OIS Ultra-Clear Main Camera",
            Battery: "5000 mAh with 120W HyperCharge in-box",
            Rating: "IP68 Dust & Water Resistant",
            Warranty: "1 Year Xiaomi India Warranty"
        },
        price: 29999,
        originalPrice: 35999,
        oldPrice: 35999,
        discountPrice: 29999,
        discountPercentage: 17,
        currency: "INR",
        rating: 4.6,
        ratingCount: 940,
        reviewCount: 510,
        purchaseCount: 1800,
        stock: { quantity: 50, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["200MP Mobile", "120W Charging", "Curved Display", "Best Midranger"],
        imageUrls: [
            "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Fusion Purple", "Fusion Black", "Fusion White"],
            Storage: ["256 GB", "512 GB"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-MB-006",
        productName: "Vivo V30 Pro 5G Mobile Phone with Zeiss Camera (Classic Black)",
        name: "Vivo V30 Pro 5G Mobile Phone with Zeiss Camera (Classic Black)",
        title: "Vivo V30 Pro 5G Mobile Phone with Zeiss Camera (Classic Black)",
        brand: "Vivo",
        category: "Smartphones",
        description: "Vivo V30 Pro 5G Mobile Phone features ZEISS Professional Portrait Camera with 50MP Sony IMX920 main, 50MP ZEISS Telephoto, and 50MP Ultra-Wide lens. Studio-quality Smart Aura Light Portrait, 80W FlashCharge, and ultra-slim 3D curved design.",
        specifications: {
            Brand: "Vivo",
            Model: "V30 Pro 5G",
            Category: "Smartphones",
            Type: "5G Portrait Mobile",
            Display: "6.78 inch 1.5K 120Hz 3D Curved AMOLED",
            Processor: "MediaTek Dimensity 8200 (4nm)",
            Storage: "256 GB",
            RAM: "8 GB / 12 GB",
            Camera: "Triple 50MP ZEISS Optics (Main + Telephoto + UW)",
            Battery: "5000 mAh with 80W FlashCharge",
            Warranty: "1 Year Vivo India Warranty"
        },
        price: 41999,
        originalPrice: 46999,
        oldPrice: 46999,
        discountPrice: 41999,
        discountPercentage: 11,
        currency: "INR",
        rating: 4.7,
        ratingCount: 460,
        reviewCount: 260,
        purchaseCount: 820,
        stock: { quantity: 30, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["ZEISS Camera", "5G Mobile", "Portrait King", "Vivo 5G"],
        imageUrls: [
            "https://images.unsplash.com/photo-1574944985070-8f3ebc6b79d2?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1574944985070-8f3ebc6b79d2?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1574944985070-8f3ebc6b79d2?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Classic Black", "Andaman Blue"],
            Storage: ["256 GB", "512 GB"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-MB-007",
        productName: "Google Pixel 8 Pro 5G Mobile Phone (Obsidian, 128GB)",
        name: "Google Pixel 8 Pro 5G Mobile Phone (Obsidian, 128GB)",
        title: "Google Pixel 8 Pro 5G Mobile Phone (Obsidian, 128GB)",
        brand: "Google",
        category: "Smartphones",
        description: "Google Pixel 8 Pro 5G Mobile Phone is the all-pro phone engineered by Google. Super Actua display, Google Tensor G3 chip, fully upgraded cameras with Best Take, Magic Editor, Audio Magic Eraser, and 7 years of OS updates.",
        specifications: {
            Brand: "Google",
            Model: "Pixel 8 Pro 5G",
            Category: "Smartphones",
            Type: "5G AI Mobile Phone",
            Display: "6.7 inch Super Actua OLED 1-120Hz LTPO",
            Processor: "Google Tensor G3 (Titan M2 security)",
            Storage: "128 GB",
            RAM: "12 GB",
            Camera: "50MP Main + 48MP UW + 48MP 5x Telephoto",
            Battery: "5050 mAh with 30W Fast Charging",
            OS: "Pure Android 14 with 7 Years of Updates",
            Warranty: "1 Year Official Warranty"
        },
        price: 94999,
        originalPrice: 106999,
        oldPrice: 106999,
        discountPrice: 94999,
        discountPercentage: 11,
        currency: "INR",
        rating: 4.8,
        ratingCount: 380,
        reviewCount: 220,
        purchaseCount: 610,
        stock: { quantity: 20, status: "In Stock" },
        deliveryDays: 3,
        offerTags: ["Google Pixel", "5G Mobile", "Pure Android", "Magic Editor"],
        imageUrls: [
            "https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1598327105666-5b89351aff97?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Obsidian", "Porcelain", "Bay Blue"],
            Storage: ["128 GB", "256 GB"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-MB-008",
        productName: "Motorola Edge 50 Pro 5G Mobile Phone (Luxe Lavender, 256GB)",
        name: "Motorola Edge 50 Pro 5G Mobile Phone (Luxe Lavender, 256GB)",
        title: "Motorola Edge 50 Pro 5G Mobile Phone (Luxe Lavender, 256GB)",
        brand: "Motorola",
        category: "Smartphones",
        description: "Motorola Edge 50 Pro 5G Mobile Phone is the world's first Pantone validated camera and display phone. Featuring a 144Hz curved pOLED display, 50MP AI camera, vegan leather back, 125W TurboPower charging, and IP68 underwater protection.",
        specifications: {
            Brand: "Motorola",
            Model: "Edge 50 Pro 5G",
            Category: "Smartphones",
            Type: "5G Premium Mobile",
            Display: "6.7 inch 1.5K 144Hz 3D Curved pOLED",
            Processor: "Snapdragon 7 Gen 3 (4nm)",
            Storage: "256 GB",
            RAM: "12 GB",
            Camera: "50MP OIS + 13MP UW/Macro + 10MP 3x Telephoto",
            Battery: "4500 mAh with 125W TurboPower Charging",
            Protection: "IP68 Underwater Protection",
            Warranty: "1 Year Motorola India Warranty"
        },
        price: 31999,
        originalPrice: 36999,
        oldPrice: 36999,
        discountPrice: 31999,
        discountPercentage: 14,
        currency: "INR",
        rating: 4.6,
        ratingCount: 520,
        reviewCount: 290,
        purchaseCount: 880,
        stock: { quantity: 35, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["125W Charging", "Pantone Validated", "5G Mobile", "IP68 Water"],
        imageUrls: [
            "https://images.unsplash.com/photo-1533228100845-08145b01de14?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1533228100845-08145b01de14?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1533228100845-08145b01de14?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Luxe Lavender", "Black Beauty", "Moonlight Pearl"],
            Storage: ["256 GB"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-MB-009",
        productName: "Realme 12 Pro+ 5G Mobile Phone (Submarine Blue, 256GB)",
        name: "Realme 12 Pro+ 5G Mobile Phone (Submarine Blue, 256GB)",
        title: "Realme 12 Pro+ 5G Mobile Phone (Submarine Blue, 256GB)",
        brand: "Realme",
        category: "Smartphones",
        description: "Realme 12 Pro+ 5G Mobile Phone brings flagship 64MP Periscope Portrait Camera with 120X SuperZoom, luxury watch design by Ollivier Saveo, 120Hz Curved Vision Display, and Sony IMX890 OIS camera.",
        specifications: {
            Brand: "Realme",
            Model: "12 Pro+ 5G",
            Category: "Smartphones",
            Type: "5G Camera Mobile Phone",
            Display: "6.7 inch FHD+ 120Hz Curved OLED",
            Processor: "Snapdragon 7s Gen 2 (4nm)",
            Storage: "256 GB",
            RAM: "8 GB / 12 GB",
            Camera: "50MP Sony IMX890 OIS + 64MP 3x Periscope Telephoto",
            Battery: "5000 mAh with 67W SUPERVOOC",
            Design: "Premium Vegan Leather Watch Dial Design",
            Warranty: "1 Year Realme Warranty"
        },
        price: 29999,
        originalPrice: 34999,
        oldPrice: 34999,
        discountPrice: 29999,
        discountPercentage: 14,
        currency: "INR",
        rating: 4.6,
        ratingCount: 680,
        reviewCount: 340,
        purchaseCount: 1150,
        stock: { quantity: 40, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["Periscope Zoom", "5G Mobile", "Vegan Leather", "Realme 5G"],
        imageUrls: [
            "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1546868871-7041f2a55e12?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Submarine Blue", "Navigator Beige"],
            Storage: ["128 GB", "256 GB"]
        },
        isActive: true
    },
    {
        sku: "SHOPKART-MB-010",
        productName: "Nothing Phone (2) 5G Mobile Phone (Dark Grey, 256GB)",
        name: "Nothing Phone (2) 5G Mobile Phone (Dark Grey, 256GB)",
        title: "Nothing Phone (2) 5G Mobile Phone (Dark Grey, 256GB)",
        brand: "Nothing",
        category: "Smartphones",
        description: "Nothing Phone (2) 5G Mobile Phone features the iconic Glyph Interface with customizable LED notifications, Nothing OS 2.5, dual 50MP Sony flagship sensors, Snapdragon 8+ Gen 1 power, and a 6.7 inch LTPO OLED display.",
        specifications: {
            Brand: "Nothing",
            Model: "Phone (2) 5G",
            Category: "Smartphones",
            Type: "5G Designer Mobile Phone",
            Display: "6.7 inch LTPO OLED 1-120Hz Flexible",
            Processor: "Snapdragon 8+ Gen 1 (4nm)",
            Storage: "256 GB",
            RAM: "12 GB",
            Camera: "Dual 50MP (Sony IMX890 Main + Samsung JN1 Ultra-Wide)",
            "Glyph Interface": "33 individually addressable LED zones",
            Battery: "4700 mAh with 45W PPS + 15W Wireless Charging",
            Warranty: "1 Year Official Warranty"
        },
        price: 36999,
        originalPrice: 49999,
        oldPrice: 49999,
        discountPrice: 36999,
        discountPercentage: 26,
        currency: "INR",
        rating: 4.7,
        ratingCount: 430,
        reviewCount: 250,
        purchaseCount: 780,
        stock: { quantity: 25, status: "In Stock" },
        deliveryDays: 2,
        offerTags: ["Glyph Interface", "Nothing Phone", "5G Mobile", "Unique Design"],
        imageUrls: [
            "https://images.unsplash.com/photo-1567581935884-3349723552ca?auto=format&fit=crop&w=900&q=80"
        ],
        image: "https://images.unsplash.com/photo-1567581935884-3349723552ca?auto=format&fit=crop&w=900&q=80",
        images: [
            "https://images.unsplash.com/photo-1567581935884-3349723552ca?auto=format&fit=crop&w=900&q=80"
        ],
        options: {
            Color: ["Dark Grey", "White"],
            Storage: ["128 GB", "256 GB", "512 GB"]
        },
        isActive: true
    }
];

async function seedAndEnrichCatalog() {
    console.log("Connecting to MongoDB:", MONGO_URI);
    await mongoose.connect(MONGO_URI);
    const db = mongoose.connection.db;
    const col = db.collection("products");

    console.log("Current total products:", await col.countDocuments());

    // 1. Insert new products (AirPods, Headsets, Mobiles) checking for SKU duplicates
    let insertedCount = 0;
    for (const prod of newProductsList) {
        const existing = await col.findOne({
            $or: [
                { sku: prod.sku },
                { productName: prod.productName }
            ]
        });

        if (existing) {
            console.log(`Product already exists: ${prod.productName} (${prod.sku})`);
            // Update it to make sure it has latest fields
            await col.updateOne({ _id: existing._id }, {
                $set: {
                    ...prod,
                    updatedAt: new Date()
                }
            });
        } else {
            const doc = {
                ...prod,
                createdAt: new Date(),
                updatedAt: new Date()
            };
            await col.insertOne(doc);
            insertedCount++;
            console.log(`+ Inserted: ${prod.productName}`);
        }
    }
    console.log(`Inserted ${insertedCount} new flagship products.`);

    // 2. Enrich existing "Smartphones" category products in DB so that "mobile" search returns them too
    const smartphoneUpdate = await col.updateMany(
        {
            category: { $regex: /^smartphones?$/i },
            $or: [
                { offerTags: { $nin: ["Mobile", "5G Mobile", "Mobile Phone"] } },
                { description: { $not: { $regex: /mobile/i } } }
            ]
        },
        [
            {
                $set: {
                    offerTags: {
                        $setUnion: [
                            { $ifNull: ["$offerTags", []] },
                            ["Mobile", "Mobile Phone", "5G Mobile"]
                        ]
                    },
                    description: {
                        $concat: [
                            "$description",
                            " Excellent 5G mobile phone featuring smooth smartphone performance, fast battery charging, and brilliant display."
                        ]
                    }
                }
            }
        ]
    );
    console.log(`Enriched existing smartphones with 'mobile' keywords: ${smartphoneUpdate.modifiedCount}`);

    // 3. Enrich existing "Headphones" category products in DB so that "headset" search returns them too
    const headphoneUpdate = await col.updateMany(
        {
            category: { $regex: /^headphones?$/i },
            $or: [
                { offerTags: { $nin: ["Headset", "Wireless Headset", "Headphones"] } },
                { description: { $not: { $regex: /headset/i } } }
            ]
        },
        [
            {
                $set: {
                    offerTags: {
                        $setUnion: [
                            { $ifNull: ["$offerTags", []] },
                            ["Headset", "Wireless Headset", "Audio"]
                        ]
                    },
                    description: {
                        $concat: [
                            "$description",
                            " Premium wireless audio headset delivering rich sound quality, deep bass, and comfortable ear cushions."
                        ]
                    }
                }
            }
        ]
    );
    console.log(`Enriched existing headphones with 'headset' keywords: ${headphoneUpdate.modifiedCount}`);

    console.log("\n=========================================");
    console.log("FINAL PRODUCTS COUNT:", await col.countDocuments());
    console.log("=========================================\n");

    // Verification queries
    const terms = ["airpods", "headset", "mobile", "earbuds", "wireless"];
    for (const term of terms) {
        const regex = new RegExp(term, "i");
        const count = await col.countDocuments({
            $or: [
                { productName: regex },
                { name: regex },
                { title: regex },
                { category: regex },
                { brand: regex },
                { description: regex },
                { offerTags: regex }
            ]
        });
        console.log(`Search term "${term}": ${count} matches in DB!`);
    }

    process.exit(0);
}

seedAndEnrichCatalog().catch((err) => {
    console.error("Error seeding catalog:", err);
    process.exit(1);
});
