import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
    ShieldCheck,
    Lock,
    ArrowLeft,
    AlertCircle,
    CheckCircle2,
    Loader2,
    ShoppingBag,
    Smartphone,
} from "lucide-react";

import API_BASE_URL from "../../config/api";
import "./Auth.css";
import "./HomeFooter.css";

export default function ForgotPasswordOtp() {
    const location = useLocation();
    const navigate = useNavigate();

    const email = location.state?.email || "";
    const [phone, setPhone] = useState(location.state?.phone || "");
    const [otp, setOtp] = useState("");
    const [message, setMessage] = useState("");
    const [isError, setIsError] = useState(false);
    const [loading, setLoading] = useState(false);
    const [resending, setResending] = useState(false);

    // Timers
    const [timeLeft, setTimeLeft] = useState(60);
    const [resendCooldown, setResendCooldown] = useState(30);

    // Guard if navigated without state
    useEffect(() => {
        if (!email) {
            navigate("/forgot-password", { replace: true });
        }
    }, [email, navigate]);

    // OTP validity countdown (60s)
    useEffect(() => {
        if (timeLeft <= 0) return;
        const timer = setInterval(() => {
            setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => clearInterval(timer);
    }, [timeLeft]);

    // Resend button cooldown (30s)
    useEffect(() => {
        if (resendCooldown <= 0) return;
        const timer = setInterval(() => {
            setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => clearInterval(timer);
    }, [resendCooldown]);

    // Handle OTP Verification
    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        setMessage("");
        setIsError(false);

        const cleanOtp = otp.trim();
        if (cleanOtp.length !== 6) {
            setMessage("Please enter the complete 6-digit verification code.");
            setIsError(true);
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/verify-forgot-password-otp`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email,
                    otp: cleanOtp,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Invalid or expired OTP code.");
            }

            // Navigate to Reset Password
            navigate("/reset-password", {
                replace: true,
                state: { email },
            });
        } catch (err) {
            console.error("Forgot password OTP error:", err);
            setMessage(err.message || "OTP verification failed. Please try again.");
            setIsError(true);
        } finally {
            setLoading(false);
        }
    };

    // Handle Resend OTP
    const handleResendOtp = async () => {
        if (resendCooldown > 0 || resending) return;
        setMessage("");
        setIsError(false);
        setResending(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/resend-forgot-password-otp`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ email }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Unable to resend OTP.");
            }

            setMessage("A new verification code has been dispatched to your WhatsApp.");
            setIsError(false);
            setTimeLeft(60);
            setResendCooldown(30);
            if (data.phone) setPhone(data.phone);
        } catch (err) {
            console.error("Resend OTP error:", err);
            setMessage(err.message || "Failed to resend OTP code.");
            setIsError(true);
        } finally {
            setResending(false);
        }
    };

    return (
        <div className="auth-page-wrapper">
            <header className="auth-top-bar">
                <Link to="/home" className="auth-brand-logo" title="Back to ShopKart Home">
                    <ShoppingBag size={22} />
                    <span>ShopKart</span>
                </Link>
                <div className="auth-brand-badge">
                    <ShieldCheck size={15} />
                    <span>Identity Verification</span>
                </div>
            </header>

            <main className="auth-main-container">
                <div className="auth-card-box">
                    <div className="auth-header">
                        <div className="auth-header-icon">
                            <Lock size={24} />
                        </div>
                        <h1>Verify Recovery Code</h1>
                        <p>We sent a 6-digit verification code via WhatsApp to your registered phone number.</p>
                    </div>

                    {phone && (
                        <div style={{ textAlign: "center" }}>
                            <div className="otp-destination-badge">
                                <Smartphone size={14} />
                                <span>Sent to +91 {phone.slice(0, 2)}******{phone.slice(-2)}</span>
                            </div>
                        </div>
                    )}

                    {message && (
                        <div className={`auth-alert-banner ${isError ? "error" : "success"}`} role="alert">
                            {isError ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
                            <span>{message}</span>
                        </div>
                    )}

                    <form onSubmit={handleVerifyOtp} className="auth-form-layout" noValidate>
                        <div className="auth-form-group">
                            <label htmlFor="recovery-otp">
                                <span>6-Digit Verification Code <span className="auth-required-asterisk">*</span></span>
                            </label>
                            <input
                                id="recovery-otp"
                                type="text"
                                inputMode="numeric"
                                placeholder="------"
                                maxLength={6}
                                value={otp}
                                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                className="auth-input-field otp-digit-input"
                                disabled={loading}
                                autoFocus
                                required
                            />
                        </div>

                        <div className="otp-timer-row">
                            <span>
                                Code expires in:{" "}
                                <span className="otp-countdown-val">
                                    00:{timeLeft.toString().padStart(2, "0")}
                                </span>
                            </span>
                            <button
                                type="button"
                                className="otp-resend-btn"
                                onClick={handleResendOtp}
                                disabled={resendCooldown > 0 || resending}
                            >
                                {resending ? "Sending..." : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend OTP"}
                            </button>
                        </div>

                        <button
                            type="submit"
                            className="auth-submit-btn"
                            disabled={loading || otp.trim().length !== 6}
                        >
                            {loading ? (
                                <>
                                    <Loader2 size={18} className="auth-spin-icon" />
                                    <span>Verifying Code...</span>
                                </>
                            ) : (
                                <>
                                    <ShieldCheck size={18} />
                                    <span>Verify &amp; Reset Password</span>
                                </>
                            )}
                        </button>
                    </form>

                    <div className="auth-card-footer">
                        <Link to="/forgot-password" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                            <ArrowLeft size={15} />
                            <span>Change Email Address</span>
                        </Link>
                    </div>
                </div>
            </main>

            <AuthFooter />
        </div>
    );
}

function AuthFooter() {
    return (
        <footer className="home-footer">
            <div className="home-footer-inner">
                <div className="home-footer-bottom">
                    <p className="home-footer-copyright">&copy; 2026 ShopKart. All rights reserved.</p>
                </div>
            </div>
        </footer>
    );
}