import API_BASE_URL from "../config/api";

/**
 * Universal Invoice Downloader for ShopKart.
 * Supports Desktop browsers, Android (Chrome/Firefox/Samsung Internet/WebView), and iOS (Safari/Chrome).
 *
 * @param {Object} options
 * @param {string} options.orderId - The order identifier (e.g. SK-12345 or MongoDB ObjectId)
 * @param {string} [options.token] - Optional auth token override; if omitted, checks localStorage
 * @param {boolean} [options.isAdmin] - Whether this is being invoked from an admin context
 * @returns {Promise<{ success: boolean, message?: string }>}
 */
export async function downloadOrderInvoice({ orderId, token, isAdmin = false }) {
    if (!orderId) {
        return {
            success: false,
            message: "A valid Order ID is required to download the tax invoice."
        };
    }

    const cleanOrderId = String(orderId).trim();
    const authToken = token ||
        (isAdmin
            ? (localStorage.getItem("shopkartAdminToken") || localStorage.getItem("shopkartToken"))
            : (localStorage.getItem("shopkartToken") || localStorage.getItem("shopkartAdminToken")));

    if (!authToken) {
        return {
            success: false,
            message: "Authentication is required. Please log in to download your tax invoice."
        };
    }

    const filename = `ShopKart_Invoice_${cleanOrderId}.pdf`;
    const targetUrl = `${API_BASE_URL}/api/orders/${encodeURIComponent(cleanOrderId)}/invoice`;

    try {
        const response = await fetch(targetUrl, {
            headers: {
                Authorization: `Bearer ${authToken}`,
                Accept: "application/pdf, application/json",
            },
        });

        if (!response.ok) {
            let errorMsg = `Unable to download invoice (Server code ${response.status})`;
            try {
                const errData = await response.json();
                if (errData && errData.message) {
                    errorMsg = errData.message;
                }
            } catch {
                // Non-JSON response
            }
            return { success: false, message: errorMsg };
        }

        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/pdf") && !contentType.includes("octet-stream")) {
            try {
                const jsonCheck = await response.json();
                return {
                    success: false,
                    message: jsonCheck.message || "Invalid invoice response received from server."
                };
            } catch {
                // Continue to blob
            }
        }

        const blob = await response.blob();
        if (!blob || blob.size === 0) {
            return {
                success: false,
                message: "Invoice file received is empty. Please contact support."
            };
        }

        // Verify PDF magic header bytes
        const headerSlice = await blob.slice(0, 5).text();
        if (headerSlice !== "%PDF-") {
            try {
                const textBody = await blob.text();
                const parsed = JSON.parse(textBody);
                return {
                    success: false,
                    message: parsed.message || "The server returned an error instead of a PDF invoice."
                };
            } catch {
                // If it doesn't parse as JSON, but is not %PDF-
                console.warn("Blob does not start with standard PDF header:", headerSlice);
            }
        }

        const blobUrl = window.URL.createObjectURL(blob);

        // Detect iOS (Safari/Chrome on iOS)
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
            (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = filename;

        // On iOS Safari, target="_blank" allows direct viewing in Safari's native PDF reader
        // which includes the native Share / Save to Files / Print options.
        if (isIOS) {
            a.target = "_blank";
            a.rel = "noopener noreferrer";
        }

        document.body.appendChild(a);
        a.click();
        a.remove();

        // CRITICAL FOR MOBILE: Defer URL revocation so mobile download manager has time to stream it!
        // Instant revocation cancels the download on Android and iOS WebKit!
        setTimeout(() => {
            try {
                window.URL.revokeObjectURL(blobUrl);
            } catch {
                // Ignored
            }
        }, 60000);

        return { success: true };
    } catch (err) {
        console.error("Invoice download exception:", err);
        return {
            success: false,
            message: err.message || "Network error while downloading tax invoice. Please check your connection."
        };
    }
}

/**
 * Returns a direct authenticated URL for opening the invoice directly in a browser tab.
 * Uses query parameter authentication supported by optionalToken on the backend.
 *
 * @param {string} orderId
 * @param {string} [token]
 * @returns {string}
 */
export function getInvoiceDirectUrl(orderId, token) {
    const cleanOrderId = String(orderId || "").trim();
    const authToken = token || localStorage.getItem("shopkartToken") || localStorage.getItem("shopkartAdminToken") || "";
    return `${API_BASE_URL}/api/orders/${encodeURIComponent(cleanOrderId)}/invoice?token=${encodeURIComponent(authToken)}`;
}
