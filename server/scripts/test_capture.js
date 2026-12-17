const puppeteer = require("puppeteer");
const path = require("path");
const fs = require("fs");

const OUTPUT_DIR = path.resolve(__dirname, "../../documentation/output_screenshots");

if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

async function testCapture() {
    console.log("Launching Puppeteer...");
    const browser = await puppeteer.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
        defaultViewport: { width: 1440, height: 900, deviceScaleFactor: 1 },
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });

    console.log("Navigating to Home Page...");
    await page.goto("http://localhost:5173/home", { waitUntil: "networkidle2", timeout: 30000 });
    await new Promise((r) => setTimeout(r, 2000));

    const homeFile = path.join(OUTPUT_DIR, "Appendix_A.1_Home_Page.png");
    await page.screenshot({ path: homeFile, fullPage: false });
    console.log("Captured:", homeFile);

    await browser.close();
}

testCapture().catch((err) => {
    console.error("Test capture error:", err);
    process.exit(1);
});
