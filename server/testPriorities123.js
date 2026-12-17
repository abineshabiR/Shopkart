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
    return { status: res.status, ok: res.ok, data };
}

async function runPriorityTests() {
    console.log("=================================================");
    console.log("  SHOPKART PRIORITY 1, 2, 3 VERIFICATION TESTS  ");
    console.log("=================================================");

    const userAId = new mongoose.Types.ObjectId().toString();
    const userBId = new mongoose.Types.ObjectId().toString();

    const tokenA = jwt.sign({ id: userAId, email: "userA@shopkart.test", role: "customer", name: "User A" }, JWT_SECRET, { expiresIn: "1h" });
    const tokenB = jwt.sign({ id: userBId, email: "userB@shopkart.test", role: "customer", name: "User B" }, JWT_SECRET, { expiresIn: "1h" });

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

    // --- PRIORITY 1: CHECKOUT AUTHENTICATION ---
    console.log("\n--- PRIORITY 1: Checkout Authentication & Backend Authorization ---");
    // 1. Unauthenticated order creation rejected
    const unauthOrder = await request("POST", "/orders", {
        items: [{ productId: "p1", name: "Test Item", price: 100, quantity: 1 }],
        shippingAddress: { fullName: "Guest", mobileNumber: "9876543210", houseNumber: "1", street: "St", city: "C", state: "S", pincode: "123456" },
        paymentMethod: "cod"
    });
    assert(unauthOrder.status === 401, "Unauthenticated order creation returns 401 Unauthorized");

    // 2. Authenticated order creation succeeds with customer ID derived from token
    let createdOrderId = null;
    let createdMongoId = null;
    const authOrder = await request("POST", "/orders", {
        items: [{ productId: "prod123", name: "ShopKart Phone Pro", price: 29999, quantity: 1, selectedVariant: { color: "Midnight Blue", storage: "128GB" } }],
        shippingAddress: { fullName: "User A", mobileNumber: "9876543210", houseNumber: "101", street: "Park Ave", city: "Chennai", state: "Tamil Nadu", pincode: "600001" },
        paymentMethod: "cod",
        deliveryOption: { method: "Express Delivery", cost: 0 }
    }, tokenA);
    assert(authOrder.status === 201 && authOrder.data.success, "Authenticated customer can create order via POST /api/orders");
    if (authOrder.data && authOrder.data.order) {
        createdOrderId = authOrder.data.order.orderId || authOrder.data.order.id;
        createdMongoId = authOrder.data.order._id || authOrder.data.order.id;
    }
    assert(createdOrderId && String(createdOrderId).startsWith("SK"), `Order created with valid order number: ${createdOrderId}`);

    // --- PRIORITY 2: ORDER TRACKING & ISOLATION ---
    console.log("\n--- PRIORITY 2: Order Tracking & Customer Isolation ---");
    // 3. Owner can view order by orderId
    if (createdOrderId) {
        const ownerCheck = await request("GET", `/orders/${createdOrderId}`, null, tokenA);
        assert(ownerCheck.status === 200 && ownerCheck.data.success, `Owner can retrieve order by orderId (${createdOrderId})`);
        assert(ownerCheck.data?.order?.orderId === createdOrderId, "Retrieved order matches requested orderId");
    }

    // 4. Owner can view order by MongoDB _id
    if (createdMongoId) {
        const ownerCheckMongo = await request("GET", `/orders/${createdMongoId}`, null, tokenA);
        assert(ownerCheckMongo.status === 200 && ownerCheckMongo.data.success, `Owner can retrieve order by MongoDB _id (${createdMongoId})`);
    }

    // 5. Non-owner (Customer B) cannot access Customer A's order (Forbidden 403)
    if (createdOrderId) {
        const nonOwnerCheck = await request("GET", `/orders/${createdOrderId}`, null, tokenB);
        assert(nonOwnerCheck.status === 403, "Customer B is rejected with 403 Forbidden when accessing Customer A's order");
    }

    // 6. Non-existent order returns 404 Not Found
    const notFoundCheck = await request("GET", "/orders/SKNONEXISTENT999", null, tokenA);
    assert(notFoundCheck.status === 404, "Non-existent order returns 404 Not Found");

    // --- PRIORITY 3: ADDRESS BOOK CRUD & ISOLATION ---
    console.log("\n--- PRIORITY 3: Saved Address Book Flow ---");
    // 7. Unauthenticated address request rejected
    const unauthAddr = await request("GET", "/addresses");
    assert(unauthAddr.status === 401, "Unauthenticated address request returns 401 Unauthorized");

    // 8. Add a new address for Customer A
    let addressAId = null;
    const addAddr = await request("POST", "/addresses", {
        fullName: "User A Shipping",
        mobileNumber: "9876543210",
        houseNumber: "Flat 4B, Skyview Towers",
        street: "MG Road",
        city: "Bengaluru",
        state: "Karnataka",
        pincode: "560001",
        addressType: "Home",
        isDefault: true
    }, tokenA);
    assert(addAddr.status === 201 && addAddr.data.success, "Customer A can save an address via POST /api/addresses");
    if (addAddr.data && addAddr.data.address) {
        addressAId = addAddr.data.address.id || addAddr.data.address._id;
        assert(addAddr.data.address.isDefault === true, "New address marked as default");
    }

    // 9. Customer A retrieves their saved addresses
    const getAddrA = await request("GET", "/addresses", null, tokenA);
    assert(getAddrA.status === 200 && getAddrA.data.success, "Customer A retrieves addresses successfully");
    assert(getAddrA.data?.addresses?.some(a => (a.id || a._id) === addressAId), "Saved address appears in Customer A's address list");

    // 10. Customer B CANNOT see Customer A's address (Address isolation)
    const getAddrB = await request("GET", "/addresses", null, tokenB);
    assert(getAddrB.status === 200 && getAddrB.data.success, "Customer B retrieves their own addresses");
    assert(!getAddrB.data?.addresses?.some(a => (a.id || a._id) === addressAId), "Customer B does NOT see Customer A's address (Isolation confirmed)");

    // 11. Customer B CANNOT update Customer A's address
    if (addressAId) {
        const attackUpdate = await request("PUT", `/addresses/${addressAId}`, { fullName: "Hacker Attempt" }, tokenB);
        assert(attackUpdate.status === 403, "Customer B editing Customer A's address returns 403 Forbidden");
    }

    // 12. Customer B CANNOT delete Customer A's address
    if (addressAId) {
        const attackDelete = await request("DELETE", `/addresses/${addressAId}`, null, tokenB);
        assert(attackDelete.status === 403, "Customer B deleting Customer A's address returns 403 Forbidden");
    }

    // 13. Customer A can update their address
    if (addressAId) {
        const updateAddrA = await request("PUT", `/addresses/${addressAId}`, { street: "Updated Boulevard" }, tokenA);
        assert(updateAddrA.status === 200 && updateAddrA.data.address?.street === "Updated Boulevard", "Customer A successfully updates their address");
    }

    // 14. Customer A can delete their address
    if (addressAId) {
        const deleteAddrA = await request("DELETE", `/addresses/${addressAId}`, null, tokenA);
        assert(deleteAddrA.status === 200 && deleteAddrA.data.success, "Customer A successfully deletes their address");
    }

    console.log("\n=================================================");
    console.log(`TEST SUMMARY: Passed: ${passed}, Failed: ${failed}`);
    console.log("=================================================");
    if (failed > 0) process.exit(1);
}

runPriorityTests().catch(err => {
    console.error("Test execution failed:", err);
    process.exit(1);
});
