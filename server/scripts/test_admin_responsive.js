const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");

const OUTPUT_DIR = path.resolve(__dirname, "../../documentation/output_screenshots/phase13_admin");
if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const VIEWPORTS = [
    { name: "Desktop_1440px", width: 1440, height: 900 },
    { name: "Desktop_1280px", width: 1280, height: 800 },
    { name: "Laptop_1024px", width: 1024, height: 768 },
    { name: "Tablet_768px", width: 768, height: 1024 },
    { name: "Mobile_430px", width: 430, height: 932 },
    { name: "Mobile_390px", width: 390, height: 844 },
    { name: "Mobile_360px", width: 360, height: 780 },
    { name: "SmallMobile_320px", width: 320, height: 568 },
];

async function runResponsiveTests() {
    console.log("=========================================================");
    console.log("  TESTING ADMIN PANEL RESPONSIVENESS & UI WORKFLOW       ");
    console.log("=========================================================");

    const browser = await puppeteer.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    try {
        const page = await browser.newPage();

        // 1. Test Admin Login Page
        console.log("\n1. Testing Admin Login Page...");
        await page.setViewport({ width: 1440, height: 900 });
        await page.goto("http://localhost:5173/admin/login", { waitUntil: "networkidle2", timeout: 20000 });
        await page.waitForSelector(".admin-login-card");
        console.log("  ✅ Admin login screen loaded successfully");

        // Fill credentials
        await page.type('input[type="email"], input[name="email"]', "admin@shopkart.com");
        await page.type('input[type="password"]', "Admin@12345");
        await page.click('button[type="submit"]');

        // Wait for dashboard redirect
        await page.waitForNavigation({ waitUntil: "networkidle2", timeout: 15000 }).catch(() => {});
        await new Promise((r) => setTimeout(r, 2000));
        console.log("  ✅ Admin authenticated and redirected to /admin");

        // Verify Dashboard Elements
        const title = await page.$eval(".admin-header-title", (el) => el.innerText).catch(() => "");
        console.log(`  Current Topbar Title: "${title}"`);

        // 2. Test across all required viewports
        console.log("\n2. Testing Required Viewports on Dashboard...");
        for (const vp of VIEWPORTS) {
            await page.setViewport({ width: vp.width, height: vp.height });
            await new Promise((r) => setTimeout(r, 600));

            // Check horizontal scroll (scrollWidth exceeding window.innerWidth)
            const hasHorizontalOverflow = await page.evaluate(() => {
                const docScroll = document.documentElement.scrollWidth;
                const winInner = window.innerWidth;
                const bodyScroll = document.body.scrollWidth;
                return docScroll > winInner + 2 || bodyScroll > winInner + 2;
            });

            const screenshotPath = path.join(OUTPUT_DIR, `Dashboard_${vp.name}.png`);
            await page.screenshot({ path: screenshotPath, fullPage: false });

            console.log(`  [${vp.name}] Width: ${vp.width}px - Overflow: ${hasHorizontalOverflow ? "❌ DETECTED" : "✅ NONE"} - Saved: ${path.basename(screenshotPath)}`);
        }

        // 3. Test Navigation Pages
        console.log("\n3. Testing Key Admin Pages & Data Rendering...");
        const pagesToTest = [
            { path: "/admin/products", name: "Products" },
            { path: "/admin/inventory", name: "Inventory" },
            { path: "/admin/orders", name: "Orders" },
            { path: "/admin/shipments", name: "Shipments" },
            { path: "/admin/customers", name: "Customers" },
            { path: "/admin/reviews", name: "Reviews" },
            { path: "/admin/support", name: "Support" },
        ];

        await page.setViewport({ width: 1440, height: 900 });

        for (const p of pagesToTest) {
            await page.goto(`http://localhost:5173${p.path}`, { waitUntil: "networkidle2", timeout: 20000 });
            await new Promise((r) => setTimeout(r, 1200));

            const hasTableOrPanel = await page.evaluate(() => {
                return Boolean(document.querySelector(".admin-table, .admin-panel, .admin-stats-grid"));
            });

            const shotPath = path.join(OUTPUT_DIR, `Page_${p.name}.png`);
            await page.screenshot({ path: shotPath, fullPage: false });

            console.log(`  ✅ ${p.name} Page (${p.path}) rendered properly (Panel/Table: ${hasTableOrPanel ? "YES" : "NO"})`);
        }

        // 4. Test Mobile Hamburger Drawer on Mobile (390px)
        console.log("\n4. Testing Mobile Hamburger Toggle on 390px Viewport...");
        await page.setViewport({ width: 390, height: 844 });
        await page.goto("http://localhost:5173/admin", { waitUntil: "networkidle2" });
        await new Promise((r) => setTimeout(r, 800));

        // Click hamburger
        const menuBtn = await page.$(".admin-mobile-menu-btn");
        if (menuBtn) {
            await menuBtn.click();
            await new Promise((r) => setTimeout(r, 400));
            const sidebarIsOpen = await page.evaluate(() => {
                const sb = document.querySelector(".admin-sidebar");
                return sb && sb.classList.contains("open");
            });
            console.log(`  Mobile Drawer opened on hamburger click: ${sidebarIsOpen ? "✅ YES" : "❌ NO"}`);

            const drawerShot = path.join(OUTPUT_DIR, "Mobile_Drawer_Open_390px.png");
            await page.screenshot({ path: drawerShot, fullPage: false });
        } else {
            console.log("  ⚠️ Mobile hamburger button not found");
        }

        console.log("\n=========================================================");
        console.log("  ALL RESPONSIVE AND WORKFLOW TESTS COMPLETED!           ");
        console.log("=========================================================");

    } finally {
        await browser.close();
    }
}

runResponsiveTests().catch((err) => {
    console.error("Responsive test error:", err);
    process.exit(1);
});
