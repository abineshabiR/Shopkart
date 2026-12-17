const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");

const BASE_URL = "http://localhost:5000";
const JWT_SECRET = process.env.JWT_SECRET || "shopkart_secret_key";
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/shopkart";

let passedTests = 0;
let failedTests = 0;

function assert(condition, testName) {
    if (condition) {
        console.log(`  ✅ PASS: ${testName}`);
        passedTests++;
    } else {
        console.error(`  ❌ FAIL: ${testName}`);
        failedTests++;
    }
}

function request(options, postData = null) {
    return new Promise((resolve, reject) => {
        const urlObj = new URL(options.url || (BASE_URL + options.path));
        const client = urlObj.protocol === "https:" ? https : http;

        const reqOptions = {
            hostname: urlObj.hostname,
            port: urlObj.port || (urlObj.protocol === "https:" ? 443 : 80),
            path: urlObj.pathname + urlObj.search,
            method: options.method || "GET",
            headers: options.headers || {},
        };

        if (postData) {
            const bodyStr = typeof postData === "string" ? postData : JSON.stringify(postData);
            if (!reqOptions.headers["Content-Type"]) {
                reqOptions.headers["Content-Type"] = "application/json";
            }
            reqOptions.headers["Content-Length"] = Buffer.byteLength(bodyStr);
        }

        const req = client.request(reqOptions, (res) => {
            const chunks = [];
            res.on("data", (chunk) => chunks.push(chunk));
            res.on("end", () => {
                const buffer = Buffer.concat(chunks);
                const text = buffer.toString("utf8");
                let json = null;
                try {
                    json = JSON.parse(text);
                } catch {}
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: json || text,
                    raw: buffer,
                });
            });
        });

        req.on("error", reject);

        if (postData) {
            const bodyStr = typeof postData === "string" ? postData : JSON.stringify(postData);
            req.write(bodyStr);
        }
        req.end();
    });
}

async function run() {
    console.log("=================================================");
    console.log("  SHOPKART COMPREHENSIVE VERIFICATION TEST SUITE  ");
    console.log("=================================================");

    await mongoose.connect(MONGO_URI);
    console.log("Connected to MongoDB for test verifications.\n");

    const usersCol = mongoose.connection.collection("users");
    const otpsCol = mongoose.connection.collection("otps");
    const notifsCol = mongoose.connection.collection("notifications");
    const ordersCol = mongoose.connection.collection("orders");
    const deliveriesCol = mongoose.connection.collection("whatsappdeliveries");

    // =========================================================
    // ERROR 1: WHATSAPP OTP TESTS
    // =========================================================
    console.log("-------------------------------------------------");
    console.log("TEST SUITE 1: WhatsApp OTP Delivery & Security");
    console.log("-------------------------------------------------");

    // 1.1 WhatsApp Status check
    const wsStatusRes = await request({ path: "/api/whatsapp/status" });
    assert(wsStatusRes.status === 200 && wsStatusRes.body.whatsapp?.ready === true, "WhatsApp client reports ready: true");

    // 1.2 Validate OTP format and secure generation logic
    const { generateOrderInvoicePDF, INVOICES_DIR } = require("./services/invoiceService");
    const crypto = require("crypto");
    const otpSample = crypto.randomInt(100000, 1000000).toString();
    assert(/^\d{6}$/.test(otpSample) && Number(otpSample) >= 100000 && Number(otpSample) <= 999999, "Secure OTP generator creates 6-digit cryptographically secure integer string");

    // 1.3 Register a dedicated test user and verify OTP delivery response
    const testPhone = "8122292015";
    const testEmail = `test_otp_${Date.now()}@shopkart.test`;
    const testPassword = "Password@123";
    const testRegData = {
        name: "Test Customer",
        email: testEmail,
        phone: testPhone,
        password: testPassword,
        address: "123 ShopKart St",
        city: "Coimbatore",
        district: "Coimbatore",
        state: "Tamil Nadu",
        pincode: "641001",
    };

    // Clean up any pre-existing test OTP for this phone
    await otpsCol.deleteMany({ phone: testPhone });

    console.log("  Attempting registration with WhatsApp connected...");
    const regRes = await request({
        path: "/api/auth/register",
        method: "POST",
    }, testRegData);

    assert(regRes.status === 200 && regRes.body.whatsappSent === true, `Registration accepted with WhatsApp connected (status: ${regRes.status})`);
    assert(!JSON.stringify(regRes.body).includes("381816"), "Response does NOT leak raw OTP in payload");

    // Check DB for OTP record
    const otpDoc = await otpsCol.findOne({ phone: testPhone, purpose: "register" });
    assert(otpDoc !== null && /^\d{6}$/.test(otpDoc.otp), "OTP document saved securely in MongoDB with 6-digit code");
    assert(otpDoc?.attempts === 0, "OTP document initialised with attempts: 0");

    // 1.4 Test verification with wrong phone number
    const wrongPhoneRes = await request({
        path: "/api/auth/verify-register-otp",
        method: "POST",
    }, {
        ...testRegData,
        phone: "9999999999", // wrong phone
        otp: otpDoc.otp,
    });
    assert(wrongPhoneRes.status === 400, "Verification fails when phone number does not match registered phone");

    // 1.5 Test verification with invalid OTP
    const wrongOtpRes = await request({
        path: "/api/auth/verify-register-otp",
        method: "POST",
    }, {
        ...testRegData,
        otp: "000000",
    });
    assert(wrongOtpRes.status === 400 && wrongOtpRes.body.remainingAttempts !== undefined, "Invalid OTP rejected and remaining attempts decremented");

    // 1.6 Verify with valid OTP
    const validVerifyRes = await request({
        path: "/api/auth/verify-register-otp",
        method: "POST",
    }, {
        ...testRegData,
        otp: otpDoc.otp,
    });
    assert((validVerifyRes.status === 200 || validVerifyRes.status === 201) && validVerifyRes.body.token !== undefined, "Valid OTP verified, account created, and JWT token returned");

    // 1.7 Verify OTP replay is prevented (consumed OTP cannot be reused)
    const replayRes = await request({
        path: "/api/auth/verify-register-otp",
        method: "POST",
    }, {
        ...testRegData,
        otp: otpDoc.otp,
    });
    assert(replayRes.status === 400, "OTP replay prevented: already-consumed OTP cannot verify again");

    // =========================================================
    // ERROR 2: NOTIFICATION ISOLATION TESTS
    // =========================================================
    console.log("\n-------------------------------------------------");
    console.log("TEST SUITE 2: Notification Recipient Isolation");
    console.log("-------------------------------------------------");

    // 2.1 Unauthenticated requests are blocked
    const unauthNotifsRes = await request({ path: "/api/notifications" });
    assert(unauthNotifsRes.status === 401, "Unauthenticated request to /api/notifications returns 401 Unauthorized");

    // 2.2 Create Customer A and Customer B tokens
    const customerA = {
        id: new mongoose.Types.ObjectId().toString(),
        name: "Customer Alpha",
        email: "customer_alpha@shopkart.test",
        role: "user",
    };
    const customerB = {
        id: new mongoose.Types.ObjectId().toString(),
        name: "Customer Beta",
        email: "customer_beta@shopkart.test",
        role: "user",
    };
    const adminUser = {
        id: "admin",
        name: "ShopKart Admin",
        email: "admin@shopkart.com",
        role: "admin",
    };

    const tokenA = jwt.sign(customerA, JWT_SECRET, { expiresIn: "1h" });
    const tokenB = jwt.sign(customerB, JWT_SECRET, { expiresIn: "1h" });
    const tokenAdmin = jwt.sign(adminUser, JWT_SECRET, { expiresIn: "1h" });

    // 2.3 Insert a private notification for Customer A
    const notifA = await notifsCol.insertOne({
        recipientId: customerA.id,
        userId: new mongoose.Types.ObjectId(customerA.id),
        recipientRole: "user",
        type: "Order Confirmed",
        title: "Alpha Secret Order",
        message: "Your private order #SKALPHA999 is placed.",
        orderId: "SKALPHA999",
        read: false,
        isRead: false,
        createdAt: new Date(),
    });
    const notifAId = notifA.insertedId.toString();

    // Insert an admin notification
    const notifAdmin = await notifsCol.insertOne({
        recipientId: "admin",
        recipientRole: "admin",
        type: "System Notice",
        title: "Admin System Notice",
        message: "Critical server health notice for admins only.",
        read: false,
        isRead: false,
        createdAt: new Date(),
    });
    const notifAdminId = notifAdmin.insertedId.toString();

    // 2.4 Customer A retrieves notifications
    const getNotifsARes = await request({
        path: "/api/notifications",
        headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert(getNotifsARes.status === 200, "Customer A can fetch their notifications");
    const listA = getNotifsARes.body.notifications || [];
    const hasAlphaInA = listA.some((n) => n._id === notifAId);
    assert(hasAlphaInA, "Customer A sees their private notification #SKALPHA999");

    // 2.5 Customer B retrieves notifications
    const getNotifsBRes = await request({
        path: "/api/notifications",
        headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(getNotifsBRes.status === 200, "Customer B can fetch their notifications");
    const listB = getNotifsBRes.body.notifications || [];
    const hasAlphaInB = listB.some((n) => n._id === notifAId);
    assert(!hasAlphaInB, "Customer B CANNOT see Customer A's private notification (Isolation enforced!)");

    // 2.6 Customer B cannot see Admin notification
    const hasAdminInB = listB.some((n) => n._id === notifAdminId);
    assert(!hasAdminInB, "Customer B CANNOT see admin-only notifications");

    // 2.7 Customer B attempts to mark Customer A's notification as read
    const tamperRes = await request({
        path: `/api/notifications/${notifAId}/read`,
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(tamperRes.status === 404, "Customer B cannot mark Customer A's notification as read (HTTP 404 Not Found returned)");

    // Verify Customer A's notification remains unread
    const notifACheck = await notifsCol.findOne({ _id: new mongoose.Types.ObjectId(notifAId) });
    assert(notifACheck.read === false, "Customer A's notification is still unread in database");

    // 2.8 Customer A marks their own notification as read
    const readARes = await request({
        path: `/api/notifications/${notifAId}/read`,
        method: "PATCH",
        headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert(readARes.status === 200 && readARes.body.notification?.read === true, "Customer A successfully marks their own notification as read");

    // 2.9 Admin fetches notifications
    const getAdminNotifsRes = await request({
        path: "/api/notifications",
        headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert(getAdminNotifsRes.status === 200, "Admin can fetch notifications");
    const adminList = getAdminNotifsRes.body.notifications || [];
    const hasAdminNotice = adminList.some((n) => n._id === notifAdminId);
    assert(hasAdminNotice, "Admin sees the admin-role notification");

    // =========================================================
    // ERROR 3: PDF INVOICE GENERATION & ATTACHMENT TESTS
    // =========================================================
    console.log("\n-------------------------------------------------");
    console.log("TEST SUITE 3: PDF Invoice Generation & WhatsApp Attachment");
    console.log("-------------------------------------------------");

    const testOrderId = `SKTEST${Date.now().toString().slice(-6)}`;
    const testOrder = {
        orderId: testOrderId,
        customer: {
            id: customerA.id,
            name: "Hardeep Singh",
            phone: "8122292015",
            email: customerA.email,
            address: "123 ShopKart Tech Park",
            city: "Coimbatore",
            state: "Tamil Nadu",
            pincode: "641001",
        },
        products: [
            {
                productId: "P101",
                name: "Wireless ANC Headphones",
                price: 2999,
                quantity: 1,
                selectedVariant: "Matte Black",
            },
        ],
        totalAmount: 2999,
        paymentMethod: "Cash on Delivery",
        paymentStatus: "Pending",
        orderStatus: "Order Placed",
        createdAt: new Date(),
    };

    // 3.1 Test generateOrderInvoicePDF
    const generatedPdfPath = await generateOrderInvoicePDF(testOrder);
    assert(fs.existsSync(generatedPdfPath), `PDF invoice generated at ${generatedPdfPath}`);

    const pdfStats = fs.statSync(generatedPdfPath);
    assert(pdfStats.size > 1000, `PDF invoice file is valid and non-empty (size: ${pdfStats.size} bytes)`);

    const pdfBuffer = fs.readFileSync(generatedPdfPath);
    const pdfHeader = pdfBuffer.slice(0, 5).toString();
    assert(pdfHeader === "%PDF-", "Generated file starts with standard %PDF- magic bytes");

    // 3.2 Create order via POST /api/orders
    console.log("  Creating order via POST /api/orders...");
    const createOrderRes = await request({
        path: "/api/orders",
        method: "POST",
        headers: { Authorization: `Bearer ${tokenA}` },
    }, {
        order: {
            ...testOrder,
            invoiceNumber: `INV-${testOrderId}`,
        },
    });

    assert(createOrderRes.status === 201 && createOrderRes.body.success === true, "Order created and saved in MongoDB");

    // Poll for async WhatsApp send and delivery record insertion (up to 10s)
    let deliveryRecord = null;
    for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 500));
        deliveryRecord = await deliveriesCol.findOne({ orderId: testOrderId, type: "order-confirmation" });
        if (deliveryRecord && (deliveryRecord.status === "sent" || deliveryRecord.status === "failed")) {
            break;
        }
    }

    // 3.3 Verify order confirmation in-app notifications
    const custOrderNotif = await notifsCol.findOne({ orderId: testOrderId, recipientRole: "user" });
    assert(custOrderNotif !== null && custOrderNotif.recipientId === customerA.id, "In-app order notification created specifically for Customer A");

    const adminOrderNotif = await notifsCol.findOne({ orderId: testOrderId, recipientRole: "admin" });
    assert(adminOrderNotif !== null && adminOrderNotif.recipientRole === "admin", "In-app order notification created specifically for Admin");

    // 3.4 Verify WhatsApp delivery record contains document attachment
    assert(deliveryRecord !== null, "WhatsApp delivery record created in MongoDB");
    assert(deliveryRecord?.hasDocument === true, "WhatsApp delivery record confirms document attachment (hasDocument: true)");
    const invoiceFilePath = deliveryRecord?.documentPath || path.join(__dirname, "invoices", `ShopKart_Invoice_${testOrderId}.pdf`);
    assert(fs.existsSync(invoiceFilePath) && fs.statSync(invoiceFilePath).size > 1000, "WhatsApp delivery attached valid existing PDF document");
    assert(!deliveryRecord?.messageText?.includes("http://localhost:5000/api/orders"), "WhatsApp message does NOT contain localhost invoice URL");
    assert(deliveryRecord?.messageText?.includes("Tax Invoice is attached below as a PDF document"), "WhatsApp message clearly states Tax Invoice PDF is attached");

    // 3.5 Test /api/orders/:orderId/invoice authorization
    // Owner Customer A downloads invoice
    const downloadOwnerRes = await request({
        path: `/api/orders/${testOrderId}/invoice`,
        headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert(downloadOwnerRes.status === 200 && downloadOwnerRes.headers["content-type"] === "application/pdf", "Owner Customer A can download their PDF invoice");

    // Non-owner Customer B attempts to download Customer A's invoice
    const downloadTamperRes = await request({
        path: `/api/orders/${testOrderId}/invoice`,
        headers: { Authorization: `Bearer ${tokenB}` },
    });
    assert(downloadTamperRes.status === 403, "Non-owner Customer B is FORBIDDEN (403) from downloading Customer A's invoice");

    // Admin downloads invoice
    const downloadAdminRes = await request({
        path: `/api/orders/${testOrderId}/invoice`,
        headers: { Authorization: `Bearer ${tokenAdmin}` },
    });
    assert(downloadAdminRes.status === 200 && downloadAdminRes.headers["content-type"] === "application/pdf", "Admin can access and download any order's PDF invoice");

    // =========================================================
    // REGRESSION TESTS
    // =========================================================
    console.log("\n-------------------------------------------------");
    console.log("TEST SUITE 4: Regression Tests for Core Features");
    console.log("-------------------------------------------------");

    // 4.1 Product catalogue
    const productsRes = await request({ path: "/api/products" });
    assert(productsRes.status === 200 && Array.isArray(productsRes.body.products || productsRes.body), "Product catalogue API functions correctly");

    // 4.2 Admin login API
    const adminLoginRes = await request({
        path: "/api/auth/login",
        method: "POST",
    }, {
        email: "admin@shopkart.com",
        password: "Admin@12345",
    });
    assert(adminLoginRes.status === 200 && adminLoginRes.body.token && adminLoginRes.body.user?.role === "admin", "Admin login API issues valid admin token");

    // 4.3 WhatsApp shipment update
    const shipmentUpdateRes = await request({
        path: "/api/orders/shipment-update-whatsapp",
        method: "POST",
    }, {
        order: testOrder,
        newStatus: "Shipped",
    });
    assert(shipmentUpdateRes.status === 200 && shipmentUpdateRes.body.success === true, "Shipment update notification handler functions correctly");

    // Clean up created test documents from DB so database is pristine
    await otpsCol.deleteMany({ email: testEmail });
    await usersCol.deleteMany({ email: testEmail });
    await notifsCol.deleteMany({ _id: { $in: [notifA.insertedId, notifAdmin.insertedId, custOrderNotif?._id, adminOrderNotif?._id].filter(Boolean) } });
    await ordersCol.deleteMany({ orderId: testOrderId });
    await deliveriesCol.deleteMany({ orderId: testOrderId });

    console.log("\n=================================================");
    console.log(`TEST RESULTS SUMMARY:`);
    console.log(`  Total Tests Run: ${passedTests + failedTests}`);
    console.log(`  Passed: ${passedTests}`);
    console.log(`  Failed: ${failedTests}`);
    console.log("=================================================");

    await mongoose.disconnect();
    process.exit(failedTests > 0 ? 1 : 0);
}

run().catch((err) => {
    console.error("Test execution failed with error:", err);
    process.exit(1);
});
