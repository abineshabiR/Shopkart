import { useState } from "react";

import {
    useNavigate
} from "react-router-dom";

import {
    ShieldCheck,
    Eye,
    EyeOff
} from "lucide-react";

import API_BASE_URL from "../../config/api";


function AdminLogin() {

    const navigate = useNavigate();


    const [email, setEmail] = useState("");

    const [password, setPassword] = useState("");

    const [showPassword, setShowPassword] = useState(false);

    const [error, setError] = useState("");

    const [loading, setLoading] = useState(false);


    const handleSubmit = async (event) => {

        event.preventDefault();

        setError("");

        setLoading(true);

        const adminEmail = "admin@shopkart.com";
        const adminPassword = "Admin@12345";

        const normalizedEmail = email.trim().toLowerCase();

        try {
            const response = await fetch(`${API_BASE_URL}/api/users/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ email: normalizedEmail, password }),
            });

            const data = await response.json();

            if (response.ok && data.token) {
                localStorage.setItem("adminLoggedIn", "true");
                localStorage.setItem("adminAccess", "admin");
                localStorage.setItem("shopkartAdminToken", data.token);
                localStorage.setItem("shopkartToken", data.token);
                localStorage.setItem("adminUser", JSON.stringify(data.user || { email: normalizedEmail, role: "admin" }));
                navigate("/admin");
                return;
            } else if (response.status === 400 || response.status === 401) {
                setError(data.message || "Invalid admin email or password.");
                setLoading(false);
                return;
            }
        } catch {
            // Network fallback for offline local testing
        }

        if (
            normalizedEmail === adminEmail &&
            password === adminPassword
        ) {
            localStorage.setItem("adminLoggedIn", "true");
            localStorage.setItem("adminAccess", "admin");
            navigate("/admin");
            return;
        }

        setError("Invalid admin email or password.");
        setLoading(false);
    };


    return (
        <div className="admin-login-page">

            <div className="admin-login-card">

                <div className="admin-login-icon">
                    <ShieldCheck size={34} />
                </div>


                <h1>
                    ShopKart Admin
                </h1>


                <p className="admin-login-subtitle">
                    Sign in to access the admin portal
                </p>


                {error && (

                    <div className="admin-login-error">
                        {error}
                    </div>

                )}


                <form
                    className="admin-login-form"
                    onSubmit={handleSubmit}
                >

                    <div className="admin-form-group">

                        <label>
                            Email Address
                        </label>

                        <input
                            type="email"
                            value={email}
                            onChange={(event) => {
                                setEmail(event.target.value);
                            }}
                            placeholder="admin@shopkart.com"
                            autoComplete="email"
                            required
                        />

                    </div>


                    <div className="admin-form-group">

                        <label>
                            Password
                        </label>


                        <div className="admin-password-field">

                            <input
                                type={
                                    showPassword
                                        ? "text"
                                        : "password"
                                }
                                value={password}
                                onChange={(event) => {
                                    setPassword(event.target.value);
                                }}
                                placeholder="Enter your password"
                                autoComplete="current-password"
                                required
                            />


                            <button
                                type="button"
                                className="admin-password-toggle"
                                onClick={() => {
                                    setShowPassword(
                                        !showPassword
                                    );
                                }}
                            >

                                {showPassword ? (
                                    <EyeOff size={19} />
                                ) : (
                                    <Eye size={19} />
                                )}

                            </button>

                        </div>

                    </div>


                    <button
                        type="submit"
                        className="admin-primary-button admin-login-button"
                        disabled={loading}
                    >

                        {loading
                            ? "Signing In..."
                            : "Sign In"
                        }

                    </button>

                </form>


                <div className="admin-demo-account">

                    <p>
                        Demo Admin Account
                    </p>

                    <span>
                        Email: admin@shopkart.com
                    </span>

                    <span>
                        Password: Admin@12345
                    </span>

                </div>

            </div>

        </div>
    );
}


export default AdminLogin;