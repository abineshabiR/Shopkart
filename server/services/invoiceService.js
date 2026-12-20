const PDFDocument = require("pdfkit");
const fs = require("fs");
const path = require("path");

const INVOICES_DIR = path.join(__dirname, "../invoices");

// Ensure invoices directory exists
if (!fs.existsSync(INVOICES_DIR)) {
    fs.mkdirSync(INVOICES_DIR, { recursive: true });
}

/**
 * Generate a professional PDF invoice for a ShopKart order.
 * @param {Object} order - Full order object
 * @returns {Promise<string>} Absolute path to the generated PDF file
 */
function generateOrderInvoicePDF(order) {
    return new Promise((resolve, reject) => {
        try {
            const orderId = String(order?.orderId || order?.id || order?._id || `SK${Date.now()}`).trim();
            const customer = order?.customer || order?.user || {};
            const shipping = order?.shippingAddress || {};
            const customerName = String(customer?.name || order?.customerName || shipping?.fullName || "Customer").trim();
            const customerEmail = String(customer?.email || order?.customerEmail || "").trim();
            const customerPhone = String(customer?.phone || order?.customerPhone || shipping?.mobileNumber || shipping?.phone || "").trim();
            const customerAddress = String(customer?.address || order?.address || [shipping?.houseNumber, shipping?.street].filter(Boolean).join(", ") || "").trim();
            const customerCity = String(customer?.city || order?.city || shipping?.city || "").trim();
            const customerState = String(customer?.state || order?.state || shipping?.state || "").trim();
            const customerPincode = String(customer?.pincode || order?.pincode || shipping?.pincode || "").trim();

            const orderDate = order?.createdAt
                ? new Date(order.createdAt).toLocaleDateString("en-IN", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                })
                : new Date().toLocaleDateString("en-IN", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                });

            const paymentMethod = String(order?.paymentMethod || "Online / UPI").toUpperCase();
            const paymentStatus = String(order?.paymentStatus || "Completed").toUpperCase();
            const trackingId = String(order?.trackingId || order?.trackingNumber || "TRK" + Date.now()).trim();

            const products = Array.isArray(order?.products) ? order.products : [];
            const subtotal = Number(order?.subtotalAmount ?? order?.subtotal ?? order?.totalAmount ?? 0);
            const deliveryCost = Number(order?.deliveryCost ?? order?.deliveryFee ?? 0);
            const coinsUsed = Number(order?.rewardCoinsUsed ?? 0);
            const discount = Number(order?.discount ?? order?.couponDiscount ?? 0);
            const finalTotal = Number(order?.totalAmount ?? order?.total ?? Math.max(0, subtotal + deliveryCost - coinsUsed - discount));

            const filePath = path.join(INVOICES_DIR, `ShopKart_Invoice_${orderId}.pdf`);
            const doc = new PDFDocument({ margin: 40, size: "A4" });
            const writeStream = fs.createWriteStream(filePath);

            doc.on("error", reject);
            doc.pipe(writeStream);

            // ----------------------------------------------------
            // 1. BRAND HEADER
            // ----------------------------------------------------
            doc.rect(40, 40, 515, 65).fill("#0f172a");

            doc.fillColor("#ffffff")
                .fontSize(24)
                .font("Helvetica-Bold")
                .text("ShopKart", 60, 55, { continued: true })
                .fontSize(12)
                .font("Helvetica")
                .text("  |  Online Shopping", { align: "left" });

            doc.fontSize(16)
                .font("Helvetica-Bold")
                .fillColor("#38bdf8")
                .text("TAX INVOICE", 40, 60, { align: "right" });

            doc.fontSize(9)
                .font("Helvetica")
                .fillColor("#94a3b8")
                .text("Original for Recipient", 40, 80, { align: "right" });

            // ----------------------------------------------------
            // 2. ORDER & CUSTOMER METADATA
            // ----------------------------------------------------
            const topMetaY = 120;
            doc.rect(40, topMetaY, 250, 100).fillAndStroke("#f8fafc", "#e2e8f0");
            doc.rect(305, topMetaY, 250, 100).fillAndStroke("#f8fafc", "#e2e8f0");

            // Left Box: Billed To
            doc.fillColor("#0f172a")
                .font("Helvetica-Bold")
                .fontSize(10)
                .text("BILLED TO / CUSTOMER DETAILS", 52, topMetaY + 10);

            doc.font("Helvetica-Bold")
                .fontSize(9)
                .text(customerName || "Customer", 52, topMetaY + 26);

            doc.font("Helvetica")
                .fontSize(8)
                .fillColor("#475569")
                .text(customerEmail ? `Email: ${customerEmail}` : "Email: Not provided", 52, topMetaY + 40)
                .text(customerPhone ? `Phone: +91 ${customerPhone}` : "Phone: Not provided", 52, topMetaY + 52)
                .text(
                    `Address: ${customerAddress || ""}${customerCity ? ", " + customerCity : ""}${customerState ? ", " + customerState : ""}${customerPincode ? " - " + customerPincode : ""}`,
                    52,
                    topMetaY + 64,
                    { width: 230 }
                );

            // Right Box: Order Details
            doc.fillColor("#0f172a")
                .font("Helvetica-Bold")
                .fontSize(10)
                .text("INVOICE & ORDER SUMMARY", 317, topMetaY + 10);

            doc.font("Helvetica")
                .fontSize(8)
                .fillColor("#475569")
                .text("Invoice Number:", 317, topMetaY + 26)
                .text("Order ID:", 317, topMetaY + 38)
                .text("Order Date:", 317, topMetaY + 50)
                .text("Payment Mode:", 317, topMetaY + 62)
                .text("Tracking ID:", 317, topMetaY + 74);

            doc.font("Helvetica-Bold")
                .fillColor("#0f172a")
                .text(`INV-${orderId}`, 400, topMetaY + 26)
                .text(orderId, 400, topMetaY + 38)
                .text(orderDate, 400, topMetaY + 50)
                .text(`${paymentMethod} (${paymentStatus})`, 400, topMetaY + 62)
                .text(trackingId, 400, topMetaY + 74);

            // ----------------------------------------------------
            // 3. PRODUCTS TABLE
            // ----------------------------------------------------
            const tableTop = 235;

            // Table Header Bar
            doc.rect(40, tableTop, 515, 22).fill("#1e293b");

            doc.fillColor("#ffffff")
                .font("Helvetica-Bold")
                .fontSize(8.5)
                .text("#", 48, tableTop + 6)
                .text("PRODUCT DESCRIPTION", 75, tableTop + 6)
                .text("QTY", 330, tableTop + 6, { width: 40, align: "center" })
                .text("UNIT PRICE (INR)", 380, tableTop + 6, { width: 80, align: "right" })
                .text("TOTAL (INR)", 470, tableTop + 6, { width: 75, align: "right" });

            let currentY = tableTop + 24;

            if (products.length === 0) {
                doc.rect(40, currentY, 515, 25).fillAndStroke("#ffffff", "#e2e8f0");
                doc.fillColor("#64748b")
                    .font("Helvetica")
                    .fontSize(9)
                    .text("General Merchandise Order", 75, currentY + 7);
                doc.text("1", 330, currentY + 7, { width: 40, align: "center" });
                doc.text(`Rs. ${finalTotal.toFixed(2)}`, 380, currentY + 7, { width: 80, align: "right" });
                doc.text(`Rs. ${finalTotal.toFixed(2)}`, 470, currentY + 7, { width: 75, align: "right" });
                currentY += 25;
            } else {
                products.forEach((item, index) => {
                    const rowHeight = 24;
                    if (currentY + rowHeight > 640) {
                        doc.addPage();
                        currentY = 50;
                    }
                    const isEven = index % 2 === 0;

                    doc.rect(40, currentY, 515, rowHeight).fillAndStroke(isEven ? "#ffffff" : "#f8fafc", "#f1f5f9");

                    const name = String(item?.name || item?.title || `Item #${index + 1}`).slice(0, 45);
                    const qty = Number(item?.quantity || 1);
                    const price = Number(item?.price || 0);
                    const lineTotal = price * qty;

                    doc.fillColor("#0f172a")
                        .font("Helvetica")
                        .fontSize(8)
                        .text(String(index + 1), 48, currentY + 7)
                        .font("Helvetica-Bold")
                        .text(name, 75, currentY + 7, { width: 245, ellipsis: true })
                        .font("Helvetica")
                        .text(String(qty), 330, currentY + 7, { width: 40, align: "center" })
                        .text(`Rs. ${price.toFixed(2)}`, 380, currentY + 7, { width: 80, align: "right" })
                        .text(`Rs. ${lineTotal.toFixed(2)}`, 470, currentY + 7, { width: 75, align: "right" });

                    currentY += rowHeight;
                });
            }

            // ----------------------------------------------------
            // 4. SUMMARY / TOTALS SECTION
            // ----------------------------------------------------
            if (currentY + 130 > 700) {
                doc.addPage();
                currentY = 50;
            }
            const summaryY = currentY + 15;
            const summaryBoxX = 305;
            const summaryBoxWidth = 250;
            const hasCoins = coinsUsed > 0;
            const hasDiscount = discount > 0;
            const extraRowsHeight = (hasCoins ? 14 : 0) + (hasDiscount ? 14 : 0);
            const summaryHeight = 82 + extraRowsHeight;

            doc.rect(summaryBoxX, summaryY, summaryBoxWidth, summaryHeight).fillAndStroke("#f8fafc", "#cbd5e1");

            doc.fillColor("#475569")
                .font("Helvetica")
                .fontSize(8.5)
                .text("Subtotal:", summaryBoxX + 15, summaryY + 10)
                .text("Delivery Charges:", summaryBoxX + 15, summaryY + 24);

            doc.font("Helvetica-Bold")
                .fillColor("#0f172a")
                .text(`Rs. ${subtotal.toFixed(2)}`, summaryBoxX + 120, summaryY + 10, { width: 115, align: "right" })
                .text(deliveryCost > 0 ? `Rs. ${deliveryCost.toFixed(2)}` : "FREE", summaryBoxX + 120, summaryY + 24, { width: 115, align: "right" });

            let offsetY = summaryY + 38;
            if (hasCoins) {
                doc.fillColor("#16a34a")
                    .font("Helvetica")
                    .text(`Reward Coins Discount:`, summaryBoxX + 15, offsetY);
                doc.font("Helvetica-Bold")
                    .text(`- Rs. ${coinsUsed.toFixed(2)}`, summaryBoxX + 120, offsetY, { width: 115, align: "right" });
                offsetY += 14;
            }
            if (hasDiscount) {
                doc.fillColor("#16a34a")
                    .font("Helvetica")
                    .text(`Coupon Discount:`, summaryBoxX + 15, offsetY);
                doc.font("Helvetica-Bold")
                    .text(`- Rs. ${discount.toFixed(2)}`, summaryBoxX + 120, offsetY, { width: 115, align: "right" });
                offsetY += 14;
            }

            const dividerY = offsetY + 4;
            doc.moveTo(summaryBoxX + 10, dividerY).lineTo(summaryBoxX + summaryBoxWidth - 10, dividerY).stroke("#cbd5e1");

            // Final Total Highlight
            const totalBoxY = dividerY + 4;
            doc.rect(summaryBoxX, totalBoxY, summaryBoxWidth, 32).fill("#0f172a");

            doc.fillColor("#ffffff")
                .font("Helvetica-Bold")
                .fontSize(10)
                .text("TOTAL AMOUNT:", summaryBoxX + 15, totalBoxY + 10);

            doc.fillColor("#38bdf8")
                .font("Helvetica-Bold")
                .fontSize(11)
                .text(`INR ${finalTotal.toFixed(2)}`, summaryBoxX + 120, totalBoxY + 9, { width: 115, align: "right" });

            // ----------------------------------------------------
            // 5. FOOTER & DECLARATION
            // ----------------------------------------------------
            const footerY = 720;

            doc.rect(40, footerY, 515, 1).fill("#e2e8f0");

            doc.fillColor("#64748b")
                .font("Helvetica")
                .fontSize(8)
                .text("Terms & Conditions:", 40, footerY + 10)
                .text("1. All disputes are subject to Bangalore jurisdiction.", 40, footerY + 20)
                .text("2. Goods once delivered are covered under ShopKart 7-day return policy.", 40, footerY + 30)
                .text("This is an electronically generated tax invoice. No signature required.", 40, footerY + 45, { align: "center" })
                .font("Helvetica-Bold")
                .fillColor("#0f172a")
                .text("Thank you for shopping with ShopKart!", 40, footerY + 58, { align: "center" });

            doc.end();

            writeStream.on("finish", () => {
                resolve(filePath);
            });

            writeStream.on("error", (err) => {
                reject(err);
            });
        } catch (error) {
            reject(error);
        }
    });
}

module.exports = {
    generateOrderInvoicePDF,
    INVOICES_DIR,
};
