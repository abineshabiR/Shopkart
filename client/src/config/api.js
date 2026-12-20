/**
 * Centralized API configuration for ShopKart Client.
 *
 * In production, uses the VITE_API_URL environment variable.
 * In local development and LAN testing, dynamically uses the browser's hostname
 * (e.g. "localhost" on desktop, or the LAN IP like "192.168.0.104" on mobile)
 * so that devices accessing the frontend over Wi-Fi reach the backend port 5000
 * without hardcoding IP addresses or routing requests to the phone's localhost.
 */

const isLocalHostName = (host) =>
    host === "localhost" || host === "127.0.0.1" || host === "::1";

const PRODUCTION_FALLBACK_API_URL = "https://shopkart-lgh8.onrender.com";

const getApiBaseUrl = () => {
    const browserHost =
        typeof window !== "undefined" && window.location?.hostname
            ? window.location.hostname
            : "";
    const browserProtocol =
        typeof window !== "undefined" && window.location?.protocol === "https:"
            ? "https:"
            : "http:";

    // 1. Explicit environment variable takes precedence, EXCEPT rewrite localhost -> LAN host on remote/mobile devices
    const envUrl = import.meta.env.VITE_API_URL ? String(import.meta.env.VITE_API_URL).trim() : "";
    if (envUrl) {
        try {
            const parsed = new URL(envUrl);
            if (browserHost && !isLocalHostName(browserHost) && isLocalHostName(parsed.hostname)) {
                parsed.hostname = browserHost;
                return parsed.toString().replace(/\/+$/, "");
            }
            return envUrl.replace(/\/+$/, "");
        } catch {
            return envUrl.replace(/\/+$/, "");
        }
    }

    // 2. Hosted Netlify fallback if VITE_API_URL was omitted in site build settings
    if (browserHost && /\.netlify\.app$/i.test(browserHost)) {
        return PRODUCTION_FALLBACK_API_URL;
    }

    // 3. In local desktop/LAN browser environments, connect to backend port 5000 on the same host
    if (browserHost) {
        return `${browserProtocol}//${browserHost}:5000`;
    }

    // 4. Fallback for SSR / Node environments
    return "http://localhost:5000";
};

const rawApiUrl = getApiBaseUrl();

// Ensure no trailing slash for clean endpoint concatenation
export const API_BASE_URL = rawApiUrl.replace(/\/+$/, "");

export default API_BASE_URL;

