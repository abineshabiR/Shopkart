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

async function runPhase12Tests() {
    console.log("=================================================");
    console.log("  SHOPKART PHASE 12: CUSTOMER SUPPORT & CHAT     ");
    console.log("=================================================");

    const userAId = new mongoose.Types.ObjectId().toString();
    const userBId = new mongoose.Types.ObjectId().toString();
    const adminId = new mongoose.Types.ObjectId().toString();

    const tokenA = jwt.sign(
        { id: userAId, email: "userA_p12@shopkart.test", role: "customer", name: "User A Support" },
        JWT_SECRET,
        { expiresIn: "1h" }
    );
    const tokenB = jwt.sign(
        { id: userBId, email: "userB_p12@shopkart.test", role: "customer", name: "User B Support" },
        JWT_SECRET,
        { expiresIn: "1h" }
    );
    const adminToken = jwt.sign(
        { id: adminId, email: "admin_p12@shopkart.test", role: "admin", name: "ShopKart Admin" },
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

    // --- TEST 1: Ticket Creation Authentication & Validation ---
    console.log("\n--- TEST 1: Ticket Creation Authentication & Validation ---");
    const unauthTicket = await request("POST", "/support/tickets", {
        subject: "Unauthenticated Ticket",
        description: "Should fail",
    });
    assert(unauthTicket.status === 401, "Unauthenticated ticket creation rejected with 401 Unauthorized");

    const emptySubj = await request("POST", "/support/tickets", {
        subject: "",
        description: "No subject provided",
    }, tokenA);
    assert(emptySubj.status === 400, "Ticket creation with empty subject returns 400 Bad Request");

    const validTicket = await request("POST", "/support/tickets", {
        subject: "Delivery Delay on Package",
        category: "Order & Delivery",
        orderId: "SK102938",
        description: "My order has been delayed for 2 days beyond estimated delivery date.",
        priority: "High",
    }, tokenA);

    assert(validTicket.status === 201 && validTicket.data?.success, "Authenticated Customer A can create a support ticket");
    const createdTicket = validTicket.data?.ticket;
    const ticketId = createdTicket?.ticketId;
    assert(ticketId && ticketId.startsWith("TICK-"), `Valid ticket generated with reference: ${ticketId}`);
    assert(createdTicket?.status === "Open", "Initial ticket status is Open");
    assert(createdTicket?.unreadCountAdmin === 1, "Initial unread count for admin is 1");

    // --- TEST 2: Customer Isolation in Support Tickets ---
    console.log("\n--- TEST 2: Customer Isolation & Security ---");
    const listA = await request("GET", "/support/tickets", null, tokenA);
    assert(listA.status === 200 && listA.data?.success, "Customer A can retrieve their support tickets");
    const foundInA = listA.data?.tickets?.some((t) => t.ticketId === ticketId);
    assert(foundInA, `Customer A finds ticket #${ticketId} in their ticket list`);

    const listB = await request("GET", "/support/tickets", null, tokenB);
    assert(listB.status === 200 && listB.data?.success, "Customer B can retrieve their support tickets");
    const foundInB = listB.data?.tickets?.some((t) => t.ticketId === ticketId);
    assert(!foundInB, `Customer B CANNOT see Customer A's ticket #${ticketId} (Strict Isolation)`);

    const directIntruder = await request("GET", `/support/tickets/${ticketId}`, null, tokenB);
    assert(directIntruder.status === 403, "Customer B rejected with 403 Forbidden accessing Customer A's ticket details");

    const adminList = await request("GET", "/support/tickets", null, adminToken);
    assert(adminList.status === 200 && adminList.data?.tickets?.some((t) => t.ticketId === ticketId), "Admin can view all tickets across customers");

    // --- TEST 3: Message Exchange in Ticket Thread ---
    console.log("\n--- TEST 3: Message Exchange & Persistence ---");
    const intruderMsg = await request("POST", `/support/tickets/${ticketId}/messages`, {
        message: "Malicious reply attempt from Customer B",
    }, tokenB);
    assert(intruderMsg.status === 403, "Customer B cannot post message to Customer A's ticket (403 Forbidden)");

    const custMsg = await request("POST", `/support/tickets/${ticketId}/messages`, {
        message: "Any updates on the delivery courier dispatch?",
    }, tokenA);
    assert(custMsg.status === 200 && custMsg.data?.success, "Customer A successfully sends follow-up message to ticket");

    // Admin replies to Customer A's ticket
    const adminReply = await request("POST", `/support/tickets/${ticketId}/messages`, {
        message: "Hello! We contacted the hub supervisor. Your package will be delivered before 4 PM today.",
    }, adminToken);
    assert(adminReply.status === 200 && adminReply.data?.success, "Admin successfully posts reply to customer ticket");
    assert(adminReply.data?.ticket?.status === "In Progress", "Ticket status automatically transitioned to In Progress");
    assert(adminReply.data?.ticket?.unreadCountCustomer > 0, "Unread count for customer incremented");

    // --- TEST 4: Mark Ticket Messages Read ---
    console.log("\n--- TEST 4: Read State Synchronization ---");
    const markReadRes = await request("PATCH", `/support/tickets/${ticketId}/read`, {}, tokenA);
    assert(markReadRes.status === 200 && markReadRes.data?.success, "Customer marks ticket messages as read");

    const getRefreshed = await request("GET", `/support/tickets/${ticketId}`, null, tokenA);
    assert(getRefreshed.data?.ticket?.unreadCountCustomer === 0, "Customer unread count reset to 0 in MongoDB");

    // --- TEST 5: Status Update Permissions ---
    console.log("\n--- TEST 5: Ticket Status Control ---");
    // Customer cannot set arbitrary status like "Waiting for Admin"
    const custInvalidStatus = await request("PATCH", `/support/tickets/${ticketId}/status`, {
        status: "Waiting for Admin",
    }, tokenA);
    assert(custInvalidStatus.status === 403, "Customer cannot set arbitrary admin status (403 Forbidden)");

    // Customer can close their own ticket
    const custClose = await request("PATCH", `/support/tickets/${ticketId}/status`, {
        status: "Closed",
    }, tokenA);
    assert(custClose.status === 200 && custClose.data?.ticket?.status === "Closed", "Customer can close their own ticket");

    // Admin resolves ticket
    const adminResolve = await request("PATCH", `/support/tickets/${ticketId}/status`, {
        status: "Resolved",
    }, adminToken);
    assert(adminResolve.status === 200 && adminResolve.data?.ticket?.status === "Resolved", "Admin can update ticket status to Resolved");

    // --- TEST 6: Unified ChatKey Persistence ---
    console.log("\n--- TEST 6: Unified ChatKey Live Chat ---");
    const chatKey = `shopkartCustomerChats_general_user_a_${Date.now()}`;
    const initChat = await request("GET", `/support/chat/${chatKey}`);
    assert(initChat.status === 200 && initChat.data?.success, "GET /api/support/chat/:chatKey retrieves or initializes chat record");

    const sendMsgViaKey = await request("POST", `/support/chat/${chatKey}/messages`, {
        message: "Hello from Live Chat Widget!",
        senderName: "User A Support",
    }, tokenA);
    assert(sendMsgViaKey.status === 200 && sendMsgViaKey.data?.success, "POST /api/support/chat/:chatKey/messages persists message in MongoDB");
    assert(sendMsgViaKey.data?.ticket?.messages?.length > 0, "Chat message stored in MongoDB messages array");

    console.log("\n=================================================");
    console.log(`PHASE 12 TEST SUMMARY: Passed: ${passed}, Failed: ${failed}`);
    console.log("=================================================");

    if (failed > 0) process.exit(1);
}

runPhase12Tests().catch((err) => {
    console.error("Test execution fatal error:", err);
    process.exit(1);
});
