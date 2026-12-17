const jwt = require("jsonwebtoken");

/**
 * Authentication Middleware
 * Validates JWT token from Authorization header (Bearer token).
 * Sets req.user = { id, email, role, name }
 */
const verifyToken = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || req.headers.Authorization;
        let token = null;

        if (authHeader && authHeader.startsWith("Bearer ")) {
            token = authHeader.slice(7).trim();
        } else if (req.headers["x-auth-token"]) {
            token = String(req.headers["x-auth-token"]).trim();
        } else if (req.query?.token) {
            token = String(req.query.token).trim();
        }

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication token is required.",
            });
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET || "shopkart_secret_key"
        );

        req.user = decoded;
        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token.",
        });
    }
};

/**
 * Admin Authorization Middleware
 * Ensures the authenticated user has role: "admin".
 */
const requireAdmin = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Access denied. Admin privileges required.",
        });
    }
    next();
};

/**
 * Optional Authentication Middleware
 * Attaches req.user if token is present and valid, but does not block unauthenticated requests.
 */
const optionalToken = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || req.headers.Authorization;
        let token = null;

        if (authHeader && authHeader.startsWith("Bearer ")) {
            token = authHeader.slice(7).trim();
        } else if (req.headers["x-auth-token"]) {
            token = String(req.headers["x-auth-token"]).trim();
        } else if (req.query?.token) {
            token = String(req.query.token).trim();
        }

        if (token) {
            const decoded = jwt.verify(
                token,
                process.env.JWT_SECRET || "shopkart_secret_key"
            );
            req.user = decoded;
        } else {
            req.user = null;
        }
    } catch {
        req.user = null;
    }
    next();
};

module.exports = {
    verifyToken,
    requireAdmin,
    optionalToken,
};
