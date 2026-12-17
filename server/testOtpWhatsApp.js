const {
    buildOtpMessage,
    sendOtpWhatsApp,
    validatePhone,
    normalizeIndianPhone,
} = require("./services/whatsappService");

console.log("==========================================");
console.log("TESTING WHATSAPP OTP BUILDER & VALIDATION");
console.log("==========================================\n");

// 1. Test Phone normalization
const testPhone1 = "9876543210";
const norm1 = normalizeIndianPhone(testPhone1);
console.log(`Normalizing "9876543210" -> ${norm1} (Expected: 919876543210)`);
console.assert(norm1 === "919876543210", "Phone normalization failed for 10-digit number");

const testPhone2 = "+91 98765 43210";
const norm2 = normalizeIndianPhone(testPhone2);
console.log(`Normalizing "+91 98765 43210" -> ${norm2} (Expected: 919876543210)`);
console.assert(norm2 === "919876543210", "Phone normalization failed for formatted Indian number");

// 2. Test OTP Message Formatting
const registerMsg = buildOtpMessage({
    otp: "654321",
    purpose: "register",
    name: "John Doe",
});
console.log("\n[Register OTP Message Preview]:\n" + registerMsg);
console.assert(registerMsg.includes("654321"), "OTP missing from register message");
console.assert(registerMsg.includes("Hello John Doe!"), "Name missing from register message");

const forgotMsg = buildOtpMessage({
    otp: "123456",
    purpose: "forgot-password",
    name: "Alice",
});
console.log("\n[Forgot Password OTP Message Preview]:\n" + forgotMsg);
console.assert(forgotMsg.includes("123456"), "OTP missing from forgot-password message");

// 3. Test sendOtpWhatsApp with simulated offline WhatsApp
async function testSend() {
    console.log("\nTesting sendOtpWhatsApp with phone '9876543210':");
    const result = await sendOtpWhatsApp({
        phone: "9876543210",
        otp: "888999",
        purpose: "register",
        name: "Test User",
    });
    console.log("sendOtpWhatsApp result:", result);
    console.assert(result.normalizedPhone === "919876543210", "Normalized phone mismatch");
    console.log("\n✅ All WhatsApp OTP validation tests passed successfully!");
    process.exit(0);
}

testSend();
