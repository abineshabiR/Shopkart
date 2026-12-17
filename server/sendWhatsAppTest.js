const readline = require("readline");

const {
    startWhatsApp,
    sendWhatsAppMessage,
    getWhatsAppStatus,
} = require("./services/whatsappService");

const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
});

function askQuestion(question) {
    return new Promise((resolve) => {
        rl.question(question, resolve);
    });
}

const delay = (milliseconds) =>
    new Promise((resolve) => setTimeout(resolve, milliseconds));

async function testWhatsApp() {
    try {
        console.log("\n================================");
        console.log(" SHOPKART WHATSAPP MESSAGE TEST");
        console.log("================================\n");

        const phoneNumber = (
            await askQuestion(
                "Enter your WhatsApp number with country code (example: 919876543210): "
            )
        ).trim();

        const normalizedNumber = phoneNumber.replace(/\D/g, "");

        if (!/^\d{10,15}$/.test(normalizedNumber)) {
            throw new Error(
                "Invalid number. Include your country code, without + or spaces."
            );
        }

        console.log("\nStarting WhatsApp connection...");

        await startWhatsApp();

        console.log("Waiting for WhatsApp to become ready...");

        let attempts = 0;

        while (!getWhatsAppStatus().ready && attempts < 90) {
            await delay(1000);
            attempts++;
        }

        if (!getWhatsAppStatus().ready) {
            throw new Error(
                "WhatsApp did not become ready. Check the connection and QR code."
            );
        }

        const message =
            "Hello! This is a test message from ShopKart. " +
            "Your WhatsApp notification connection is working.";

        console.log("\nSending the test message...");

        await sendWhatsAppMessage(normalizedNumber, message);

        console.log("\nSUCCESS: WhatsApp test message sent.");
        console.log("Check your WhatsApp for the message.");
    } catch (error) {
        console.error("\nWhatsApp test failed:", error.message);
    } finally {
        rl.close();
    }
}

testWhatsApp();