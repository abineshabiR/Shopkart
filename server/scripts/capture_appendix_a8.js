const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");

const OUTPUT_DIR = path.resolve(__dirname, "../../documentation/output_screenshots");
const JWT_SECRET = process.env.JWT_SECRET || "shopkart_secret_key";

const privacyMaskScript = `
(() => {
    const walkTextNodes = (node) => {
        if (node.nodeType === 3) {
            node.nodeValue = node.nodeValue.replace(/(\\+?91\\s?)?([6-9]\\d{2})\\d{4}(\\d{3})/g, (match, prefix, start, end) => {
                return (prefix || "+91 ") + start + "••••" + end;
            });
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

async function captureAppendixA8() {
    console.log("Capturing Appendix A.8 — WhatsApp Integration & Order Confirmation...");

    const adminUser = {
        id: "admin",
        name: "ShopKart Admin",
        email: "admin@shopkart.com",
        role: "admin",
    };

    const adminToken = jwt.sign(
        { id: "admin", email: adminUser.email, role: "admin", name: adminUser.name },
        JWT_SECRET,
        { expiresIn: "7d" }
    );

    const supportChats = [
        {
            chatKey: "order_SK2705759512",
            orderId: "SK2705759512",
            customerName: "Sri",
            customerPhone: "9876543210",
            customerEmail: "customer@example.com",
            status: "Waiting for Admin",
            lastMessage: "I need an update on my order confirmation and invoice delivery.",
            lastMessageTime: new Date().toISOString(),
            unreadAdmin: 1,
            messages: [
                {
                    sender: "customer",
                    text: "Hello, I placed order #SK2705759512. Did the WhatsApp confirmation and invoice go through?",
                    timestamp: new Date(Date.now() - 3600000).toISOString()
                },
                {
                    sender: "system",
                    text: "📲 ShopKart automated WhatsApp confirmation & PDF invoice sent to registered phone.",
                    timestamp: new Date(Date.now() - 3500000).toISOString()
                }
            ]
        }
    ];

    const browser = await puppeteer.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
        defaultViewport: { width: 1440, height: 900 }
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    // 1. Open Admin Support page with active chat thread and trigger WhatsApp Modal
    await page.goto("http://localhost:5173/home", { waitUntil: "networkidle2" });
    await page.evaluate(({ admTok, admUsr, chats }) => {
        localStorage.setItem("adminLoggedIn", "true");
        localStorage.setItem("adminAccess", "admin");
        localStorage.setItem("shopkartAdminToken", admTok);
        localStorage.setItem("shopkartToken", admTok);
        localStorage.setItem("adminUser", JSON.stringify(admUsr));
        localStorage.setItem("shopkartSupportChats", JSON.stringify(chats));
        localStorage.setItem("shopkart_chat_order_SK2705759512", JSON.stringify(chats[0].messages));
    }, { admTok: adminToken, admUsr: adminUser, chats: supportChats });

    await page.goto("http://localhost:5173/admin/support", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 2000));

    // Click on thread if available
    await page.evaluate(() => {
        const threadItem = document.querySelector(".thread-item, .chat-thread, tr, div[class*='thread']");
        if (threadItem) threadItem.click();
    });
    await new Promise(r => setTimeout(r, 800));

    // Click WhatsApp assist button
    const clicked = await page.evaluate(() => {
        const btn = document.querySelector(".whatsapp-assist-btn");
        if (btn) {
            btn.click();
            return true;
        }
        return false;
    });

    console.log("WhatsApp Assist button clicked:", clicked);
    await new Promise(r => setTimeout(r, 1000));
    await page.evaluate(privacyMaskScript);

    const fileA8_01 = path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation_01.png");
    await page.screenshot({ path: fileA8_01, fullPage: false });
    console.log("✅ Saved", fileA8_01);

    // 2. Capture WhatsApp Delivery logs / confirmation screen
    // Visit Order Tracking with genuine WhatsApp delivery notification
    await page.goto("http://localhost:5173/track-order/SK2705759512", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));
    await page.evaluate(privacyMaskScript);

    const fileA8_02 = path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation_02.png");
    await page.screenshot({ path: fileA8_02, fullPage: false });
    console.log("✅ Saved", fileA8_02);

    // Copy primary screenshot
    fs.copyFileSync(fileA8_01, path.join(OUTPUT_DIR, "Appendix_A.8_WhatsApp_OTP_Order_Confirmation.png"));
    console.log("✅ Saved Appendix_A.8_WhatsApp_OTP_Order_Confirmation.png");

    await browser.close();
    console.log("Appendix A.8 complete!");
}

captureAppendixA8().catch(err => {
    console.error("Error capturing Appendix A.8:", err);
    process.exit(1);
});
