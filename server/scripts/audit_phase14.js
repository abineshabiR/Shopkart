const puppeteer = require("puppeteer");

const VIEWPORTS = [
    { name: "Desktop_1440px", width: 1440, height: 900 },
    { name: "Laptop_1024px", width: 1024, height: 768 },
    { name: "Tablet_768px", width: 768, height: 1024 },
    { name: "Mobile_390px", width: 390, height: 844 },
    { name: "SmallMobile_320px", width: 320, height: 568 },
];

const CUSTOMER_ROUTES = [
    { path: "/home", name: "Home" },
    { path: "/login", name: "Login" },
    { path: "/register", name: "Register" },
    { path: "/search", name: "Search" },
    { path: "/cart", name: "Cart" },
    { path: "/checkout", name: "Checkout" },
    { path: "/payment", name: "Payment" },
    { path: "/orders", name: "Orders" },
    { path: "/support", name: "Support" },
    { path: "/account", name: "Account" },
    { path: "/notifications", name: "Notifications" }
];

const ADMIN_ROUTES = [
    { path: "/admin", name: "Admin_Dashboard" },
    { path: "/admin/products", name: "Admin_Products" },
    { path: "/admin/inventory", name: "Admin_Inventory" },
    { path: "/admin/orders", name: "Admin_Orders" },
    { path: "/admin/shipments", name: "Admin_Shipments" },
    { path: "/admin/customers", name: "Admin_Customers" },
    { path: "/admin/support", name: "Admin_Support" },
    { path: "/admin/payments", name: "Admin_Payments" },
    { path: "/admin/reviews", name: "Admin_Reviews" },
    { path: "/admin/coupons", name: "Admin_Coupons" },
    { path: "/admin/reports", name: "Admin_Reports" },
    { path: "/admin/settings", name: "Admin_Settings" }
];

async function runAudit() {
    console.log("==================================================================");
    console.log("  SHOPKART PHASE 14: FULL RESPONSIVE & ACCESSIBILITY AUDIT        ");
    console.log("==================================================================");

    const browser = await puppeteer.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
    });

    const results = {
        overflows: [],
        accessibilityIssues: [],
        consoleErrors: [],
    };

    try {
        const page = await browser.newPage();

        page.on("console", (msg) => {
            if (msg.type() === "error") {
                const text = msg.text();
                // Filter benign extension/network noise
                if (!text.includes("favicon") && !text.includes("connection")) {
                    results.consoleErrors.push({ location: page.url(), text: text.slice(0, 150) });
                }
            }
        });

        // First authenticate as admin in localStorage so admin pages can be tested
        console.log("\n[Setup] Authenticating test session...");
        await page.goto("http://localhost:5173/admin/login", { waitUntil: "networkidle2" });
        await page.evaluate(() => {
            localStorage.setItem("adminLoggedIn", "true");
            localStorage.setItem("adminAccess", "admin");
            localStorage.setItem("adminUser", JSON.stringify({ name: "Admin", email: "admin@shopkart.com", role: "admin" }));
        });

        // 1. Audit Customer Routes
        console.log("\n--- AUDITING CUSTOMER STOREFRONT & SHOPPING FLOW ---");
        for (const route of CUSTOMER_ROUTES) {
            console.log(`\nInspecting route: ${route.name} (${route.path})`);
            await page.goto(`http://localhost:5173${route.path}`, { waitUntil: "networkidle2", timeout: 25000 }).catch(() => {});
            await new Promise((r) => setTimeout(r, 600));

            // Check A11y (Form labels, button names, image alt)
            const a11y = await page.evaluate(() => {
                const unlabelledButtons = [];
                document.querySelectorAll("button").forEach((b) => {
                    const text = (b.innerText || b.getAttribute("aria-label") || b.getAttribute("title") || "").trim();
                    if (!text) {
                        unlabelledButtons.push({ tag: b.tagName, className: b.className, html: b.outerHTML.slice(0, 80) });
                    }
                });

                const unlabelledInputs = [];
                document.querySelectorAll("input:not([type='hidden']), select, textarea").forEach((inp) => {
                    const id = inp.id;
                    const hasLabel = id ? Boolean(document.querySelector(`label[for="${id}"]`)) : false;
                    const hasAria = inp.getAttribute("aria-label") || inp.getAttribute("aria-labelledby") || inp.getAttribute("placeholder");
                    if (!hasLabel && !hasAria) {
                        unlabelledInputs.push({ name: inp.name || inp.id, type: inp.type, className: inp.className });
                    }
                });

                const missingAltImages = [];
                document.querySelectorAll("img").forEach((img) => {
                    if (img.getAttribute("alt") === null) {
                        missingAltImages.push({ src: (img.src || "").slice(-40), className: img.className });
                    }
                });

                return { unlabelledButtons, unlabelledInputs, missingAltImages };
            });

            if (a11y.unlabelledButtons.length > 0) {
                results.accessibilityIssues.push({ route: route.path, type: "Unlabelled Buttons", count: a11y.unlabelledButtons.length, sample: a11y.unlabelledButtons[0] });
            }
            if (a11y.unlabelledInputs.length > 0) {
                results.accessibilityIssues.push({ route: route.path, type: "Unlabelled Inputs", count: a11y.unlabelledInputs.length, sample: a11y.unlabelledInputs[0] });
            }
            if (a11y.missingAltImages.length > 0) {
                results.accessibilityIssues.push({ route: route.path, type: "Missing img alt", count: a11y.missingAltImages.length, sample: a11y.missingAltImages[0] });
            }

            // Test viewports for overflow
            for (const vp of VIEWPORTS) {
                await page.setViewport({ width: vp.width, height: vp.height });
                await new Promise((r) => setTimeout(r, 200));

                const overflow = await page.evaluate(() => {
                    const docWidth = document.documentElement.clientWidth;
                    const scrollWidth = document.documentElement.scrollWidth;
                    if (scrollWidth > docWidth + 1) {
                        const culprit = [];
                        document.querySelectorAll("*").forEach((el) => {
                            if (el.scrollWidth > docWidth + 2) {
                                culprit.push({
                                    tag: el.tagName,
                                    class: el.className,
                                    id: el.id,
                                    scrollWidth: el.scrollWidth,
                                    clientWidth: el.clientWidth,
                                });
                            }
                        });
                        return { hasOverflow: true, diff: scrollWidth - docWidth, culprit: culprit.slice(0, 3) };
                    }
                    return { hasOverflow: false };
                });

                if (overflow.hasOverflow) {
                    console.log(`  ❌ Overflow on ${vp.name} (${vp.width}px): +${overflow.diff}px`);
                    results.overflows.push({ route: route.path, viewport: vp.name, diff: overflow.diff, culprit: overflow.culprit });
                } else {
                    console.log(`  ✅ ${vp.name} (${vp.width}px): Clean (0px overflow)`);
                }
            }
        }

        // 2. Audit Admin Routes
        console.log("\n--- AUDITING ADMIN INTERFACE ---");
        for (const route of ADMIN_ROUTES) {
            console.log(`\nInspecting admin route: ${route.name} (${route.path})`);
            await page.goto(`http://localhost:5173${route.path}`, { waitUntil: "networkidle2", timeout: 25000 }).catch(() => {});
            await new Promise((r) => setTimeout(r, 600));

            for (const vp of VIEWPORTS) {
                await page.setViewport({ width: vp.width, height: vp.height });
                await new Promise((r) => setTimeout(r, 200));

                const overflow = await page.evaluate(() => {
                    const docWidth = document.documentElement.clientWidth;
                    const scrollWidth = document.documentElement.scrollWidth;
                    if (scrollWidth > docWidth + 1) {
                        const culprit = [];
                        document.querySelectorAll("*").forEach((el) => {
                            if (el.scrollWidth > docWidth + 2) {
                                culprit.push({
                                    tag: el.tagName,
                                    class: el.className,
                                    id: el.id,
                                    scrollWidth: el.scrollWidth,
                                });
                            }
                        });
                        return { hasOverflow: true, diff: scrollWidth - docWidth, culprit: culprit.slice(0, 3) };
                    }
                    return { hasOverflow: false };
                });

                if (overflow.hasOverflow) {
                    console.log(`  ❌ Overflow on ${vp.name} (${vp.width}px): +${overflow.diff}px`);
                    results.overflows.push({ route: route.path, viewport: vp.name, diff: overflow.diff, culprit: overflow.culprit });
                } else {
                    console.log(`  ✅ ${vp.name} (${vp.width}px): Clean (0px overflow)`);
                }
            }
        }

        console.log("\n==================================================================");
        console.log("  AUDIT SUMMARY RESULTS                                           ");
        console.log("==================================================================");
        console.log(`Total Horizontal Overflow Instances: ${results.overflows.length}`);
        if (results.overflows.length > 0) {
            console.log("Overflow details:");
            results.overflows.forEach((o) => {
                console.log(`  - [${o.viewport}] ${o.route}: +${o.diff}px (Culprits: ${JSON.stringify(o.culprit)})`);
            });
        }

        console.log(`\nAccessibility Warning Categories: ${results.accessibilityIssues.length}`);
        results.accessibilityIssues.forEach((issue) => {
            console.log(`  - ${issue.route} | ${issue.type} (${issue.count} instances) -> Sample: ${JSON.stringify(issue.sample)}`);
        });

    } finally {
        await browser.close();
    }
}

runAudit().catch((err) => {
    console.error("Audit script failed:", err);
    process.exit(1);
});
