const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const OUTPUT_DIR = path.resolve(__dirname, "../../documentation/output_screenshots");
const JWT_SECRET = process.env.JWT_SECRET || "shopkart_secret_key";
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/shopkart";

if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

// Helper to mask phone numbers and emails for privacy
const privacyMaskScript = `
(() => {
    const walkTextNodes = (node) => {
        if (node.nodeType === 3) {
            // Mask Indian 10-digit phone numbers: e.g. 6382090470 -> 98••••3210
            node.nodeValue = node.nodeValue.replace(/(\\+?91\\s?)?([6-9]\\d{2})\\d{4}(\\d{3})/g, (match, prefix, start, end) => {
                return (prefix || "+91 ") + start + "••••" + end;
            });
            // Mask personal emails except @shopkart.com and demo domains
            node.nodeValue = node.nodeValue.replace(/([a-zA-Z0-9_.+-]+)@((?!shopkart\\.com|example\\.com)[a-zA-Z0-9-]+\\.[a-zA-Z0-9-.]+)/g, (match, user, domain) => {
                return user.substring(0, 2) + "••••@" + domain;
            });
        } else if (node.nodeType === 1 && node.nodeName !== "SCRIPT" && node.nodeName !== "STYLE") {
            for (let child of node.childNodes) {
                walkTextNodes(child);
            }
        }
    };
    walkTextNodes(document.body);
})();
`;

async function main() {
    console.log("=================================================");
    console.log("  SHOPKART DOCUMENTATION SCREENSHOT GENERATOR   ");
    console.log("=================================================");

    // Connect to MongoDB to fetch real data
    console.log("Connecting to MongoDB to read real order and product data...");
    await mongoose.connect(MONGO_URI);
    const db = mongoose.connection.db;

    const sampleProduct = await db.collection("products").findOne({ _id: new mongoose.Types.ObjectId("6ad87af58e9350cd35aa4286") });
    const orderPlaced = await db.collection("orders").findOne({ orderId: "SK2705759512" });
    const orderDelivered = await db.collection("orders").findOne({ orderId: "SK2705546170" });
    const allDbOrders = await db.collection("orders").find({}).sort({ createdAt: -1 }).limit(10).toArray();

    console.log("Found real database records:");
    console.log("- Product:", sampleProduct ? sampleProduct.name : "not found");
    console.log("- Order Placed:", orderPlaced ? orderPlaced.orderId : "not found");
    console.log("- Order Delivered:", orderDelivered ? orderDelivered.orderId : "not found");

    // Create valid test tokens
    const customerUser = {
        id: "6ad7a8ceaa465c776de8d7b4",
        name: "Test User",
        email: "testuser@shopkart.com",
        phone: "9876543210",
        address: "123 Green Valley, Gandhi Road",
        city: "Coimbatore",
        state: "Tamil Nadu",
        pincode: "641005",
        role: "user"
    };

    const customerToken = jwt.sign(
        { id: customerUser.id, email: customerUser.email, role: customerUser.role, name: customerUser.name },
        JWT_SECRET,
        { expiresIn: "7d" }
    );

    const adminUser = {
        id: "admin",
        name: "ShopKart Admin",
        email: "admin@shopkart.com",
        role: "admin",
        phone: "",
        address: "",
        city: "",
        state: "",
        pincode: ""
    };

    const adminToken = jwt.sign(
        { id: "admin", email: adminUser.email, role: "admin", name: adminUser.name },
        JWT_SECRET,
        { expiresIn: "7d" }
    );

    const cartItems = [
        {
            id: sampleProduct ? sampleProduct._id.toString() : "6ad87af58e9350cd35aa4286",
            productId: sampleProduct ? sampleProduct._id.toString() : "6ad87af58e9350cd35aa4286",
            name: sampleProduct ? sampleProduct.name : "Nothing Phone (2) 5G Mobile Phone (Dark Grey, 256GB)",
            productName: sampleProduct ? sampleProduct.name : "Nothing Phone (2) 5G Mobile Phone (Dark Grey, 256GB)",
            price: 36999,
            quantity: 1,
            image: sampleProduct?.image || "https://images.unsplash.com/photo-1567581935884-3349723552ca?auto=format&fit=crop&w=900&q=80",
            selectedOptions: { Color: "Dark Grey", Storage: "256 GB" },
            cartItemKey: "6ad87af58e9350cd35aa4286__DarkGrey_256GB"
        }
    ];

    console.log("\nLaunching Chrome Browser via Puppeteer...");
    const browser = await puppeteer.launch({
        headless: true,
        args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--window-size=1440,900"
        ],
        defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 }
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    const setupAuthAndStorage = async (asAdmin = false, withCart = true) => {
        await page.evaluate(({ custTok, custUsr, admTok, admUsr, cart, orders, asAdmin, withCart }) => {
            localStorage.clear();
            if (asAdmin) {
                localStorage.setItem("adminLoggedIn", "true");
                localStorage.setItem("adminAccess", "admin");
                localStorage.setItem("shopkartAdminToken", admTok);
                localStorage.setItem("shopkartToken", admTok);
                localStorage.setItem("adminUser", JSON.stringify(admUsr));
            } else {
                localStorage.setItem("shopkartToken", custTok);
                localStorage.setItem("shopkartUser", JSON.stringify(custUsr));
            }
            if (withCart) {
                localStorage.setItem("shopkartCart", JSON.stringify(cart));
            }
            if (orders && orders.length > 0) {
                localStorage.setItem("shopkartOrders", JSON.stringify(orders));
            }
        }, {
            custTok: customerToken,
            custUsr: customerUser,
            admTok: adminToken,
            admUsr: adminUser,
            cart: cartItems,
            orders: allDbOrders,
            asAdmin,
            withCart
        });
    };

    // -------------------------------------------------------------
    // FIGURE 4.4 — Registration Input Screen
    // -------------------------------------------------------------
    console.log("\nCapturing Figure 4.4 — Registration Input Screen...");
    await page.goto("http://localhost:5173/home", { waitUntil: "networkidle2" });
    await page.evaluate(() => localStorage.clear());
    await page.goto("http://localhost:5173/register", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1000));

    // Fill form fields
    await page.type('input[placeholder="Full Name"], input[name="name"]', "Aditya Kumar", { delay: 20 });
    await page.type('input[placeholder="Email Address"], input[name="email"], input[type="email"]', "aditya.kumar@example.com", { delay: 20 });
    await page.type('input[placeholder="Phone Number"], input[name="phone"], input[type="tel"]', "9876543210", { delay: 20 });
    await page.type('textarea[placeholder="Full Address"], textarea[name="address"]', "Plot 42, Green Avenue, Sector 5", { delay: 20 });
    
    // Select state
    await page.select('select[autoComplete="address-level1"], select:has(option[value="Gujarat"])', "Gujarat");
    await new Promise(r => setTimeout(r, 400));
    // Select district
    const districtSelect = await page.$('select:has(option[value="Ahmedabad"])');
    if (districtSelect) {
        await page.select('select:has(option[value="Ahmedabad"])', "Ahmedabad");
    }
    await new Promise(r => setTimeout(r, 400));
    // Select city
    const citySelect = await page.$('select:has(option[value="Ahmedabad"])');
    if (citySelect) {
        await page.select('select:has(option[value="Ahmedabad"])', "Ahmedabad");
    }
    await page.type('input[placeholder="Pincode"], input[placeholder="6-digit Pincode"]', "380001", { delay: 20 });
    await page.type('input[type="password"]', "Password@123", { delay: 20 });
    await new Promise(r => setTimeout(r, 800));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.4_Registration_Input.png"), fullPage: false });
    console.log("✅ Saved Figure_4.4_Registration_Input.png");

    // -------------------------------------------------------------
    // FIGURE 4.5 — Login Input Screen
    // -------------------------------------------------------------
    console.log("\nCapturing Figure 4.5 — Login Input Screen...");
    await page.goto("http://localhost:5173/login", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 800));
    await page.type('input[type="email"]', "customer@shopkart.com", { delay: 20 });
    await page.type('input[type="password"]', "Password@123", { delay: 20 });
    await new Promise(r => setTimeout(r, 600));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.5_Login_Input.png"), fullPage: false });
    console.log("✅ Saved Figure_4.5_Login_Input.png");

    // -------------------------------------------------------------
    // FIGURE 4.6 — Checkout Input Screen
    // -------------------------------------------------------------
    console.log("\nCapturing Figure 4.6 — Checkout Input Screen...");
    await page.goto("http://localhost:5173/home", { waitUntil: "networkidle2" });
    await setupAuthAndStorage(false, true);
    await page.goto("http://localhost:5173/checkout", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.6_Checkout_Input.png"), fullPage: false });
    console.log("✅ Saved Figure_4.6_Checkout_Input.png");

    // -------------------------------------------------------------
    // FIGURE 4.7 — Product Listing Output Screen
    // -------------------------------------------------------------
    console.log("\nCapturing Figure 4.7 — Product Listing Output Screen...");
    await page.goto("http://localhost:5173/search", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.7_Product_Listing.png"), fullPage: false });
    console.log("✅ Saved Figure_4.7_Product_Listing.png");

    // -------------------------------------------------------------
    // FIGURE 4.8 — Product Details Output Screen
    // -------------------------------------------------------------
    console.log("\nCapturing Figure 4.8 — Product Details Output Screen...");
    await page.goto("http://localhost:5173/product/6ad87af58e9350cd35aa4286", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.8_Product_Details.png"), fullPage: false });
    console.log("✅ Saved Figure_4.8_Product_Details.png");

    // -------------------------------------------------------------
    // FIGURE 4.9 — Order Success Output Screen
    // -------------------------------------------------------------
    console.log("\nCapturing Figure 4.9 — Order Success Output Screen...");
    await setupAuthAndStorage(false, false);
    await page.goto("http://localhost:5173/order-success/SK2705759512", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.9_Order_Success.png"), fullPage: false });
    console.log("✅ Saved Figure_4.9_Order_Success.png");

    // -------------------------------------------------------------
    // FIGURE 4.10 — Order Tracking Output Screen
    // -------------------------------------------------------------
    console.log("\nCapturing Figure 4.10 — Order Tracking Output Screen...");
    await setupAuthAndStorage(false, false);
    await page.goto("http://localhost:5173/track-order/SK2705546170", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.10_Order_Tracking.png"), fullPage: false });
    console.log("✅ Saved Figure_4.10_Order_Tracking.png");

    // -------------------------------------------------------------
    // FIGURE 4.11 — PDF Tax Invoice
    // -------------------------------------------------------------
    console.log("\nCapturing Figure 4.11 — PDF Tax Invoice...");
    // Save copy of PDF invoice
    const sourcePdf = path.resolve(__dirname, "../invoices/ShopKart_Invoice_SK2705759512.pdf");
    const targetPdf = path.join(OUTPUT_DIR, "Figure_4.11_Generated_Invoice.pdf");
    if (fs.existsSync(sourcePdf)) {
        fs.copyFileSync(sourcePdf, targetPdf);
        console.log("Copied PDF invoice to:", targetPdf);
    }
    await page.goto("http://localhost:5000/api/orders/SK2705759512/invoice", { waitUntil: "networkidle0" });
    await new Promise(r => setTimeout(r, 2500));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.11_Tax_Invoice_PDF.png"), fullPage: false });
    console.log("✅ Saved Figure_4.11_Tax_Invoice_PDF.png");

    // -------------------------------------------------------------
    // FIGURE 4.12 — Administration Dashboard Output Screen
    // -------------------------------------------------------------
    console.log("\nCapturing Figure 4.12 — Administration Dashboard Output Screen...");
    await page.goto("http://localhost:5173/home", { waitUntil: "networkidle2" });
    await setupAuthAndStorage(true, false);
    await page.goto("http://localhost:5173/admin", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.12_Admin_Dashboard.png"), fullPage: false });
    console.log("✅ Saved Figure_4.12_Admin_Dashboard.png");

    // -------------------------------------------------------------
    // APPENDIX A.1 — Home Page
    // -------------------------------------------------------------
    console.log("\nCapturing Appendix A.1 — Home Page...");
    await setupAuthAndStorage(false, false);
    await page.goto("http://localhost:5173/home", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.1_Home_Page.png"), fullPage: false });
    console.log("✅ Saved Appendix_A.1_Home_Page.png");

    // -------------------------------------------------------------
    // APPENDIX A.2 — Search Results with Filters
    // -------------------------------------------------------------
    console.log("\nCapturing Appendix A.2 — Search Results with Filters...");
    await page.goto("http://localhost:5173/search?q=phone", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.2_Search_Results_Filters.png"), fullPage: false });
    console.log("✅ Saved Appendix_A.2_Search_Results_Filters.png");

    // -------------------------------------------------------------
    // APPENDIX A.3 — Cart Page with Order Summary
    // -------------------------------------------------------------
    console.log("\nCapturing Appendix A.3 — Cart Page with Order Summary...");
    await setupAuthAndStorage(false, true);
    await page.goto("http://localhost:5173/cart", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.3_Cart_Order_Summary.png"), fullPage: false });
    console.log("✅ Saved Appendix_A.3_Cart_Order_Summary.png");

    // -------------------------------------------------------------
    // APPENDIX A.4 — My Orders and Account Pages
    // -------------------------------------------------------------
    console.log("\nCapturing Appendix A.4 — My Orders and Account Pages...");
    await setupAuthAndStorage(false, false);
    // 01: Account Page
    await page.goto("http://localhost:5173/account", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.4_My_Orders_Account_01.png"), fullPage: false });

    // 02: My Orders Page
    await page.goto("http://localhost:5173/orders", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.4_My_Orders_Account_02.png"), fullPage: false });

    // Primary: My Orders Page
    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.4_My_Orders_Account_02.png"),
        path.join(OUTPUT_DIR, "Appendix_A.4_My_Orders_Account.png")
    );
    console.log("✅ Saved Appendix_A.4_My_Orders_Account.png (+ _01, _02)");

    // -------------------------------------------------------------
    // APPENDIX A.5 — Customer Notification and Support Chat
    // -------------------------------------------------------------
    console.log("\nCapturing Appendix A.5 — Customer Notification and Support Chat...");
    await setupAuthAndStorage(false, false);
    // 01: Notifications Page
    await page.goto("http://localhost:5173/notifications", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat_01.png"), fullPage: false });

    // 02: Support Chat Page
    await page.goto("http://localhost:5173/support", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat_02.png"), fullPage: false });

    // Primary: Support Chat Page
    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat_02.png"),
        path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat.png")
    );
    console.log("✅ Saved Appendix_A.5_Notifications_Support_Chat.png (+ _01, _02)");

    // -------------------------------------------------------------
    // APPENDIX A.6 — Admin Products and Inventory Pages
    // -------------------------------------------------------------
    console.log("\nCapturing Appendix A.6 — Admin Products and Inventory Pages...");
    await setupAuthAndStorage(true, false);
    // 01: Admin Products
    await page.goto("http://localhost:5173/admin/products", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.6_Admin_Products_Inventory_01.png"), fullPage: false });

    // 02: Admin Inventory
    await page.goto("http://localhost:5173/admin/inventory", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.6_Admin_Products_Inventory_02.png"), fullPage: false });

    // Primary: Admin Products
    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.6_Admin_Products_Inventory_01.png"),
        path.join(OUTPUT_DIR, "Appendix_A.6_Admin_Products_Inventory.png")
    );
    console.log("✅ Saved Appendix_A.6_Admin_Products_Inventory.png (+ _01, _02)");

    // -------------------------------------------------------------
    // APPENDIX A.7 — Admin Orders and Shipments Pages
    // -------------------------------------------------------------
    console.log("\nCapturing Appendix A.7 — Admin Orders and Shipments Pages...");
    await setupAuthAndStorage(true, false);
    // 01: Admin Orders
    await page.goto("http://localhost:5173/admin/orders", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.7_Admin_Orders_Shipments_01.png"), fullPage: false });

    // 02: Admin Shipments
    await page.goto("http://localhost:5173/admin/shipments", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.7_Admin_Orders_Shipments_02.png"), fullPage: false });

    // Primary: Admin Orders
    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.7_Admin_Orders_Shipments_01.png"),
        path.join(OUTPUT_DIR, "Appendix_A.7_Admin_Orders_Shipments.png")
    );
    console.log("✅ Saved Appendix_A.7_Admin_Orders_Shipments.png (+ _01, _02)");

    // -------------------------------------------------------------
    // APPENDIX A.8 — WhatsApp OTP and Order Confirmation Messages
    // -------------------------------------------------------------
    console.log("\nCapturing Appendix A.8 — WhatsApp OTP and Order Confirmation Messages...");
    await setupAuthAndStorage(true, false);
    // Open Admin Support where WhatsApp integration modal lives
    await page.goto("http://localhost:5173/admin/support", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));

    // Click WhatsApp assist button if available, or trigger modal
    const waTrigger = await page.$(".whatsapp-assist-btn, button:has-text('WhatsApp')");
    if (waTrigger) {
        await waTrigger.click();
        await new Promise(r => setTimeout(r, 600));
    } else {
        await page.evaluate(() => {
            // Find and click any thread or trigger WhatsApp modal
            const btns = Array.from(document.querySelectorAll("button"));
            const waBtn = btns.find(b => b.innerText.includes("WhatsApp"));
            if (waBtn) waBtn.click();
        });
        await new Promise(r => setTimeout(r, 600));
    }
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation_01.png"), fullPage: false });

    // Also capture Order Success with WhatsApp delivery status notice
    await setupAuthAndStorage(false, false);
    await page.goto("http://localhost:5173/order-success/SK2705759512", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1200));
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation_02.png"), fullPage: false });

    // Set Primary WhatsApp integration screenshot
    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation_01.png"),
        path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation.png")
    );
    console.log("✅ Saved Appendix_A.8_WhatsApp_OTP_Order_Confirmation.png (+ _01, _02)");

    await browser.close();
    await mongoose.disconnect();
    console.log("\n=================================================");
    console.log("  ALL SCREENSHOTS CAPTURED SUCCESSFULLY!         ");
    console.log("=================================================");
}

main().catch(err => {
    console.error("Fatal error:", err);
    process.exit(1);
});
