/**
 * Centralized API configuration for ShopKart Client.
 *
 * In production, uses the VITE_API_URL environment variable.
 * In local development and LAN testing, dynamically uses the browser's hostname
 * (e.g. "localhost" on desktop, or the LAN IP like "192.168.0.104" on mobile)
 * so that devices accessing the frontend over Wi-Fi reach the backend port 5000
 * without hardcoding IP addresses or routing requests to the phone's localhost.
 */

const getApiBaseUrl = () => {
    // 1. Explicit environment variable takes precedence (production hosting / custom config)
    if (import.meta.env.VITE_API_URL) {
        return import.meta.env.VITE_API_URL;
    }

    // 2. In browser environments, connect to backend port 5000 on the same host
    if (typeof window !== "undefined" && window.location?.hostname) {
        return `http://${window.location.hostname}:5000`;
    }

    // 3. Fallback for SSR / Node environments
    return "http://localhost:5000";
};

const rawApiUrl = getApiBaseUrl();

// Ensure no trailing slash for clean endpoint concatenation
export const API_BASE_URL = rawApiUrl.replace(/\/+$/, "");

export default API_BASE_URL;

