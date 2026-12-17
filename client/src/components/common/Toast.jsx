import { useEffect, useState } from "react";
import { CheckCircle, AlertCircle, Info, AlertTriangle, X } from "lucide-react";
import "./Toast.css";

// Global dispatcher to show toasts from anywhere
export function showToast(message, type = "success", duration = 3500) {
    if (typeof window !== "undefined") {
        window.dispatchEvent(
            new CustomEvent("shopkart-toast", {
                detail: {
                    id: `${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
                    message,
                    type, // "success" | "error" | "info" | "warning"
                    duration,
                },
            })
        );
    }
}

export function ToastContainer() {
    const [toasts, setToasts] = useState([]);

    useEffect(() => {
        const handleToast = (event) => {
            const newToast = event.detail;
            if (!newToast || !newToast.message) return;

            setToasts((prev) => {
                // Deduplicate if identical message is already showing
                const isDuplicate = prev.some(
                    (t) => t.message === newToast.message && Date.now() - t.timestamp < 1500
                );
                if (isDuplicate) return prev;

                return [
                    ...prev.slice(-3), // keep maximum 4 active toasts to avoid clutter
                    { ...newToast, timestamp: Date.now() },
                ];
            });

            // Auto-dismiss
            const timer = setTimeout(() => {
                setToasts((prev) => prev.filter((t) => t.id !== newToast.id));
            }, newToast.duration || 3500);

            return () => clearTimeout(timer);
        };

        window.addEventListener("shopkart-toast", handleToast);
        return () => window.removeEventListener("shopkart-toast", handleToast);
    }, []);

    const removeToast = (id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    };

    if (toasts.length === 0) return null;

    const renderIcon = (type) => {
        switch (type) {
            case "error":
                return <AlertCircle className="toast-icon error" size={18} />;
            case "warning":
                return <AlertTriangle className="toast-icon warning" size={18} />;
            case "info":
                return <Info className="toast-icon info" size={18} />;
            case "success":
            default:
                return <CheckCircle className="toast-icon success" size={18} />;
        }
    };

    return (
        <div className="shopkart-toast-container" aria-live="polite">
            {toasts.map((toast) => (
                <div key={toast.id} className={`shopkart-toast-item toast-${toast.type || "success"}`}>
                    <div className="toast-icon-wrapper">{renderIcon(toast.type)}</div>
                    <div className="toast-message">{toast.message}</div>
                    <button
                        type="button"
                        className="toast-close-btn"
                        onClick={() => removeToast(toast.id)}
                        aria-label="Dismiss notification"
                    >
                        <X size={14} />
                    </button>
                </div>
            ))}
        </div>
    );
}

export default ToastContainer;
