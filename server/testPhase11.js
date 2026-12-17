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

async function runPhase11Tests() {
    console.log("=================================================");
    console.log("  SHOPKART PHASE 11: ORDERS & SHIPMENT TESTS     ");
    console.log("=================================================");

    const userAId = new mongoose.Types.ObjectId().toString();
    const userBId = new mongoose.Types.ObjectId().toString();

    const tokenA = jwt.sign(
        { id: userAId, email: "userA_p11@shopkart.test", role: "customer", name: "User A Phase11" },
        JWT_SECRET,
        { expiresIn: "1h" }
    );
    const tokenB = jwt.sign(
        { id: userBId, email: "userB_p11@shopkart.test", role: "customer", name: "User B Phase11" },
        JWT_SECRET,
        { expiresIn: "1h" }
    );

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

    // 1. Create a test order for Customer A
    console.log("\n--- TEST 1: Create Initial Order for Customer A ---");
    const createRes = await request("POST", "/orders", {
        items: [
            { productId: "prod_p11_test", name: "ShopKart Noise-Cancelling Headphones", price: 4999, quantity: 2 }
        ],
        shippingAddress: {
            fullName: "User A",
            mobileNumber: "9123456780",
            houseNumber: "55",
            street: "Brigade Rd",
            city: "Bengaluru",
            state: "Karnataka",
            pincode: "560025"
        },
        paymentMethod: "Card",
        paymentStatus: "Paid",
        deliveryOption: { method: "Standard delivery", cost: 0 }
    }, tokenA);

    assert(createRes.status === 201 && createRes.data?.success, "Order created successfully for User A");
    const order = createRes.data?.order;
    const orderId = order?.orderId;
    assert(orderId && orderId.startsWith("SK"), `Order created with valid ID: ${orderId}`);

    // 2. Customer Isolation in Order Retrieval
    console.log("\n--- TEST 2: Customer Isolation & Security ---");
    const ownOrderRes = await request("GET", `/orders/${orderId}`, null, tokenA);
    assert(ownOrderRes.status === 200 && ownOrderRes.data?.order?.orderId === orderId, "User A can view own order details");

    const intruderRes = await request("GET", `/orders/${orderId}`, null, tokenB);
    assert(intruderRes.status === 403, "User B receives 403 Forbidden attempting to view User A's order");

    // 3. Invoice Access
    console.log("\n--- TEST 3: Invoice Generation & PDF Stream ---");
    const invoiceRes = await fetch(`${API_BASE}/orders/${orderId}/invoice`, {
        headers: { Authorization: `Bearer ${tokenA}` }
    });
    assert(invoiceRes.status === 200, "Tax invoice endpoint returns 200 OK");
    const contentType = invoiceRes.headers.get("content-type");
    assert(contentType && contentType.includes("application/pdf"), `Content-Type is valid PDF: ${contentType}`);

    // 4. Order Cancellation Security & Workflow
    console.log("\n--- TEST 4: Order Cancellation Workflow ---");
    // Intruder cannot cancel User A's order
    const intruderCancel = await request("POST", `/orders/${orderId}/cancel`, {
        reason: "Malicious cancel attempt"
    }, tokenB);
    assert(intruderCancel.status === 403, "User B is denied (403 Forbidden) from cancelling User A's order");

    // Owner cancels order
    const ownerCancel = await request("POST", `/orders/${orderId}/cancel`, {
        reason: "Ordered by mistake",
        comment: "Found another item"
    }, tokenA);
    assert(ownerCancel.status === 200 && ownerCancel.data?.success, "Owner can successfully cancel their active order");
    assert(ownerCancel.data?.order?.orderStatus === "Cancelled", "Order status transitioned to Cancelled");
    assert(ownerCancel.data?.order?.cancellationReason === "Ordered by mistake", "Cancellation reason recorded in MongoDB");
    assert(ownerCancel.data?.order?.paymentStatus === "Refunded", "Prepaid Card payment marked as Refunded");

    // Re-cancelling an already cancelled order should be gracefully rejected
    const reCancel = await request("POST", `/orders/${orderId}/cancel`, {
        reason: "Duplicate cancel attempt"
    }, tokenA);
    assert(reCancel.status === 400, "Re-cancelling an already cancelled order returns 400 Bad Request");

    // 5. Return Eligibility Check (Cannot return un-delivered or cancelled order)
    console.log("\n--- TEST 5: Return / Replacement Restrictions ---");
    const invalidReturn = await request("POST", `/orders/${orderId}/return`, {
        type: "Return & Refund",
        reason: "Defective item",
        pickupAddress: "55 Brigade Rd, Bengaluru - 560025",
        mobile: "9123456780"
    }, tokenA);
    assert(invalidReturn.status === 400, "Return request rejected for non-delivered order (400 Bad Request)");

    console.log("\n=================================================");
    console.log(`PHASE 11 TEST SUMMARY: Passed: ${passed}, Failed: ${failed}`);
    console.log("=================================================");

    if (failed > 0) process.exit(1);
}

runPhase11Tests().catch((err) => {
    console.error("Test execution fatal error:", err);
    process.exit(1);
});
