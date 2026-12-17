const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");

const OUTPUT_DIR = "E:\\Shortkart vs\\ShopKart_Shipments_Fixed\\shopkart\\documentation\\output_screenshots";

async function recaptureSupport() {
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

    // 1. Setup customer login
    await page.goto("http://localhost:5173/orders", { waitUntil: "networkidle2" });
    await page.evaluate(() => {
        localStorage.clear();
        localStorage.setItem("shopkart-theme", "light");
        document.documentElement.setAttribute("data-theme", "light");
        
        const customer = {
            _id: "6ada3e100b08ac44e0a698ec",
            id: "6ada3e100b08ac44e0a698ec",
            name: "Sriram K",
            email: "sriram@gmail.com",
            phone: "+91 9876543210"
        };
        localStorage.setItem("shopkartUser", JSON.stringify(customer));
        localStorage.setItem("shopkartToken", "mock-token-sriram");
        localStorage.setItem("shopkartOrders", JSON.stringify([
            { orderId: "SK2705759512", id: "SK2705759512", total: 99, status: "Order Placed", date: "23 Oct 2026" },
            { orderId: "SK2705546170", id: "SK2705546170", total: 99, status: "Delivered", date: "23 Oct 2026" }
        ]));
    });

    await page.goto("http://localhost:5173/orders", { waitUntil: "networkidle2" });
    await new Promise(r => setTimeout(r, 1500));

    // Click the floating support chat launcher button
    const launcher = await page.$(".customer-service-launcher-btn");
    if (launcher) {
        await launcher.click();
        await new Promise(r => setTimeout(r, 800));
        console.log("Clicked customer-service-launcher-btn");
    } else {
        console.log("Launcher button not found");
    }

    // Click quick prompt "Where is my order?" if available
    try {
        const quickPill = await page.$(".quick-prompt-pill, .quick-prompt-btn, .quick-action-pill");
        if (quickPill) {
            await quickPill.click();
            await new Promise(r => setTimeout(r, 1200));
        }
    } catch (e) {
        console.log("Quick pill click:", e.message);
    }

    // Privacy masking
    await page.evaluate(() => {
        const phoneRegex = /(?:\+91[\-\s]?)?[6-9]\d{9}/g;
        function maskText(str) {
            return str.replace(phoneRegex, (match) => {
                const cleaned = match.replace(/[\s\-]/g, '');
                return cleaned.slice(0, 4) + '••••' + cleaned.slice(-2);
            });
        }
        function walk(node) {
            if (node.nodeType === Node.TEXT_NODE) {
                if (phoneRegex.test(node.nodeValue)) {
                    node.nodeValue = maskText(node.nodeValue);
                }
            } else if (node.nodeType === Node.ELEMENT_NODE) {
                if (node.tagName === 'INPUT' || node.tagName === 'TEXTAREA') {
                    if (node.value && phoneRegex.test(node.value)) {
                        node.value = maskText(node.value);
                    }
                }
                for (let child of node.childNodes) {
                    walk(child);
                }
            }
        }
        walk(document.body);
    });

    const targetPath02 = path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat_02.png");
    await page.screenshot({ path: targetPath02, fullPage: false });
    
    // Also update Appendix_A.5_Notifications_Support_Chat.png if appropriate
    fs.copyFileSync(targetPath02, path.join(OUTPUT_DIR, "Appendix_A.5_Notifications_Support_Chat.png"));
    console.log("✅ Recaptured Appendix_A.5_Notifications_Support_Chat_02.png & Appendix_A.5_Notifications_Support_Chat.png");

    await browser.close();
}

recaptureSupport().catch(console.error);
