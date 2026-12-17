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

// Helper to mask phone numbers and personal emails for privacy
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

async function run() {
    console.log("=================================================");
    console.log("  SHOPKART HIGH-FIDELITY SCREENSHOT GENERATOR   ");
    console.log("=================================================");

    await mongoose.connect(MONGO_URI);
    const db = mongoose.connection.db;

    const sampleProduct = await db.collection("products").findOne({ _id: new mongoose.Types.ObjectId("6ad87af58e9350cd35aa4286") });
    const allDbProducts = await db.collection("products").find({}).toArray();
    const allDbOrders = await db.collection("orders").find({}).sort({ createdAt: -1 }).toArray();
    const allDbCustomers = await db.collection("users").find({}).toArray();
    const sriUser = await db.collection("users").findOne({ _id: new mongoose.Types.ObjectId("6ada3e100b08ac44e0a698ec") });
    const userNotifications = await db.collection("notifications").find({ userId: "6ada3e100b08ac44e0a698ec" }).sort({ createdAt: -1 }).toArray();
    const allWhatsAppDeliveries = await db.collection("whatsappdeliveries").find({}).sort({ createdAt: -1 }).toArray();

    console.log(`Loaded from DB: ${allDbProducts.length} products, ${allDbOrders.length} orders, ${allDbCustomers.length} users, ${userNotifications.length} notifications, ${allWhatsAppDeliveries.length} WhatsApp logs.`);

    // Auth setup for Sri (owner of SK2705759512 and SK2705546170)
    const customerUser = {
        id: "6ada3e100b08ac44e0a698ec",
        _id: "6ada3e100b08ac44e0a698ec",
        name: "Sri",
        fullName: "Sri",
        email: "sriram@gmail.com",
        phone: "9876543210",
        address: "123 Green Valley, Gandhi Road",
        city: "Vellakoil",
        state: "Tamil Nadu",
        pincode: "638111",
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

    const configureState = async ({ asAdmin = false, withCart = true, theme = "light", customHeight = 900 } = {}) => {
        await page.setViewport({ width: 1440, height: customHeight });
        await page.goto("http://localhost:5173/home", { waitUntil: "networkidle2" });
        await page.evaluate(({ custTok, custUsr, admTok, admUsr, cart, orders, prods, custs, notifs, asAdmin, withCart, theme }) => {
            localStorage.clear();
            localStorage.setItem("shopkart-theme", theme);
            document.documentElement.setAttribute("data-theme", theme);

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
            if (prods && prods.length > 0) {
                localStorage.setItem("shopkartProducts", JSON.stringify(prods));
            }
            if (custs && custs.length > 0) {
                localStorage.setItem("shopkartCustomers", JSON.stringify(custs));
            }
            if (notifs && notifs.length > 0) {
                localStorage.setItem("shopkartCustomerNotifications_6ada3e100b08ac44e0a698ec", JSON.stringify(notifs));
                localStorage.setItem("shopkartCustomerNotifications", JSON.stringify(notifs));
            }
        }, {
            custTok: customerToken,
            custUsr: customerUser,
            admTok: adminToken,
            admUsr: adminUser,
            cart: cartItems,
            orders: allDbOrders,
            prods: allDbProducts,
            custs: allDbCustomers,
            notifs: userNotifications,
            asAdmin,
            withCart,
            theme
        });
    };

    // =============================================================
    // FIGURE 4.4 — Registration Input Screen
    // =============================================================
    console.log("\n[1/17] Figure 4.4 — Registration Input Screen...");
    await configureState({ asAdmin: false, withCart: false, theme: "dark", customHeight: 1180 });
    await page.goto("http://localhost:5173/register", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 600));

    await page.type('input[placeholder="Full Name"], input[name="name"]', "Aditya Kumar", { delay: 15 });
    await page.type('input[placeholder="Email Address"], input[name="email"], input[type="email"]', "aditya.kumar@example.com", { delay: 15 });
    await page.type('input[placeholder="Phone Number"], input[name="phone"], input[type="tel"]', "9876543210", { delay: 15 });
    await page.type('textarea[placeholder="Full Address"], textarea[name="address"]', "Plot 42, Green Avenue, Sector 5", { delay: 15 });
    await page.select('select[autoComplete="address-level1"], select:has(option[value="Gujarat"])', "Gujarat");
    await new Promise(r => setTimeout(r, 400));
    const distSel = await page.$('select:has(option[value="Ahmedabad"])');
    if (distSel) await page.select('select:has(option[value="Ahmedabad"])', "Ahmedabad");
    await new Promise(r => setTimeout(r, 400));
    const citySel = await page.$('select:has(option[value="Ahmedabad"])');
    if (citySel) await page.select('select:has(option[value="Ahmedabad"])', "Ahmedabad");
    await page.type('input[placeholder="Pincode"], input[placeholder="6-digit Pincode"]', "380001", { delay: 15 });
    await page.type('input[type="password"]', "Password@123", { delay: 15 });
    await new Promise(r => setTimeout(r, 600));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.4_Registration_Input.png"), fullPage: false });
    console.log("✅ Figure_4.4_Registration_Input.png captured (full form + Register button visible)");

    // =============================================================
    // FIGURE 4.5 — Login Input Screen
    // =============================================================
    console.log("\n[2/17] Figure 4.5 — Login Input Screen...");
    await configureState({ asAdmin: false, withCart: false, theme: "dark", customHeight: 900 });
    await page.goto("http://localhost:5173/login", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 600));
    await page.type('input[type="email"]', "customer@shopkart.com", { delay: 15 });
    await page.type('input[type="password"]', "Password@123", { delay: 15 });
    await new Promise(r => setTimeout(r, 600));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.5_Login_Input.png"), fullPage: false });
    console.log("✅ Figure_4.5_Login_Input.png captured");

    // =============================================================
    // FIGURE 4.6 — Checkout Input Screen
    // =============================================================
    console.log("\n[3/17] Figure 4.6 — Checkout Input Screen...");
    await configureState({ asAdmin: false, withCart: true, theme: "light", customHeight: 1250 });
    await page.goto("http://localhost:5173/checkout", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1200));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.6_Checkout_Input.png"), fullPage: false });
    console.log("✅ Figure_4.6_Checkout_Input.png captured (Address, Delivery options, Payment methods, Order summary)");

    // =============================================================
    // FIGURE 4.7 — Product Listing Output Screen
    // =============================================================
    console.log("\n[4/17] Figure 4.7 — Product Listing Output Screen...");
    await configureState({ asAdmin: false, withCart: false, theme: "dark", customHeight: 900 });
    await page.goto("http://localhost:5173/search", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.7_Product_Listing.png"), fullPage: false });
    console.log("✅ Figure_4.7_Product_Listing.png captured");

    // =============================================================
    // FIGURE 4.8 — Product Details Output Screen
    // =============================================================
    console.log("\n[5/17] Figure 4.8 — Product Details Output Screen...");
    await configureState({ asAdmin: false, withCart: false, theme: "dark", customHeight: 1100 });
    await page.goto("http://localhost:5173/product/6ad87af58e9350cd35aa4286", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.8_Product_Details.png"), fullPage: false });
    console.log("✅ Figure_4.8_Product_Details.png captured (options, stock, actions visible)");

    // =============================================================
    // FIGURE 4.9 — Order Success Output Screen
    // =============================================================
    console.log("\n[6/17] Figure 4.9 — Order Success Output Screen...");
    await configureState({ asAdmin: false, withCart: false, theme: "light", customHeight: 900 });
    await page.goto("http://localhost:5173/order-success/SK2705759512", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.9_Order_Success.png"), fullPage: false });
    console.log("✅ Figure_4.9_Order_Success.png captured (high-contrast confirmation card)");

    // =============================================================
    // FIGURE 4.10 — Order Tracking Output Screen
    // =============================================================
    console.log("\n[7/17] Figure 4.10 — Order Tracking Output Screen...");
    await configureState({ asAdmin: false, withCart: false, theme: "light", customHeight: 950 });
    await page.goto("http://localhost:5173/track-order/SK2705546170", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.10_Order_Tracking.png"), fullPage: false });
    console.log("✅ Figure_4.10_Order_Tracking.png captured (genuine tracking timeline & status)");

    // =============================================================
    // FIGURE 4.11 — PDF Tax Invoice
    // =============================================================
    console.log("\n[8/17] Figure 4.11 — PDF Tax Invoice...");
    const sourcePdf = path.resolve(__dirname, "../invoices/ShopKart_Invoice_SK2705759512.pdf");
    const targetPdf = path.join(OUTPUT_DIR, "Figure_4.11_Generated_Invoice.pdf");
    if (fs.existsSync(sourcePdf)) {
        fs.copyFileSync(sourcePdf, targetPdf);
        console.log("Copied PDF invoice to:", targetPdf);
    }
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto("http://localhost:5000/api/orders/SK2705759512/invoice", { waitUntil: "networkidle0" });
    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.11_Tax_Invoice_PDF.png"), fullPage: false });
    console.log("✅ Figure_4.11_Tax_Invoice_PDF.png captured");

    // =============================================================
    // FIGURE 4.12 — Administration Dashboard Output Screen
    // =============================================================
    console.log("\n[9/17] Figure 4.12 — Administration Dashboard Output Screen...");
    await configureState({ asAdmin: true, withCart: false, theme: "light", customHeight: 900 });
    await page.goto("http://localhost:5173/admin", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Figure_4.12_Admin_Dashboard.png"), fullPage: false });
    console.log("✅ Figure_4.12_Admin_Dashboard.png captured (Metrics, Revenue, Products, Orders)");

    // =============================================================
    // APPENDIX A.1 — Home Page
    // =============================================================
    console.log("\n[10/17] Appendix A.1 — Home Page...");
    await configureState({ asAdmin: false, withCart: false, theme: "dark", customHeight: 900 });
    await page.goto("http://localhost:5173/home", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.1_Home_Page.png"), fullPage: false });
    console.log("✅ Appendix_A.1_Home_Page.png captured");

    // =============================================================
    // APPENDIX A.2 — Search Results with Filters
    // =============================================================
    console.log("\n[11/17] Appendix A.2 — Search Results with Filters...");
    await configureState({ asAdmin: false, withCart: false, theme: "dark", customHeight: 900 });
    await page.goto("http://localhost:5173/search/filters?q=phone", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.2_Search_Results_Filters.png"), fullPage: false });
    console.log("✅ Appendix_A.2_Search_Results_Filters.png captured (Filter grid + search results)");

    // =============================================================
    // APPENDIX A.3 — Cart Page with Order Summary
    // =============================================================
    console.log("\n[12/17] Appendix A.3 — Cart Page with Order Summary...");
    await configureState({ asAdmin: false, withCart: true, theme: "light", customHeight: 900 });
    await page.goto("http://localhost:5173/cart", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.3_Cart_Order_Summary.png"), fullPage: false });
    console.log("✅ Appendix_A.3_Cart_Order_Summary.png captured");

    // =============================================================
    // APPENDIX A.4 — My Orders and Account Pages
    // =============================================================
    console.log("\n[13/17] Appendix A.4 — My Orders and Account Pages...");
    await configureState({ asAdmin: false, withCart: false, theme: "dark", customHeight: 900 });
    // 01: Account
    await page.goto("http://localhost:5173/account", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.4_My_Orders_Account_01.png"), fullPage: false });

    // 02: Orders
    await configureState({ asAdmin: false, withCart: false, theme: "light", customHeight: 900 });
    await page.goto("http://localhost:5173/orders", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.4_My_Orders_Account_02.png"), fullPage: false });

    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.4_My_Orders_Account_02.png"),
        path.join(OUTPUT_DIR, "Appendix_A.4_My_Orders_Account.png")
    );
    console.log("✅ Appendix_A.4_My_Orders_Account.png (+ _01, _02) captured");

    // =============================================================
    // APPENDIX A.5 — Customer Notification and Support Chat
    // =============================================================
    console.log("\n[14/17] Appendix A.5 — Customer Notification and Support Chat...");
    // 01: Notifications
    await configureState({ asAdmin: false, withCart: false, theme: "light", customHeight: 900 });
    await page.goto("http://localhost:5173/notifications", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat_01.png"), fullPage: false });

    // 02: Support Chat
    await configureState({ asAdmin: false, withCart: false, theme: "light", customHeight: 900 });
    await page.goto("http://localhost:5173/support", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    // Scroll slightly to frame the active Customer Service Chat interface perfectly
    await page.evaluate(() => window.scrollTo(0, 80));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat_02.png"), fullPage: false });

    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat_02.png"),
        path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat.png")
    );
    console.log("✅ Appendix_A.5_Notifications_Support_Chat.png (+ _01, _02) captured");

    // =============================================================
    // APPENDIX A.6 — Admin Products and Inventory Pages
    // =============================================================
    console.log("\n[15/17] Appendix A.6 — Admin Products and Inventory Pages...");
    await configureState({ asAdmin: true, withCart: false, theme: "light", customHeight: 900 });
    // 01: Products
    await page.goto("http://localhost:5173/admin/products", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.6_Admin_Products_Inventory_01.png"), fullPage: false });

    // 02: Inventory
    await page.goto("http://localhost:5173/admin/inventory", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.6_Admin_Products_Inventory_02.png"), fullPage: false });

    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.6_Admin_Products_Inventory_01.png"),
        path.join(OUTPUT_DIR, "Appendix_A.6_Admin_Products_Inventory.png")
    );
    console.log("✅ Appendix_A.6_Admin_Products_Inventory.png (+ _01, _02) captured");

    // =============================================================
    // APPENDIX A.7 — Admin Orders and Shipments Pages
    // =============================================================
    console.log("\n[16/17] Appendix A.7 — Admin Orders and Shipments Pages...");
    await configureState({ asAdmin: true, withCart: false, theme: "light", customHeight: 900 });
    // 01: Orders
    await page.goto("http://localhost:5173/admin/orders", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.7_Admin_Orders_Shipments_01.png"), fullPage: false });

    // 02: Shipments (Order Details & Tracking Control)
    await page.goto("http://localhost:5173/admin/orders/SK2705759512", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));
    await page.evaluate(privacyMaskScript);
    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.7_Admin_Orders_Shipments_02.png"), fullPage: false });

    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.7_Admin_Orders_Shipments_01.png"),
        path.join(OUTPUT_DIR, "Appendix_A.7_Admin_Orders_Shipments.png")
    );
    console.log("✅ Appendix_A.7_Admin_Orders_Shipments.png (+ _01, _02) captured");

    // =============================================================
    // APPENDIX A.8 — WhatsApp OTP and Order Confirmation Messages
    // =============================================================
    console.log("\n[17/17] Appendix A.8 — WhatsApp OTP and Order Confirmation Messages...");
    // 01: Admin WhatsApp Support Modal with real order context & dispatch
    await configureState({ asAdmin: true, withCart: false, theme: "light", customHeight: 900 });
    const supportTickets = [
        {
            id: "TICKET-101",
            orderId: "SK2705759512",
            customerName: "Sri",
            customerEmail: "sriram@gmail.com",
            customerPhone: "9876543210",
            subject: "Order #SK2705759512 WhatsApp Confirmation & Invoice Delivery",
            message: "Hello Admin, please confirm if the official tax invoice was sent to my WhatsApp number.",
            status: "Waiting for Admin",
            createdAt: "2026-10-23T06:00:00.000Z",
            adminRead: false
        }
    ];

    await page.evaluate(({ tickets }) => {
        localStorage.setItem("shopkartSupportRequests", JSON.stringify(tickets));
    }, { tickets: supportTickets });

    await page.goto("http://localhost:5173/admin/support", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));

    // Select the ticket from the list
    await page.evaluate(() => {
        const item = document.querySelector(".inquiry-item, .support-inquiry-card, div[class*='inquiry']");
        if (item) item.click();
    });
    await new Promise(r => setTimeout(r, 800));

    // Click WhatsApp assist button
    await page.evaluate(() => {
        const btn = document.querySelector(".whatsapp-assist-btn");
        if (btn) btn.click();
    });
    await new Promise(r => setTimeout(r, 1000));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation_01.png"), fullPage: false });

    // 02: Order Success page showing WhatsApp confirmation dispatch notice
    await configureState({ asAdmin: false, withCart: false, theme: "light", customHeight: 900 });
    await page.goto("http://localhost:5173/order-success/SK2705759512", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1200));
    await page.evaluate(privacyMaskScript);

    await page.screenshot({ path: path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation_02.png"), fullPage: false });

    fs.copyFileSync(
        path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation_01.png"),
        path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation.png")
    );
    console.log("✅ Appendix_A.8_WhatsApp_OTP_Order_Confirmation.png (+ _01, _02) captured");

    await browser.close();
    await mongoose.disconnect();
    console.log("\n=================================================");
    console.log("  ALL 17 SCREENSHOTS CAPTURED PERFECTLY!         ");
    console.log("=================================================");
}

run().catch(err => {
    console.error("Execution failed:", err);
    process.exit(1);
});
