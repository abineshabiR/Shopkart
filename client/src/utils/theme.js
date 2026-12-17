/**
 * Theme Manager for ShopKart
 * Supports Light & Dark modes with persistence and system preference detection.
 */

const THEME_STORAGE_KEY = "shopkart-theme";

export function getInitialTheme() {
    if (typeof window === "undefined") return "light";

    try {
        const saved = localStorage.getItem(THEME_STORAGE_KEY);
        if (saved === "light" || saved === "dark") {
            return saved;
        }

        // Respect system preference if not set
        if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
            return "dark";
        }
    } catch {
        // ignore
    }

    return "light";
}

export function applyTheme(theme) {
    if (typeof document === "undefined") return;
    const targetTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", targetTheme);
    try {
        localStorage.setItem(THEME_STORAGE_KEY, targetTheme);
    } catch {}

    window.dispatchEvent(
        new CustomEvent("shopkart-theme-changed", { detail: { theme: targetTheme } })
    );
}

export function toggleTheme() {
    const current = document.documentElement.getAttribute("data-theme") || getInitialTheme();
    const next = current === "dark" ? "light" : "dark";
    applyTheme(next);
    return next;
}

// Self-initialize immediately on script evaluation to prevent theme flashing
if (typeof window !== "undefined") {
    applyTheme(getInitialTheme());
}
