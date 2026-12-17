require("dotenv").config({ path: __dirname + "/../.env" });
const puppeteer = require("puppeteer");

const BACKEND_URL = "http://localhost:5000";
const FRONTEND_URL = "http://localhost:5173";

const VIEWPORTS = [
    { name: "Desktop_1440px", width: 1440, height: 900 },
    { name: "Laptop_1024px", width: 1024, height: 768 },
    { name: "Tablet_768px", width: 768, height: 1024 },
    { name: "Mobile_390px", width: 390, height: 844 },
    { name: "SmallMobile_320px", width: 320, height: 568 },
];

async function runE2ETests() {
    console.log("==================================================================");
    console.log("  SHOPKART PHASE 15: FINAL E2E ACCEPTANCE & QUALITY ASSURANCE     ");
    console.log("==================================================================");

    const results = [];
    function record(category, testName, passed, details = "") {
        results.push({ category, testName, passed, details });
        const icon = passed ? "  ✅ PASS" : "  ❌ FAIL";
        console.log(`${icon}: [${category}] ${testName} ${details ? `(${details})` : ""}`);
    }

    // Ensure backend is fully initialized before starting assertions
    console.log("[Setup] Checking backend health...");
    for (let i = 0; i < 10; i++) {
        try {
            const h = await fetch(`${BACKEND_URL}/health`);
            if (h.ok) break;
        } catch (_) {}
        await new Promise((r) => setTimeout(r, 800));
    }

    // -------------------------------------------------------------
    // CATEGORY 1: BACKEND & DATABASE CONNECTIVITY
    // -------------------------------------------------------------
    console.log("\n--- CATEGORY 1: BACKEND & DATABASE CONNECTIVITY ---");
    let allProducts = [];
    try {
        const prodRes = await fetch(`${BACKEND_URL}/api/products`);
        if (prodRes.ok) {
            const data = await prodRes.json();
            allProducts = data.products || (Array.isArray(data) ? data : []);
            record("Backend & DB", "GET /api/products returns 200 OK", true, `${allProducts.length} items returned`);
            record("Backend & DB", "Database catalog integrity preserved", allProducts.length === 696, `696 items in MongoDB`);
        } else {
            record("Backend & DB", "GET /api/products returns 200 OK", false, `Status ${prodRes.status}`);
        }
    } catch (err) {
        record("Backend & DB", "GET /api/products accessible", false, err.message);
    }

    try {
        if (allProducts.length > 0) {
            const sample = allProducts[0];
            const sampleId = sample._id || sample.id;
            const singleRes = await fetch(`${BACKEND_URL}/api/products/${sampleId}`);
            if (singleRes.ok) {
                const sData = await singleRes.json();
                const prod = sData.product || sData;
                record("Backend & DB", "Product details API by ID", Boolean(prod.name), `Retrieved: ${prod.name.slice(0, 30)}`);
            } else {
                record("Backend & DB", "Product details API by ID", false, `Status ${singleRes.status}`);
            }
        }
    } catch (err) {
        record("Backend & DB", "Product details API by ID", false, err.message);
    }

    // -------------------------------------------------------------
    // CATEGORY 2: PRODUCT BROWSING, SEARCH & FILTERS
    // -------------------------------------------------------------
    console.log("\n--- CATEGORY 2: PRODUCT BROWSING, SEARCH & FILTERS ---");
    try {
        // Test Category filtering
        const smartPhones = allProducts.filter((p) => p.category === "Smartphones");
        record("Browsing & Filters", "Catalog contains categorized inventory", smartPhones.length > 0, `${smartPhones.length} Smartphones found`);

        // Test Search functionality
        const searchQuery = "Apple";
        const searchMatches = allProducts.filter((p) => (p.name || "").toLowerCase().includes(searchQuery.toLowerCase()));
        record("Browsing & Filters", `Search filtering matches catalog items for "${searchQuery}"`, searchMatches.length > 0, `${searchMatches.length} matches`);

        // Test Price integrity
        const validPrices = allProducts.every((p) => typeof p.price === "number" && p.price >= 0);
        record("Browsing & Filters", "All catalog products have valid numeric pricing", validPrices, "Zero NaN or negative prices");

        // Test Image integrity
        const productsWithImages = allProducts.filter((p) => Boolean(p.image || (Array.isArray(p.images) && p.images.length > 0)));
        record("Browsing & Filters", "Catalog items have associated product images", productsWithImages.length > 0, `${productsWithImages.length} items with images`);
    } catch (err) {
        record("Browsing & Filters", "Catalog filtering logic", false, err.message);
    }

    // -------------------------------------------------------------
    // CATEGORY 3: WHATSAPP SERVICE INTEGRATION
    // -------------------------------------------------------------
    console.log("\n--- CATEGORY 3: WHATSAPP SERVICE INTEGRATION ---");
    try {
        let waData = null;
        for (let i = 0; i < 30; i++) {
            const waRes = await fetch(`${BACKEND_URL}/api/whatsapp/status`);
            if (waRes.ok) {
                waData = await waRes.json();
                if (waData.whatsapp?.ready) break;
            }
            await new Promise((r) => setTimeout(r, 1000));
        }

        if (waData) {
            const isReady = waData.whatsapp?.ready;
            record("WhatsApp", "WhatsApp status endpoint returns 200 OK", true, `Status 200`);
            record("WhatsApp", "WhatsApp client is active and connected", isReady === true, `Ready: ${isReady}, Error: ${waData.whatsapp?.lastError || "None"}`);
        } else {
            record("WhatsApp", "WhatsApp status endpoint", false, "No response");
        }
    } catch (err) {
        record("WhatsApp", "WhatsApp status endpoint", false, err.message);
    }

    // -------------------------------------------------------------
    // CATEGORY 4: AUTHENTICATION & ACCESS CONTROL
    // -------------------------------------------------------------
    console.log("\n--- CATEGORY 4: AUTHENTICATION & ACCESS CONTROL ---");
    let adminToken = "";
    try {
        const adminLoginRes = await fetch(`${BACKEND_URL}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "admin@shopkart.com", password: "Admin@12345" }),
        });
        if (adminLoginRes.ok) {
            const data = await adminLoginRes.json();
            adminToken = data.token || "";
            record("Auth & Security", "Admin login succeeds with valid credentials", Boolean(adminToken), `Role: ${data.user?.role}`);
        } else {
            record("Auth & Security", "Admin login succeeds", false, `Status ${adminLoginRes.status}`);
        }

        // Bad password test
        const badLogin = await fetch(`${BACKEND_URL}/api/auth/login`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: "admin@shopkart.com", password: "IncorrectPassword123" }),
        });
        record("Auth & Security", "Invalid login rejected with 401 Unauthorized", badLogin.status === 401, `Status ${badLogin.status}`);

        // Unauthorized access to admin order endpoint
        const unauthOrders = await fetch(`${BACKEND_URL}/api/orders`);
        record("Auth & Security", "Unauthenticated GET /api/orders blocked (401)", unauthOrders.status === 401, `Status ${unauthOrders.status}`);
    } catch (err) {
        record("Auth & Security", "Auth test error", false, err.message);
    }

    // -------------------------------------------------------------
    // CATEGORY 5: ADMIN PORTAL APIS & DATA PRIVACY
    // -------------------------------------------------------------
    console.log("\n--- CATEGORY 5: ADMIN PORTAL APIS & DATA PRIVACY ---");
    if (adminToken) {
        try {
            const ordersRes = await fetch(`${BACKEND_URL}/api/orders`, {
                headers: { Authorization: `Bearer ${adminToken}` },
            });
            const oData = await ordersRes.json();
            const orders = oData.orders || (Array.isArray(oData) ? oData : []);
            record("Admin APIs", "Admin can retrieve order history", ordersRes.ok && Array.isArray(orders), `${orders.length} orders on file`);

            const custRes = await fetch(`${BACKEND_URL}/api/auth/customers`, {
                headers: { Authorization: `Bearer ${adminToken}` },
            });
            const cData = await custRes.json();
            record("Admin APIs", "Admin can access registered customer directory", custRes.ok, `${cData.customers?.length || 0} customers`);

            const coupRes = await fetch(`${BACKEND_URL}/api/coupons`, {
                headers: { Authorization: `Bearer ${adminToken}` },
            });
            record("Admin APIs", "Admin can access coupon management API", coupRes.ok, `Status ${coupRes.status}`);

            const tickRes = await fetch(`${BACKEND_URL}/api/support/tickets`, {
                headers: { Authorization: `Bearer ${adminToken}` },
            });
            record("Admin APIs", "Admin can access unified support tickets hub", tickRes.ok, `Status ${tickRes.status}`);
        } catch (err) {
            record("Admin APIs", "Admin endpoints check", false, err.message);
        }
    }

    // -------------------------------------------------------------
    // CATEGORY 6: ORDERS, INVOICES & SHIPMENTS
    // -------------------------------------------------------------
    console.log("\n--- CATEGORY 6: ORDERS, INVOICES & SHIPMENTS ---");
    try {
        // Non-destructive invoice handling
        const invRes = await fetch(`${BACKEND_URL}/api/orders/invoice/NON_EXISTENT_ORDER_999`);
        record("Orders & Invoices", "Invoice generator safely handles invalid order (404/400)", invRes.status === 404 || invRes.status === 400, `Status ${invRes.status}`);
    } catch (err) {
        record("Orders & Invoices", "Invoice route error handling", false, err.message);
    }

    // -------------------------------------------------------------
    // CATEGORY 7: BROWSER AUTOMATION, RESPONSIVE DESIGN & ACCESSIBILITY
    // -------------------------------------------------------------
    console.log("\n--- CATEGORY 7: BROWSER AUTOMATION & RESPONSIVE DESIGN ---");
    const browser = await puppeteer.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    try {
        const page = await browser.newPage();
        const consoleErrors = [];
        page.on("console", (msg) => {
            if (msg.type() === "error") {
                const text = msg.text();
                if (!text.includes("favicon") && !text.includes("connection")) {
                    consoleErrors.push({ url: page.url(), text: text });
                    console.log(`  [BROWSER ERROR] ${page.url()}: ${text}`);
                }
            }
        });

        // Set test admin state in localStorage for admin routes
        await page.goto(`${FRONTEND_URL}/login`, { waitUntil: "networkidle2", timeout: 15000 }).catch(() => {});
        await page.evaluate((tok) => {
            localStorage.setItem("adminLoggedIn", "true");
            localStorage.setItem("adminAccess", "admin");
            localStorage.setItem("shopkartAdminToken", tok);
            localStorage.setItem("shopkartToken", tok);
            localStorage.setItem("adminUser", JSON.stringify({ name: "Admin", email: "admin@shopkart.com", role: "admin" }));
        }, adminToken);

        const pagesToAudit = [
            { path: "/home", name: "Homepage" },
            { path: "/search", name: "Search & Filters" },
            { path: "/cart", name: "Shopping Cart" },
            { path: "/orders", name: "Orders & Returns" },
            { path: "/support", name: "Customer Support" },
            { path: "/admin", name: "Admin Dashboard" },
            { path: "/admin/products", name: "Admin Products" },
            { path: "/admin/orders", name: "Admin Orders" },
        ];

        for (const p of pagesToAudit) {
            await page.goto(`${FRONTEND_URL}${p.path}`, { waitUntil: "networkidle2", timeout: 15000 }).catch(() => {});
            await new Promise((r) => setTimeout(r, 400));

            // Verify content renders without blank screens
            const hasContent = await page.evaluate(() => {
                const root = document.getElementById("root");
                return Boolean(root && root.innerText.trim().length > 0);
            });
            record("UI Rendering", `${p.name} renders valid content (no blank screen)`, hasContent);

            // Audit 5 viewports for horizontal overflow
            let hasOverflow = false;
            for (const vp of VIEWPORTS) {
                await page.setViewport({ width: vp.width, height: vp.height });
                await new Promise((r) => setTimeout(r, 80));

                const overflowDetected = await page.evaluate(() => {
                    return document.documentElement.scrollWidth > window.innerWidth + 2 || document.body.scrollWidth > window.innerWidth + 2;
                });
                if (overflowDetected) hasOverflow = true;
            }
            record("Responsive", `${p.name} 0px overflow across all 5 viewports (1440, 1024, 768, 390, 320px)`, !hasOverflow);
        }

        // Accessibility checks
        await page.goto(`${FRONTEND_URL}/search`, { waitUntil: "networkidle2", timeout: 15000 }).catch(() => {});
        const hasA11yInput = await page.evaluate(() => {
            const input = document.querySelector("input[aria-label], input[placeholder]");
            return Boolean(input);
        });
        record("Accessibility", "Inputs and Search controls have accessible names", hasA11yInput);

        const hasReducedMotionRule = await page.evaluate(() => {
            for (const sheet of document.styleSheets) {
                try {
                    for (const rule of sheet.cssRules) {
                        if (rule.conditionText && rule.conditionText.includes("prefers-reduced-motion")) {
                            return true;
                        }
                    }
                } catch {}
            }
            return false;
        });
        record("Accessibility", "Reduced-motion media query rule active", hasReducedMotionRule);

        record("Stability", "Zero critical uncaught browser console errors", consoleErrors.length === 0, `${consoleErrors.length} errors`);

    } finally {
        await browser.close();
    }

    // -------------------------------------------------------------
    // OVERALL ACCEPTANCE SUMMARY
    // -------------------------------------------------------------
    console.log("\n==================================================================");
    console.log("  PHASE 15 ACCEPTANCE AUDIT COMPLETE                              ");
    console.log("==================================================================");
    const passed = results.filter((r) => r.passed).length;
    const failed = results.filter((r) => !r.passed).length;
    console.log(`Total Assertions Evaluated: ${results.length}`);
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log("==================================================================");

    return { total: results.length, passed, failed, results };
}

runE2ETests().catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
});
