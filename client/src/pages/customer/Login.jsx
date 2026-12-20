import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
    Mail,
    Lock,
    Eye,
    EyeOff,
    AlertCircle,
    Loader2,
    ArrowRight,
} from "lucide-react";

import API_BASE_URL from "../../config/api";
import { clearProductsCache } from "../../api/products";
import HomeFooter from "../../components/customer/HomeFooter";
import cinematicWaveImg from "../../assets/cinematic_wave.jpg";
import "./Auth.css";

export default function Login() {
    const navigate = useNavigate();
    const location = useLocation();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [rememberMe, setRememberMe] = useState(false);

    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});

    // Restore remembered email on initial load
    useEffect(() => {
        try {
            const savedEmail = localStorage.getItem("shopkartRememberedEmail");
            if (savedEmail) {
                setEmail(savedEmail);
                setRememberMe(true);
            }
        } catch {
            // Silently handle storage isolation
        }
    }, []);

    // Validate inputs
    const validate = () => {
        const errors = {};
        const cleanEmail = email.trim();

        if (!cleanEmail) {
            errors.email = "Please enter your email address.";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            errors.email = "Please enter a valid email address (e.g. name@example.com).";
        }

        if (!password) {
            errors.password = "Please enter your account password.";
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        setError("");

        if (!validate()) {
            return;
        }

        setLoading(true);

        try {
            // Handle remember me preference
            if (rememberMe) {
                localStorage.setItem("shopkartRememberedEmail", email.trim());
            } else {
                localStorage.removeItem("shopkartRememberedEmail");
            }

            const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    email: email.trim(),
                    password: password,
                }),
            });

            let data = {};
            try {
                data = await response.json();
            } catch {
                data = {};
            }

            if (!response.ok) {
                setError(data.message || "Invalid email or password. Please verify your credentials.");
                setLoading(false);
                return;
            }

            // Persist customer authentication state
            localStorage.setItem("shopkartLoggedIn", "true");

            const userData = data.user || {
                email: email.trim(),
            };

            localStorage.setItem("shopkartUser", JSON.stringify(userData));

            if (data.token) {
                localStorage.setItem("shopkartToken", data.token);
                localStorage.setItem("shopkartCustomerToken", data.token);
            }

            clearProductsCache();

            // Trigger global sync events for header, cart, wishlist, notifications
            window.dispatchEvent(new Event("shopkartAuthChanged"));
            window.dispatchEvent(new Event("shopkartUserUpdated"));
            window.dispatchEvent(new Event("shopkartCartChanged"));
            window.dispatchEvent(new Event("shopkartWishlistChanged"));
            window.dispatchEvent(new Event("shopkart-customer-notifications-updated"));

            // Determine redirect target
            const rawFrom = location.state?.from;
            const redirectPath =
                (typeof rawFrom === "string" ? rawFrom : rawFrom?.pathname) || "/home";

            navigate(redirectPath, { replace: true, state: location.state });
        } catch (err) {
            console.error("Login request error:", err);
            setError("Unable to connect to the authentication server. Please check your internet connection.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page-wrapper">
            <main className="auth-main-container">
                <div className="auth-cinematic-frame">
                    {/* Abstract flowing glossy wave across the composition */}
                    <img
                        src={cinematicWaveImg}
                        className="auth-wave-background"
                        alt=""
                        aria-hidden="true"
                    />

                    {/* Left Section: Upper-left brand mark, large heading, supporting text, pill CTA, social icons */}
                    <div className="auth-left-section">
                        <Link to="/home" className="auth-brand-mark" title="Back to ShopKart Home">
                            <span className="auth-brand-spiral-icon" aria-hidden="true">
                                <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
                                    <circle cx="12" cy="12" r="10" stroke="white" strokeWidth="1.8" strokeDasharray="50 15" />
                                    <path d="M7 12c0-2.76 2.24-5 5-5s5 2.24 5 5-2.24 5-5 5" stroke="white" strokeWidth="2" strokeLinecap="round" />
                                    <circle cx="12" cy="12" r="2.2" fill="white" />
                                </svg>
                            </span>
                            <span className="auth-brand-mark-text">ShopKart</span>
                        </Link>

                        <div className="auth-welcome-block">
                            <h1 className="auth-welcome-heading">WELCOME !</h1>
                            <p className="auth-welcome-sub">
                                Join us and organize your shopping quickly and conveniently. Your everyday essentials, considered finds, and favourites—all in one place.
                            </p>
                            <Link to="/search" className="auth-pill-cta" id="login-learn-more-btn">
                                <span>Learn more</span>
                                <ArrowRight size={14} />
                            </Link>
                        </div>

                        <div className="auth-bottom-links-row" aria-label="Social links">
                            <a
                                href="https://instagram.com"
                                target="_blank"
                                rel="noreferrer"
                                className="auth-social-icon-link"
                                aria-label="Instagram"
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect>
                                    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path>
                                    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line>
                                </svg>
                            </a>
                            <a
                                href="https://facebook.com"
                                target="_blank"
                                rel="noreferrer"
                                className="auth-social-icon-link"
                                aria-label="Facebook"
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"></path>
                                </svg>
                            </a>
                            <a
                                href="https://twitter.com"
                                target="_blank"
                                rel="noreferrer"
                                className="auth-social-icon-link"
                                aria-label="Twitter"
                            >
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M23 3a10.9 10.9 0 0 1-3.14 1.53 4.48 4.48 0 0 0-7.86 3v1A10.66 10.66 0 0 1 3 4s-4 9 5 13a11.64 11.64 0 0 1-7 2c9 5 20 0 20-11.5a4.5 4.5 0 0 0-.08-.83A7.72 7.72 0 0 0 23 3z"></path>
                                </svg>
                            </a>
                        </div>
                    </div>

                    {/* Right Section: Dark Translucent Glass Panel */}
                    <div className="auth-glass-panel-wrapper">
                        <div className="auth-glass-panel">
                            <h2 className="auth-form-title">Sign in</h2>

                            {/* Error Alert */}
                            {error && (
                                <div className="auth-alert-banner error" role="alert">
                                    <AlertCircle size={16} />
                                    <span>{error}</span>
                                </div>
                            )}

                            {/* Sign-In Form */}
                            <form onSubmit={handleLogin} className="auth-form-layout" noValidate>
                                {/* USER NAME / EMAIL FIELD */}
                                <div className="auth-form-group">
                                    <label htmlFor="login-email">
                                        <span>User Name / Email <span className="auth-required-asterisk">*</span></span>
                                    </label>
                                    <div className="auth-input-wrapper">
                                        <span className="auth-input-icon">
                                            <Mail size={16} />
                                        </span>
                                        <input
                                            id="login-email"
                                            type="email"
                                            name="email"
                                            placeholder="DaGe / name@example.com"
                                            value={email}
                                            onChange={(e) => {
                                                setEmail(e.target.value);
                                                if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: "" }));
                                            }}
                                            autoComplete="email"
                                            className={`auth-input-field has-left-icon ${fieldErrors.email ? "input-error" : ""}`}
                                            disabled={loading}
                                            required
                                            aria-invalid={Boolean(fieldErrors.email)}
                                        />
                                    </div>
                                    {fieldErrors.email && (
                                        <span className="auth-field-error-msg" role="alert">
                                            <AlertCircle size={12} />
                                            <span>{fieldErrors.email}</span>
                                        </span>
                                    )}
                                </div>

                                {/* PASSWORD FIELD */}
                                <div className="auth-form-group">
                                    <label htmlFor="login-password">
                                        <span>Password <span className="auth-required-asterisk">*</span></span>
                                        <Link
                                            to="/forgot-password"
                                            className="auth-label-extra-link"
                                            tabIndex={0}
                                        >
                                            Forgot?
                                        </Link>
                                    </label>
                                    <div className="auth-input-wrapper">
                                        <span className="auth-input-icon">
                                            <Lock size={16} />
                                        </span>
                                        <input
                                            id="login-password"
                                            type={showPassword ? "text" : "password"}
                                            name="password"
                                            placeholder="••••••••••••"
                                            value={password}
                                            onChange={(e) => {
                                                setPassword(e.target.value);
                                                if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: "" }));
                                            }}
                                            autoComplete="current-password"
                                            className={`auth-input-field has-left-icon has-right-toggle ${fieldErrors.password ? "input-error" : ""}`}
                                            disabled={loading}
                                            required
                                            aria-invalid={Boolean(fieldErrors.password)}
                                        />
                                        <button
                                            type="button"
                                            className="auth-password-toggle-btn"
                                            onClick={() => setShowPassword((prev) => !prev)}
                                            aria-label={showPassword ? "Hide password" : "Show password"}
                                            title={showPassword ? "Hide password" : "Show password"}
                                            tabIndex={0}
                                        >
                                            {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                        </button>
                                    </div>
                                    {fieldErrors.password && (
                                        <span className="auth-field-error-msg" role="alert">
                                            <AlertCircle size={12} />
                                            <span>{fieldErrors.password}</span>
                                        </span>
                                    )}
                                </div>

                                {/* REMEMBER ME OPTION */}
                                <div className="auth-remember-row">
                                    <label className="auth-checkbox-label" htmlFor="login-remember-me">
                                        <input
                                            id="login-remember-me"
                                            type="checkbox"
                                            className="auth-checkbox-input"
                                            checked={rememberMe}
                                            onChange={(e) => setRememberMe(e.target.checked)}
                                            disabled={loading}
                                        />
                                        <span>Remember me</span>
                                    </label>
                                </div>

                                {/* SUBMIT BUTTON */}
                                <button
                                    type="submit"
                                    id="login-submit-btn"
                                    className="auth-submit-btn"
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <>
                                            <Loader2 size={16} className="auth-spin-icon" />
                                            <span>Signing In...</span>
                                        </>
                                    ) : (
                                        <span>Submit</span>
                                    )}
                                </button>
                            </form>

                            {/* REGISTRATION SWITCHER */}
                            <div className="auth-card-footer">
                                <span>Don't have an account? </span>
                                <Link
                                    to="/register"
                                    state={{ from: location.state?.from }}
                                >
                                    Sign up
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            </main>

            {/* Approved Shared Footer */}
            <HomeFooter />
        </div>
    );
}