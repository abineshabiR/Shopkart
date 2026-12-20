import { io } from "socket.io-client";
import API_BASE_URL from "../config/api";

const sockets = {
    customer: null,
    admin: null,
};

const activeTokens = {
    customer: null,
    admin: null,
};

const statusListeners = new Set();
const currentStatuses = {
    customer: "disconnected",
    admin: "disconnected",
};

function setSocketStatus(role, status) {
    const normalizedRole = role === "admin" ? "admin" : "customer";
    currentStatuses[normalizedRole] = status;
    statusListeners.forEach((cb) => {
        try {
            cb({ role: normalizedRole, status });
        } catch {
            // ignore
        }
    });
}

export function getSocketStatus(role = "customer") {
    const normalizedRole = role === "admin" ? "admin" : "customer";
    if (typeof navigator !== "undefined" && !navigator.onLine) {
        return "disconnected";
    }
    const sock = sockets[normalizedRole];
    if (sock?.connected) return "connected";
    return currentStatuses[normalizedRole] || "disconnected";
}

function decodeJwtPayload(token) {
    try {
        if (!token || typeof token !== "string") return null;
        const parts = token.split(".");
        if (parts.length !== 3) return null;
        const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
        return JSON.parse(atob(base64));
    } catch {
        return null;
    }
}

export function getRoleAuthToken(role = "customer") {
    try {
        if (role === "admin") {
            const adminTok = localStorage.getItem("shopkartAdminToken");
            if (adminTok) return adminTok;
            const fallback = localStorage.getItem("shopkartToken");
            const payload = decodeJwtPayload(fallback);
            return payload?.role === "admin" ? fallback : null;
        }

        const custTok = localStorage.getItem("shopkartCustomerToken");
        if (custTok) return custTok;

        const tok = localStorage.getItem("shopkartToken");
        if (tok) {
            const payload = decodeJwtPayload(tok);
            if (payload?.role !== "admin") return tok;
        }
    } catch {
        // ignore storage access issues
    }
    return null;
}

function notifyStatus(role, status) {
    setSocketStatus(role, status);
}

/**
 * Retrieve or initialize a role-isolated Socket.IO connection.
 */
export function getSupportSocket(role = "customer") {
    const normalizedRole = role === "admin" ? "admin" : "customer";
    const token = getRoleAuthToken(normalizedRole);

    if (sockets[normalizedRole]) {
        // If auth token changed (login / logout / account switch), reconnect with new token
        if (activeTokens[normalizedRole] !== token) {
            sockets[normalizedRole].auth = { token: token || "" };
            activeTokens[normalizedRole] = token;
            notifyStatus(normalizedRole, "connecting");
            if (sockets[normalizedRole].connected) {
                sockets[normalizedRole].disconnect();
            }
            sockets[normalizedRole].connect();
        }
        return sockets[normalizedRole];
    }

    notifyStatus(normalizedRole, "connecting");

    const socket = io(API_BASE_URL, {
        auth: { token: token || "" },
        transports: ["websocket", "polling"],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        timeout: 10000,
    });

    activeTokens[normalizedRole] = token;
    sockets[normalizedRole] = socket;

    socket.on("connect", () => {
        notifyStatus(normalizedRole, "connected");
    });

    socket.on("disconnect", (reason) => {
        if (reason === "io client disconnect" || reason === "io server disconnect") {
            notifyStatus(normalizedRole, "disconnected");
        } else {
            notifyStatus(normalizedRole, navigator.onLine ? "reconnecting" : "disconnected");
        }
    });

    socket.io.on("reconnect_attempt", () => {
        notifyStatus(normalizedRole, navigator.onLine ? "reconnecting" : "disconnected");
    });

    socket.io.on("reconnect", () => {
        notifyStatus(normalizedRole, "connected");
    });

    socket.io.on("reconnect_failed", () => {
        notifyStatus(normalizedRole, "disconnected");
    });

    socket.on("connect_error", () => {
        notifyStatus(normalizedRole, "disconnected");
    });

    return socket;
}

export function refreshSupportSocketAuth(role = "customer") {
    const normalizedRole = role === "admin" ? "admin" : "customer";
    if (!sockets[normalizedRole]) return;
    getSupportSocket(normalizedRole);
}

export function disconnectSupportSocket(role = "customer") {
    const normalizedRole = role === "admin" ? "admin" : "customer";
    const socket = sockets[normalizedRole];
    if (socket) {
        socket.removeAllListeners();
        socket.disconnect();
        sockets[normalizedRole] = null;
        activeTokens[normalizedRole] = null;
    }
    notifyStatus(normalizedRole, "disconnected");
}

export function joinChatRoom(chatKey, role = "customer", onJoinError = null) {
    if (!chatKey) return () => {};
    const socket = getSupportSocket(role);
    const emitJoin = () => {
        socket.emit("support:join", { chatKey }, (ack) => {
            if (ack && ack.ok === false && typeof onJoinError === "function") {
                onJoinError(ack.error || "Unable to join live support room.");
            }
        });
    };
    if (socket.connected) {
        emitJoin();
    }
    const onConnect = () => {
        emitJoin();
    };
    socket.on("connect", onConnect);
    return () => {
        socket.off("connect", onConnect);
        if (socket.connected) {
            socket.emit("support:leave", { chatKey });
        }
    };
}

export function emitTypingIndicator(chatKey, isTyping, role = "customer") {
    if (!chatKey) return;
    const socket = getSupportSocket(role);
    if (socket.connected) {
        socket.emit("support:typing", { chatKey, isTyping: Boolean(isTyping) });
    }
}

export function subscribeToSocketStatus(callback, roleFilter = null) {
    if (typeof callback !== "function") return () => {};
    statusListeners.add(callback);
    // Immediately emit current connection state so newly mounted components never assume connected/disconnected
    const rolesToEmit = roleFilter ? [roleFilter === "admin" ? "admin" : "customer"] : ["customer", "admin"];
    rolesToEmit.forEach((r) => {
        try {
            callback({ role: r, status: getSocketStatus(r) });
        } catch {
            // ignore
        }
    });
    return () => {
        statusListeners.delete(callback);
    };
}
