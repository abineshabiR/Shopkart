import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
    KeyRound,
    Lock,
    Eye,
    EyeOff,
    AlertCircle,
    CheckCircle2,
    ShieldCheck,
    Loader2,
    ShoppingBag,
    Check,
} from "lucide-react";

import API_BASE_URL from "../../config/api";
import "./Auth.css";
import "./HomeFooter.css";

export default function ResetPassword() {
    const location = useLocation();
    const navigate = useNavigate();

    const email = location.state?.email || "";

    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    const [message, setMessage] = useState("");
    const [isError, setIsError] = useState(false);
    const [loading, setLoading] = useState(false);

    // Guard if accessed directly without email
    useEffect(() => {
        if (!email) {
            navigate("/forgot-password", { replace: true });
        }
    }, [email, navigate]);

    // Password criteria check
    const hasLength = password.length >= 8;
    const hasUppercase = /[A-Z]/.test(password);
    const hasLowercase = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSymbol = /[^A-Za-z0-9]/.test(password);
    const requirementCount = [hasLength, hasUppercase, hasLowercase, hasNumber, hasSymbol].filter(Boolean).length;
    const strongPassword = hasLength && hasUppercase && hasLowercase && hasNumber && hasSymbol;
    const strength = requirementCount <= 2 ? "weak" : requirementCount <= 4 ? "medium" : "strong";

    const handleResetPassword = async (e) => {
        e.preventDefault();
        setMessage("");
        setIsError(false);

        if (!strongPassword) {
            setMessage("Please choose a password meeting all 5 security criteria.");
            setIsError(true);
            return;
        }

        if (password !== confirmPassword) {
            setMessage("Passwords do not match. Please re-enter.");
            setIsError(true);
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/reset-password`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email,
                    password,
                }),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Failed to reset password.");
            }

            setMessage("Your password has been successfully reset! Redirecting to login...");
            setIsError(false);

            setTimeout(() => {
                navigate("/login", { replace: true });
            }, 1800);
        } catch (err) {
            console.error("Reset password error:", err);
            setMessage(err.message || "Unable to reset password. Please try again.");
            setIsError(true);
        } finally {
            setLoading(false);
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
                    <span>Set New Password</span>
                </div>
            </header>

            <main className="auth-main-container">
                <div className="auth-card-box">
                    <div className="auth-header">
                        <div className="auth-header-icon">
                            <KeyRound size={24} />
                        </div>
                        <h1>Create New Password</h1>
                        <p>Set a strong password to secure your ShopKart account.</p>
                    </div>

                    {message && (
                        <div className={`auth-alert-banner ${isError ? "error" : "success"}`} role="alert">
                            {isError ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
                            <span>{message}</span>
                        </div>
                    )}

                    <form onSubmit={handleResetPassword} className="auth-form-layout" noValidate>
                        {/* NEW PASSWORD */}
                        <div className="auth-form-group">
                            <label htmlFor="new-password">
                                <span>New Password <span className="auth-required-asterisk">*</span></span>
                            </label>
                            <div className="auth-input-wrapper">
                                <span className="auth-input-icon"><Lock size={17} /></span>
                                <input
                                    id="new-password"
                                    type={showPassword ? "text" : "password"}
                                    placeholder="Enter your new password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="auth-input-field has-left-icon has-right-toggle"
                                    disabled={loading}
                                    autoComplete="new-password"
                                    required
                                />
                                <button
                                    type="button"
                                    className="auth-password-toggle-btn"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? "Hide password" : "Show password"}
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>

                        {/* CONFIRM NEW PASSWORD */}
                        <div className="auth-form-group">
                            <label htmlFor="confirm-new-password">
                                <span>Confirm New Password <span className="auth-required-asterisk">*</span></span>
                            </label>
                            <div className="auth-input-wrapper">
                                <span className="auth-input-icon"><Lock size={17} /></span>
                                <input
                                    id="confirm-new-password"
                                    type={showConfirmPassword ? "text" : "password"}
                                    placeholder="Re-enter your new password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    className="auth-input-field has-left-icon has-right-toggle"
                                    disabled={loading}
                                    autoComplete="new-password"
                                    required
                                />
                                <button
                                    type="button"
                                    className="auth-password-toggle-btn"
                                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                    aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                                >
                                    {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                        </div>

                        {/* LIVE STRENGTH REQUIREMENTS */}
                        {password.length > 0 && (
                            <div className="password-requirements-card">
                                <div className="strength-meter-bar-wrap">
                                    <div className="strength-meter-header">
                                        <span>Security Level:</span>
                                        <span className={`strength-indicator-tag ${strength}`}>{strength}</span>
                                    </div>
                                    <div className="strength-progress-track">
                                        <div className={`strength-progress-fill ${strength}`} />
                                    </div>
                                </div>
                                <div className="password-checklist-grid">
                                    <span className={`checklist-item ${hasLength ? "met" : "unmet"}`}>
                                        <Check size={13} /> 8+ Characters
                                    </span>
                                    <span className={`checklist-item ${hasUppercase ? "met" : "unmet"}`}>
                                        <Check size={13} /> 1 Uppercase Letter
                                    </span>
                                    <span className={`checklist-item ${hasLowercase ? "met" : "unmet"}`}>
                                        <Check size={13} /> 1 Lowercase Letter
                                    </span>
                                    <span className={`checklist-item ${hasNumber ? "met" : "unmet"}`}>
                                        <Check size={13} /> 1 Number (0-9)
                                    </span>
                                    <span className={`checklist-item ${hasSymbol ? "met" : "unmet"}`}>
                                        <Check size={13} /> 1 Special Symbol (!@#$)
                                    </span>
                                </div>
                            </div>
                        )}

                        <button
                            type="submit"
                            className="auth-submit-btn"
                            disabled={loading || !password || !confirmPassword}
                        >
                            {loading ? (
                                <>
                                    <Loader2 size={18} className="auth-spin-icon" />
                                    <span>Updating Password...</span>
                                </>
                            ) : (
                                <>
                                    <ShieldCheck size={18} />
                                    <span>Reset Password &amp; Login</span>
                                </>
                            )}
                        </button>
                    </form>

                    <div className="auth-card-footer">
                        <Link to="/login">Back to Sign In</Link>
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