import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
    KeyRound,
    Mail,
    ArrowLeft,
    AlertCircle,
    CheckCircle2,
    ShieldCheck,
    Loader2,
    ShoppingBag,
} from "lucide-react";

import API_BASE_URL from "../../config/api";
import "./Auth.css";
import "./HomeFooter.css";

export default function ForgotPassword() {
    const navigate = useNavigate();

    const [email, setEmail] = useState("");
    const [message, setMessage] = useState("");
    const [isError, setIsError] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage("");
        setIsError(false);

        const cleanEmail = email.trim();
        if (!cleanEmail) {
            setMessage("Please enter your registered email address.");
            setIsError(true);
            return;
        }

        setLoading(true);

        try {
            const response = await fetch(`${API_BASE_URL}/api/auth/forgot-password`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ email: cleanEmail }),
            });

            const data = await response.json();

            if (response.ok) {
                navigate("/forgot-password-otp", {
                    state: {
                        email: cleanEmail,
                        phone: data.phone || "",
                        whatsappSent: data.whatsappSent,
                    },
                });
            } else {
                setMessage(data.message || "Invalid email ID. Please check your email and try again.");
                setIsError(true);
            }
        } catch (error) {
            console.error("Forgot password request error:", error);
            setMessage("Unable to connect to the server. Please check your network connection.");
            setIsError(true);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page-wrapper">
            {/* Top Brand Bar */}
            <header className="auth-top-bar">
                <Link to="/home" className="auth-brand-logo" title="Back to ShopKart Home">
                    <ShoppingBag size={22} />
                    <span>ShopKart</span>
                </Link>
                <div className="auth-brand-badge">
                    <ShieldCheck size={15} />
                    <span>Password Recovery</span>
                </div>
            </header>

            {/* Main Auth Container */}
            <main className="auth-main-container">
                <div className="auth-card-box">
                    <div className="auth-header">
                        <div className="auth-header-icon">
                            <KeyRound size={24} />
                        </div>
                        <h1>Forgot Password?</h1>
                        <p>Enter your registered ShopKart email address to receive a secure recovery code via WhatsApp.</p>
                    </div>

                    {/* Alert Banner */}
                    {message && (
                        <div className={`auth-alert-banner ${isError ? "error" : "success"}`} role="alert">
                            {isError ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
                            <span>{message}</span>
                        </div>
                    )}

                    <form onSubmit={handleSubmit} className="auth-form-layout" noValidate>
                        <div className="auth-form-group">
                            <label htmlFor="forgot-email">
                                <span>Email Address <span className="auth-required-asterisk">*</span></span>
                            </label>
                            <div className="auth-input-wrapper">
                                <span className="auth-input-icon">
                                    <Mail size={17} />
                                </span>
                                <input
                                    id="forgot-email"
                                    type="email"
                                    placeholder="Enter your registered email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="auth-input-field has-left-icon"
                                    disabled={loading}
                                    required
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            className="auth-submit-btn"
                            disabled={loading}
                        >
                            {loading ? (
                                <>
                                    <Loader2 size={18} className="auth-spin-icon" />
                                    <span>Sending Recovery Code...</span>
                                </>
                            ) : (
                                <>
                                    <KeyRound size={18} />
                                    <span>Send Recovery OTP</span>
                                </>
                            )}
                        </button>
                    </form>

                    <div className="auth-card-footer">
                        <Link to="/login" style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                            <ArrowLeft size={15} />
                            <span>Return to Login</span>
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
                <div className="home-footer-grid">
                    <div className="home-footer-col">
                        <h2 className="home-footer-brand">ShopKart</h2>
                        <p className="home-footer-tagline">
                            India&apos;s trusted e-commerce destination for genuine electronics,
                            lifestyle essentials, and premium accessories.
                        </p>
                    </div>
                    <div className="home-footer-col">
                        <h3 className="home-footer-heading">Customer Care</h3>
                        <ul className="home-footer-links">
                            <li><Link to="/orders" className="home-footer-link">Order History &amp; Invoices</Link></li>
                            <li><Link to="/support" className="home-footer-link">Support &amp; FAQ</Link></li>
                        </ul>
                    </div>
                    <div className="home-footer-col">
                        <h3 className="home-footer-heading">Account</h3>
                        <ul className="home-footer-links">
                            <li><Link to="/login" className="home-footer-link">Sign In / Register</Link></li>
                            <li><Link to="/cart" className="home-footer-link">Shopping Cart</Link></li>
                        </ul>
                    </div>
                </div>
                <hr className="home-footer-divider" />
                <div className="home-footer-bottom">
                    <p className="home-footer-copyright">&copy; 2026 ShopKart. All rights reserved.</p>
                </div>
            </div>
        </footer>
    );
}