require("dotenv").config({ path: __dirname + "/.env" });
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const API_BASE = "http://localhost:5000/api";
const JWT_SECRET = process.env.JWT_SECRET || "shopkart_secret_key";

async function request(method, path, body = null, token = null) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const opts = { method, headers };
    if (body) opts.body = JSON.stringify(body);
    const res = await fetch(`${API_BASE}${path}`, opts);
    let data = null;
    try {
        data = await res.json();
    } catch (_) {}
    return { status: res.status, ok: res.ok, data, headers: res.headers };
}

async function runPhase13Tests() {
    console.log("=================================================");
    console.log("  SHOPKART PHASE 13: ADMIN PANEL VERIFICATION    ");
    console.log("=================================================");

    let passed = 0;
    let failed = 0;

    function assert(cond, name) {
        if (cond) {
            console.log(`  ✅ PASS: ${name}`);
            passed++;
        } else {
            console.error(`  ❌ FAIL: ${name}`);
            failed++;
        }
    }

    // --- TEST 1: Admin Authentication & Credentials ---
    console.log("\n--- TEST 1: Admin Authentication & Credentials ---");
    const adminLoginRes = await request("POST", "/auth/login", {
        email: "admin@shopkart.com",
        password: "Admin@12345"
    });
    assert(adminLoginRes.status === 200 && adminLoginRes.data?.token, "Admin login with standard credentials succeeds");
    assert(adminLoginRes.data?.user?.role === "admin", "Admin login user payload has role 'admin'");

    const adminToken = adminLoginRes.data?.token;

    // Bad admin login check
    const badAdminLogin = await request("POST", "/auth/login", {
        email: "admin@shopkart.com",
        password: "WrongPassword999!"
    });
    assert(badAdminLogin.status === 401 || badAdminLogin.status === 400, "Invalid admin password is appropriately rejected");

    // --- TEST 2: Authorization Isolation (Customer vs Admin) ---
    console.log("\n--- TEST 2: Authorization Isolation ---");
    const customerToken = jwt.sign(
        { id: new mongoose.Types.ObjectId().toString(), email: "cust_p13@shopkart.test", role: "customer", name: "Customer Test" },
        JWT_SECRET,
        { expiresIn: "1h" }
    );

    // Unauthenticated orders access
    const unauthOrders = await request("GET", "/orders");
    assert(unauthOrders.status === 401, "Unauthenticated GET /api/orders returns 401 Unauthorized");

    // Admin sees all orders
    const adminOrders = await request("GET", "/orders", null, adminToken);
    assert(adminOrders.status === 200 && adminOrders.data?.success, "Admin token receives all orders via GET /api/orders");
    assert(Array.isArray(adminOrders.data?.orders), "Orders response contains orders array");

    // Customer only sees customer's orders (should be 0 for new customer)
    const custOrders = await request("GET", "/orders", null, customerToken);
    assert(custOrders.status === 200 && custOrders.data?.count === 0, "Customer token isolates customer orders without leaking store orders");

    // --- TEST 3: Product Catalog Protection & Retrievability ---
    console.log("\n--- TEST 3: Product Catalog Protection & Access ---");
    const productsRes = await request("GET", "/products");
    assert(productsRes.status === 200 && productsRes.data?.success, "Product catalog available via GET /api/products");
    assert(Array.isArray(productsRes.data?.products) && productsRes.data?.products.length > 0, `Catalog contains real products (${productsRes.data?.products?.length || 0} items)`);

    // Verify catalog structure
    const sampleProduct = productsRes.data?.products?.[0];
    assert(sampleProduct && (sampleProduct.title || sampleProduct.name) && sampleProduct.price !== undefined, "Products have valid title/name and pricing structure");

    // --- TEST 4: Customer Management Access ---
    console.log("\n--- TEST 4: Customer Management API ---");
    const customersRes = await request("GET", "/auth/customers", null, adminToken);
    assert(customersRes.status === 200 && customersRes.data?.success, "Admin can retrieve registered customers via GET /api/auth/customers");
    assert(Array.isArray(customersRes.data?.customers || customersRes.data?.users), "Customers payload returns valid customer list");

    // --- TEST 5: Support Tickets Hub Integration ---
    console.log("\n--- TEST 5: Customer Support Tickets Hub ---");
    const adminTicketsRes = await request("GET", "/support/tickets", null, adminToken);
    assert(adminTicketsRes.status === 200 && adminTicketsRes.data?.success, "Admin can retrieve support tickets via GET /api/support/tickets");
    assert(Array.isArray(adminTicketsRes.data?.tickets), "Support tickets list returned to admin");

    // Customer cannot view all tickets
    const custTicketsRes = await request("GET", "/support/tickets", null, customerToken);
    assert(custTicketsRes.status === 200 && custTicketsRes.data?.count === 0, "Customer token strictly isolates tickets to own account");

    // --- TEST 6: Shipment Management & WhatsApp Dispatch ---
    console.log("\n--- TEST 6: Shipment Management & WhatsApp Notifications ---");
    const testOrder = adminOrders.data?.orders?.[0];
    if (testOrder) {
        const orderId = testOrder.orderId || testOrder.id || testOrder._id;
        // Verify shipment WhatsApp route handles order updates safely
        const shipmentWaRes = await request("POST", "/orders/shipment-update-whatsapp", {
            order: testOrder,
            newStatus: "Shipped"
        }, adminToken);

        assert(shipmentWaRes.status === 200 || shipmentWaRes.status === 400, "Shipment update endpoint handles request without crashing");
        if (shipmentWaRes.status === 200) {
            assert(shipmentWaRes.data?.success !== undefined, "Shipment update responds with structured result");
        }
    } else {
        console.log("  ⚠️ Skipping shipment test: No orders in database yet");
    }

    // --- TEST 7: Coupons Management ---
    console.log("\n--- TEST 7: Coupons API ---");
    const couponsRes = await request("GET", "/coupons");
    assert(couponsRes.status === 200, "Coupons endpoint GET /api/coupons responds successfully");

    // --- TEST 8: Notifications API ---
    console.log("\n--- TEST 8: Admin Notifications API ---");
    const unauthNotifs = await request("GET", "/notifications");
    assert(unauthNotifs.status === 401, "Unauthenticated notifications query rejected with 401");

    const adminNotifs = await request("GET", "/notifications", null, adminToken);
    assert(adminNotifs.status === 200, "Admin can retrieve system notifications with valid token");

    // --- SUMMARY ---
    console.log("\n=================================================");
    console.log(`  PHASE 13 RESULTS: ${passed} PASSED, ${failed} FAILED`);
    console.log("=================================================");

    if (failed > 0) {
        process.exit(1);
    } else {
        process.exit(0);
    }
}

runPhase13Tests().catch((err) => {
    console.error("Test execution failed:", err);
    process.exit(1);
});
