const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");

dotenv.config();

const mongoose = require("mongoose");

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");
const productRoutes = require("./routes/productRoutes");
const couponRoutes = require("./routes/couponRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const whatsappRoutes = require("./routes/whatsappRoutes");
const orderRoutes = require("./routes/orderRoutes");
const paymentRoutes = require("./routes/paymentRoutes");
const addressRoutes = require("./routes/addressRoutes");
const supportRoutes = require("./routes/supportRoutes");
const { startWhatsApp, stopWhatsApp } = require("./services/whatsappService");
const { initSupportSocket } = require("./services/supportSocketService");

const app = express();

connectDB();

const allowedOrigins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:3000",
    "https://shopkarrt.netlify.app",
    ...(process.env.CLIENT_URL
        ? process.env.CLIENT_URL.split(",").map((u) => u.trim().replace(/\/+$/, "")).filter(Boolean)
        : []),
];

const previewOriginPatterns = allowedOrigins
    .map((u) => {
        try {
            const parsed = new URL(u);
            if (parsed.hostname.endsWith(".pages.dev")) {
                const escapedHost = parsed.hostname.replace(/\./g, "\\.");
                return new RegExp(`^https:\\/\\/(?:[a-z0-9-]+\\.)*${escapedHost}$`, "i");
            }
            if (parsed.hostname.endsWith(".netlify.app")) {
                const escapedHost = parsed.hostname.replace(/\./g, "\\.");
                return new RegExp(`^https:\\/\\/(?:[a-z0-9-]+--)*${escapedHost}$`, "i");
            }
        } catch {
            // ignore non-URL entries such as "*"
        }
        return null;
    })
    .filter(Boolean);

const isAllowedOrigin = (origin) => {
    if (!origin) return true;
    const normalizedOrigin = String(origin).trim().replace(/\/+$/, "");
    if (allowedOrigins.includes(normalizedOrigin) || allowedOrigins.includes("*")) {
        return true;
    }
    if (previewOriginPatterns.some((pattern) => pattern.test(normalizedOrigin))) {
        return true;
    }
    // Optional preview subdomain support for Cloudflare Pages (*.pages.dev) and Netlify (*.netlify.app)
    if (
        process.env.ALLOW_CLOUDFLARE_PAGES === "true" &&
        /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.pages\.dev$/i.test(normalizedOrigin)
    ) {
        return true;
    }
    if (
        process.env.ALLOW_NETLIFY_PREVIEWS === "true" &&
        /^https:\/\/[a-z0-9-]+(?:--[a-z0-9-]+)*\.netlify\.app$/i.test(normalizedOrigin)
    ) {
        return true;
    }
    // Match local network development origins (e.g., http://192.168.0.104:5173, http://10.x.x.x, http://172.16-31.x.x)
    const localNetworkRegex = /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d+)?$/;
    if (localNetworkRegex.test(normalizedOrigin)) {
        return true;
    }
    // In development only (when CLIENT_URL is not explicitly configured), allow the origin
    if (!process.env.CLIENT_URL && process.env.NODE_ENV !== "production") {
        return true;
    }
    return false;
};

app.use(
    cors({
        origin: (origin, callback) => {
            if (isAllowedOrigin(origin)) {
                return callback(null, true);
            }
            return callback(new Error(`CORS blocked for origin: ${origin}`));
        },
        credentials: true,
    })
);
app.use(express.json({ limit: "2mb" }));

app.use("/api/auth", authRoutes);
app.use("/api/users", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/whatsapp", whatsappRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/support", supportRoutes);

app.get("/", (req, res) => {
    res.json({ success: true, message: "Welcome to ShopKart Server" });
});

app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
        database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    });
});

app.use("/api", (req, res) => {
    res.status(404).json({ success: false, message: "API endpoint not found" });
});

app.use((err, req, res, next) => {
    console.error("Server Error:", err);
    if (err.type === "entity.parse.failed" || err instanceof SyntaxError) {
        return res.status(400).json({ success: false, message: "Invalid JSON payload" });
    }
    if (err.name === "CastError") {
        return res.status(400).json({ success: false, message: "Invalid identifier format" });
    }
    if (err.name === "ValidationError") {
        return res.status(400).json({ success: false, message: err.message });
    }
    if (typeof err.message === "string" && err.message.startsWith("CORS")) {
        return res.status(403).json({ success: false, message: err.message });
    }
    return res.status(err.statusCode || err.status || 500).json({
        success: false,
        message: err.statusCode && err.statusCode < 500 ? err.message : "Internal server error"
    });
});

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, "0.0.0.0", () => {
    console.log("================================");
    console.log("       SHOPKART SERVER");
    console.log("================================");
    console.log(`Server running on port ${PORT}`);
    console.log(`http://localhost:${PORT}`);
    console.log(`Network: http://0.0.0.0:${PORT}`);
    console.log("================================");

    // Start WhatsApp only when enabled (disabled automatically if ENABLE_WHATSAPP=false or on Render Free by default)
    const shouldStartWhatsApp =
        process.env.ENABLE_WHATSAPP === "true" ||
        (process.env.ENABLE_WHATSAPP !== "false" && process.env.RENDER !== "true");

    if (shouldStartWhatsApp) {
        startWhatsApp().catch((error) => {
            console.error("WhatsApp startup failed; API server will remain available:", error.message);
        });
    } else {
        console.log("WhatsApp Web startup skipped (ENABLE_WHATSAPP=false or Render ephemeral runtime). API server ready.");
    }
});

// Initialize Socket.IO for real-time customer support chat synchronization
initSupportSocket(server, isAllowedOrigin);

const gracefulShutdown = async () => {
    console.log("\nShutting down ShopKart server...");
    const forceExitTimeout = setTimeout(() => {
        process.exit(0);
    }, 3000);

    try {
        if (typeof stopWhatsApp === "function") {
            await stopWhatsApp();
        }
    } catch (err) {
        console.warn("Notice: Error stopping WhatsApp during shutdown:", err.message);
    }

    server.close(() => {
        clearTimeout(forceExitTimeout);
        process.exit(0);
    });
};

process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);
process.on("unhandledRejection", (reason) => {
    console.error("Unhandled Promise Rejection:", reason instanceof Error ? reason.stack || reason.message : reason);
});

