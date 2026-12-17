import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
    User,
    Mail,
    Phone,
    Lock,
    Eye,
    EyeOff,
    MapPin,
    AlertCircle,
    Loader2,
    Check,
    ArrowRight,
} from "lucide-react";

import API_BASE_URL from "../../config/api";
import HomeFooter from "../../components/customer/HomeFooter";
import cinematicWaveImg from "../../assets/cinematic_wave.jpg";
import "./Auth.css";

// ========================================
// INDIA STATE -> DISTRICT -> CITY DATA
// ========================================
export const locationData = {
    "Andhra Pradesh": {
        "Anakapalli": ["Anakapalli", "Narsipatnam"],
        "Anantapur": ["Anantapur", "Guntakal"],
        "Chittoor": ["Chittoor", "Tirupati"],
        "East Godavari": ["Rajahmundry", "Amalapuram"],
        "Guntur": ["Guntur", "Tenali"],
        "Kakinada": ["Kakinada", "Peddapuram"],
        "Krishna": ["Vijayawada", "Machilipatnam"],
        "Kurnool": ["Kurnool", "Adoni"],
        "Nellore": ["Nellore", "Kavali"],
        "Prakasam": ["Ongole", "Markapur"],
        "Srikakulam": ["Srikakulam", "Palasa"],
        "Visakhapatnam": ["Visakhapatnam", "Bheemunipatnam"],
        "Vizianagaram": ["Vizianagaram", "Bobbili"],
        "West Godavari": ["Eluru", "Bhimavaram"]
    },
    "Arunachal Pradesh": {
        "Itanagar": ["Itanagar", "Naharlagun"],
        "Tawang": ["Tawang"],
        "Papum Pare": ["Yupia", "Doimukh"]
    },
    "Assam": {
        "Kamrup Metropolitan": ["Guwahati"],
        "Dibrugarh": ["Dibrugarh"],
        "Jorhat": ["Jorhat"],
        "Nagaon": ["Nagaon"],
        "Sonitpur": ["Tezpur"]
    },
    "Bihar": {
        "Patna": ["Patna"],
        "Gaya": ["Gaya"],
        "Muzaffarpur": ["Muzaffarpur"],
        "Bhagalpur": ["Bhagalpur"],
        "Darbhanga": ["Darbhanga"]
    },
    "Chhattisgarh": {
        "Raipur": ["Raipur"],
        "Durg": ["Durg", "Bhilai"],
        "Bilaspur": ["Bilaspur"],
        "Korba": ["Korba"]
    },
    "Delhi": {
        "Central Delhi": ["New Delhi"],
        "South Delhi": ["Saket", "Vasant Kunj"],
        "North Delhi": ["Civil Lines", "Model Town"]
    },
    "Goa": {
        "North Goa": ["Panaji", "Mapusa"],
        "South Goa": ["Margao", "Vasco da Gama"]
    },
    "Gujarat": {
        "Ahmedabad": ["Ahmedabad"],
        "Surat": ["Surat"],
        "Vadodara": ["Vadodara"],
        "Rajkot": ["Rajkot"],
        "Bhavnagar": ["Bhavnagar"]
    },
    "Haryana": {
        "Gurugram": ["Gurugram"],
        "Faridabad": ["Faridabad"],
        "Hisar": ["Hisar"],
        "Panipat": ["Panipat"],
        "Ambala": ["Ambala"]
    },
    "Himachal Pradesh": {
        "Shimla": ["Shimla"],
        "Kangra": ["Dharamshala"],
        "Solan": ["Solan"],
        "Mandi": ["Mandi"]
    },
    "Jammu & Kashmir": {
        "Jammu": ["Jammu"],
        "Srinagar": ["Srinagar"],
        "Anantnag": ["Anantnag"]
    },
    "Jharkhand": {
        "Ranchi": ["Ranchi"],
        "East Singhbhum": ["Jamshedpur"],
        "Dhanbad": ["Dhanbad"],
        "Bokaro": ["Bokaro"]
    },
    "Karnataka": {
        "Bengaluru Urban": ["Bengaluru"],
        "Mysuru": ["Mysuru"],
        "Mangaluru": ["Mangaluru"],
        "Belagavi": ["Belagavi"],
        "Hubballi-Dharwad": ["Hubballi", "Dharwad"]
    },
    "Kerala": {
        "Thiruvananthapuram": ["Thiruvananthapuram"],
        "Kollam": ["Kollam"],
        "Ernakulam": ["Kochi"],
        "Thrissur": ["Thrissur"],
        "Kozhikode": ["Kozhikode"]
    },
    "Madhya Pradesh": {
        "Bhopal": ["Bhopal"],
        "Indore": ["Indore"],
        "Jabalpur": ["Jabalpur"],
        "Gwalior": ["Gwalior"],
        "Ujjain": ["Ujjain"]
    },
    "Maharashtra": {
        "Mumbai City": ["Mumbai"],
        "Pune": ["Pune"],
        "Nagpur": ["Nagpur"],
        "Nashik": ["Nashik"],
        "Thane": ["Thane", "Kalyan"]
    },
    "Odisha": {
        "Khordha": ["Bhubaneswar"],
        "Cuttack": ["Cuttack"],
        "Sundargarh": ["Rourkela"],
        "Puri": ["Puri"],
        "Sambalpur": ["Sambalpur"]
    },
    "Punjab": {
        "Ludhiana": ["Ludhiana"],
        "Amritsar": ["Amritsar"],
        "Jalandhar": ["Jalandhar"],
        "Patiala": ["Patiala"],
        "Bathinda": ["Bathinda"]
    },
    "Rajasthan": {
        "Jaipur": ["Jaipur"],
        "Jodhpur": ["Jodhpur"],
        "Udaipur": ["Udaipur"],
        "Kota": ["Kota"],
        "Bikaner": ["Bikaner"]
    },
    "Tamil Nadu": {
        "Chennai": ["Chennai"],
        "Coimbatore": ["Coimbatore"],
        "Madurai": ["Madurai"],
        "Tiruchirappalli": ["Tiruchirappalli"],
        "Salem": ["Salem"]
    },
    "Telangana": {
        "Hyderabad": ["Hyderabad"],
        "Warangal": ["Warangal"],
        "Nizamabad": ["Nizamabad"],
        "Karimnagar": ["Karimnagar"],
        "Khammam": ["Khammam"]
    },
    "Uttar Pradesh": {
        "Lucknow": ["Lucknow"],
        "Kanpur Nagar": ["Kanpur"],
        "Gautam Buddha Nagar": ["Noida", "Greater Noida"],
        "Varanasi": ["Varanasi"],
        "Agra": ["Agra"],
        "Prayagraj": ["Prayagraj"],
        "Ghaziabad": ["Ghaziabad"]
    },
    "Uttarakhand": {
        "Dehradun": ["Dehradun", "Rishikesh"],
        "Haridwar": ["Haridwar", "Roorkee"],
        "Nainital": ["Nainital", "Haldwani"]
    },
    "West Bengal": {
        "Kolkata": ["Kolkata"],
        "North 24 Parganas": ["Bidhannagar", "Barasat"],
        "Howrah": ["Howrah"],
        "Darjeeling": ["Darjeeling", "Siliguri"],
        "Paschim Bardhaman": ["Asansol", "Durgapur"]
    }
};

const stateOptions = Object.keys(locationData);

export default function Register() {
    const navigate = useNavigate();
    const location = useLocation();

    // Form inputs
    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [phone, setPhone] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [address, setAddress] = useState("");
    const [state, setState] = useState("");
    const [district, setDistrict] = useState("");
    const [city, setCity] = useState("");
    const [pincode, setPincode] = useState("");

    // Visibility toggles
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);

    // Submission states
    const [error, setError] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [loading, setLoading] = useState(false);

    // Dynamic location dropdown options
    const districtOptions = state ? Object.keys(locationData[state] || {}) : [];
    const cityOptions = state && district ? (locationData[state]?.[district] || []) : [];

    // Real-time password criteria
    const hasLength = password.length >= 8;
    const hasUppercase = /[A-Z]/.test(password);
    const hasLowercase = /[a-z]/.test(password);
    const hasNumber = /[0-9]/.test(password);
    const hasSymbol = /[^A-Za-z0-9]/.test(password);

    const requirementCount = [hasLength, hasUppercase, hasLowercase, hasNumber, hasSymbol].filter(Boolean).length;
    const strongPassword = hasLength && hasUppercase && hasLowercase && hasNumber && hasSymbol;
    const strength = requirementCount <= 2 ? "weak" : requirementCount <= 4 ? "medium" : "strong";

    // Form Validation
    const validate = () => {
        const errors = {};

        if (!name.trim()) errors.name = "Full name is required.";
        if (!email.trim()) {
            errors.email = "Email address is required.";
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            errors.email = "Please enter a valid email address.";
        }

        if (!phone.trim()) {
            errors.phone = "10-digit mobile number is required.";
        } else if (!/^\d{10}$/.test(phone.trim())) {
            errors.phone = "Mobile number must be exactly 10 digits.";
        }

        if (!password) {
            errors.password = "Password is required.";
        } else if (!strongPassword) {
            errors.password = "Password must satisfy all 5 security criteria.";
        }

        if (!confirmPassword) {
            errors.confirmPassword = "Confirm password is required.";
        } else if (password !== confirmPassword) {
            errors.confirmPassword = "Passwords do not match.";
        }

        if (!address.trim()) errors.address = "Street address is required.";
        if (!state) errors.state = "Please select a state.";
        if (!district) errors.district = "Please select a district.";
        if (!city) errors.city = "Please select a city.";
        if (!pincode.trim()) {
            errors.pincode = "6-digit pincode is required.";
        } else if (!/^\d{6}$/.test(pincode.trim())) {
            errors.pincode = "Pincode must be exactly 6 digits.";
        }

        setFieldErrors(errors);
        return Object.keys(errors).length === 0;
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        setError("");

        if (!validate()) {
            return;
        }

        setLoading(true);

        try {
            const payload = {
                name: name.trim(),
                email: email.trim(),
                password,
                phone: phone.trim(),
                address: address.trim(),
                city: city.trim(),
                district: district.trim(),
                state: state.trim(),
                pincode: pincode.trim(),
            };

            const response = await fetch(`${API_BASE_URL}/api/auth/register`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.message || "Registration request failed.");
            }

            // Save details to temporary storage for OTP verification
            localStorage.setItem("shopkartRegisterName", payload.name);
            localStorage.setItem("shopkartRegisterEmail", payload.email);
            localStorage.setItem("shopkartRegisterPassword", payload.password);
            localStorage.setItem("shopkartRegisterPhone", payload.phone);
            localStorage.setItem("shopkartRegisterAddress", payload.address);
            localStorage.setItem("shopkartRegisterCity", payload.city);
            localStorage.setItem("shopkartRegisterDistrict", payload.district);
            localStorage.setItem("shopkartRegisterState", payload.state);
            localStorage.setItem("shopkartRegisterPincode", payload.pincode);

            // Navigate to WhatsApp OTP verification screen
            navigate("/register-otp", {
                state: {
                    from: location.state?.from,
                    email: payload.email,
                    phone: payload.phone,
                },
            });
        } catch (err) {
            console.error("Registration error:", err);
            setError(err.message || "Unable to connect to the registration server. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="auth-page-wrapper">
            <main className="auth-main-container">
                <div className="auth-cinematic-frame register-frame">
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
                            <h1 className="auth-welcome-heading">SHOP SMART.</h1>
                            <p className="auth-welcome-sub">
                                Create your personal account for verified WhatsApp tracking, authentic brand warranties, and express delivery.
                            </p>
                            <Link to="/home" className="auth-pill-cta" id="register-explore-btn">
                                <span>Explore Catalog</span>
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

                    {/* Right Section: Translucent Frosted Glass Auth Panel with Scrollable Content */}
                    <div className="auth-glass-panel-wrapper">
                        <div className="auth-glass-panel">
                            <h2 className="auth-form-title">Create Account</h2>

                            {/* Error Alert */}
                            {error && (
                                <div className="auth-alert-banner error" role="alert">
                                    <AlertCircle size={16} />
                                    <span>{error}</span>
                                </div>
                            )}

                            <form onSubmit={handleRegister} className="auth-form-layout" noValidate>
                                {/* SECTION 1: PERSONAL & CONTACT */}
                                <div className="auth-form-section-title">
                                    <span>1. Personal &amp; Contact Details</span>
                                </div>

                                <div className="auth-form-row-2col">
                                    <div className="auth-form-group">
                                        <label htmlFor="reg-name">
                                            <span>Full Name <span className="auth-required-asterisk">*</span></span>
                                        </label>
                                        <div className="auth-input-wrapper">
                                            <span className="auth-input-icon">
                                                <User size={16} />
                                            </span>
                                            <input
                                                id="reg-name"
                                                type="text"
                                                name="name"
                                                placeholder="Enter full name"
                                                value={name}
                                                onChange={(e) => {
                                                    setName(e.target.value);
                                                    if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: "" }));
                                                }}
                                                autoComplete="name"
                                                className={`auth-input-field has-left-icon ${fieldErrors.name ? "input-error" : ""}`}
                                                disabled={loading}
                                                required
                                                aria-invalid={Boolean(fieldErrors.name)}
                                            />
                                        </div>
                                        {fieldErrors.name && (
                                            <span className="auth-field-error-msg" role="alert">
                                                <AlertCircle size={12} />
                                                <span>{fieldErrors.name}</span>
                                            </span>
                                        )}
                                    </div>

                                    <div className="auth-form-group">
                                        <label htmlFor="reg-phone">
                                            <span>WhatsApp Mobile <span className="auth-required-asterisk">*</span></span>
                                        </label>
                                        <div className="auth-input-wrapper">
                                            <span className="auth-input-icon">
                                                <Phone size={16} />
                                            </span>
                                            <input
                                                id="reg-phone"
                                                type="tel"
                                                name="phone"
                                                placeholder="10-digit number"
                                                value={phone}
                                                maxLength={10}
                                                onChange={(e) => {
                                                    const digitsOnly = e.target.value.replace(/\D/g, "");
                                                    setPhone(digitsOnly);
                                                    if (fieldErrors.phone) setFieldErrors((prev) => ({ ...prev, phone: "" }));
                                                }}
                                                autoComplete="tel"
                                                className={`auth-input-field has-left-icon ${fieldErrors.phone ? "input-error" : ""}`}
                                                disabled={loading}
                                                required
                                                aria-invalid={Boolean(fieldErrors.phone)}
                                            />
                                        </div>
                                        {fieldErrors.phone && (
                                            <span className="auth-field-error-msg" role="alert">
                                                <AlertCircle size={12} />
                                                <span>{fieldErrors.phone}</span>
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="auth-form-group">
                                    <label htmlFor="reg-email">
                                        <span>Email Address <span className="auth-required-asterisk">*</span></span>
                                    </label>
                                    <div className="auth-input-wrapper">
                                        <span className="auth-input-icon">
                                            <Mail size={16} />
                                        </span>
                                        <input
                                            id="reg-email"
                                            type="email"
                                            name="email"
                                            placeholder="name@example.com"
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

                                {/* SECTION 2: SECURITY CREDENTIALS */}
                                <div className="auth-form-section-title">
                                    <span>2. Security Credentials</span>
                                </div>

                                <div className="auth-form-row-2col">
                                    <div className="auth-form-group">
                                        <label htmlFor="reg-password">
                                            <span>Password <span className="auth-required-asterisk">*</span></span>
                                        </label>
                                        <div className="auth-input-wrapper">
                                            <span className="auth-input-icon">
                                                <Lock size={16} />
                                            </span>
                                            <input
                                                id="reg-password"
                                                type={showPassword ? "text" : "password"}
                                                name="password"
                                                placeholder="••••••••••••"
                                                value={password}
                                                onChange={(e) => {
                                                    setPassword(e.target.value);
                                                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: "" }));
                                                }}
                                                autoComplete="new-password"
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

                                    <div className="auth-form-group">
                                        <label htmlFor="reg-confirm-password">
                                            <span>Confirm Password <span className="auth-required-asterisk">*</span></span>
                                        </label>
                                        <div className="auth-input-wrapper">
                                            <span className="auth-input-icon">
                                                <Lock size={16} />
                                            </span>
                                            <input
                                                id="reg-confirm-password"
                                                type={showConfirmPassword ? "text" : "password"}
                                                name="confirmPassword"
                                                placeholder="••••••••••••"
                                                value={confirmPassword}
                                                onChange={(e) => {
                                                    setConfirmPassword(e.target.value);
                                                    if (fieldErrors.confirmPassword) setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
                                                }}
                                                autoComplete="new-password"
                                                className={`auth-input-field has-left-icon has-right-toggle ${fieldErrors.confirmPassword ? "input-error" : ""}`}
                                                disabled={loading}
                                                required
                                                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                                            />
                                            <button
                                                type="button"
                                                className="auth-password-toggle-btn"
                                                onClick={() => setShowConfirmPassword((prev) => !prev)}
                                                aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                                                title={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                                                tabIndex={0}
                                            >
                                                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                                            </button>
                                        </div>
                                        {fieldErrors.confirmPassword && (
                                            <span className="auth-field-error-msg" role="alert">
                                                <AlertCircle size={12} />
                                                <span>{fieldErrors.confirmPassword}</span>
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* Real-time Password Strength Criteria */}
                                {password.length > 0 && (
                                    <div className="password-requirements-card">
                                        <div className="strength-meter-bar-wrap">
                                            <div className="strength-meter-header">
                                                <span>Security Strength</span>
                                                <span className={`strength-indicator-tag ${strength}`}>
                                                    {strength}
                                                </span>
                                            </div>
                                            <div className="strength-progress-track">
                                                <div className={`strength-progress-fill ${strength}`} />
                                            </div>
                                        </div>

                                        <div className="password-checklist-grid">
                                            <div className={`checklist-item ${hasLength ? "met" : "unmet"}`}>
                                                <Check size={12} />
                                                <span>8+ characters</span>
                                            </div>
                                            <div className={`checklist-item ${hasUppercase ? "met" : "unmet"}`}>
                                                <Check size={12} />
                                                <span>Uppercase (A-Z)</span>
                                            </div>
                                            <div className={`checklist-item ${hasLowercase ? "met" : "unmet"}`}>
                                                <Check size={12} />
                                                <span>Lowercase (a-z)</span>
                                            </div>
                                            <div className={`checklist-item ${hasNumber ? "met" : "unmet"}`}>
                                                <Check size={12} />
                                                <span>Number (0-9)</span>
                                            </div>
                                            <div className={`checklist-item ${hasSymbol ? "met" : "unmet"}`}>
                                                <Check size={12} />
                                                <span>Symbol (!@#$)</span>
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* SECTION 3: DELIVERY ADDRESS */}
                                <div className="auth-form-section-title">
                                    <span>3. Primary Delivery Address</span>
                                </div>

                                <div className="auth-form-group">
                                    <label htmlFor="reg-address">
                                        <span>Street Address / Building <span className="auth-required-asterisk">*</span></span>
                                    </label>
                                    <div className="auth-input-wrapper">
                                        <span className="auth-input-icon">
                                            <MapPin size={16} />
                                        </span>
                                        <input
                                            id="reg-address"
                                            type="text"
                                            name="address"
                                            placeholder="Flat, House no., Building, Street"
                                            value={address}
                                            onChange={(e) => {
                                                setAddress(e.target.value);
                                                if (fieldErrors.address) setFieldErrors((prev) => ({ ...prev, address: "" }));
                                            }}
                                            autoComplete="street-address"
                                            className={`auth-input-field has-left-icon ${fieldErrors.address ? "input-error" : ""}`}
                                            disabled={loading}
                                            required
                                            aria-invalid={Boolean(fieldErrors.address)}
                                        />
                                    </div>
                                    {fieldErrors.address && (
                                        <span className="auth-field-error-msg" role="alert">
                                            <AlertCircle size={12} />
                                            <span>{fieldErrors.address}</span>
                                        </span>
                                    )}
                                </div>

                                <div className="auth-form-row-3col">
                                    <div className="auth-form-group">
                                        <label htmlFor="reg-state">
                                            <span>State <span className="auth-required-asterisk">*</span></span>
                                        </label>
                                        <select
                                            id="reg-state"
                                            name="state"
                                            value={state}
                                            onChange={(e) => {
                                                setState(e.target.value);
                                                setDistrict("");
                                                setCity("");
                                                if (fieldErrors.state) setFieldErrors((prev) => ({ ...prev, state: "" }));
                                            }}
                                            className={`auth-input-field ${fieldErrors.state ? "input-error" : ""}`}
                                            disabled={loading}
                                            required
                                            aria-invalid={Boolean(fieldErrors.state)}
                                        >
                                            <option value="">Select State</option>
                                            {stateOptions.map((st) => (
                                                <option key={st} value={st}>
                                                    {st}
                                                </option>
                                            ))}
                                        </select>
                                        {fieldErrors.state && (
                                            <span className="auth-field-error-msg" role="alert">
                                                <AlertCircle size={12} />
                                                <span>{fieldErrors.state}</span>
                                            </span>
                                        )}
                                    </div>

                                    <div className="auth-form-group">
                                        <label htmlFor="reg-district">
                                            <span>District <span className="auth-required-asterisk">*</span></span>
                                        </label>
                                        <select
                                            id="reg-district"
                                            name="district"
                                            value={district}
                                            onChange={(e) => {
                                                setDistrict(e.target.value);
                                                setCity("");
                                                if (fieldErrors.district) setFieldErrors((prev) => ({ ...prev, district: "" }));
                                            }}
                                            disabled={!state || loading}
                                            className={`auth-input-field ${fieldErrors.district ? "input-error" : ""}`}
                                            required
                                            aria-invalid={Boolean(fieldErrors.district)}
                                        >
                                            <option value="">Select District</option>
                                            {districtOptions.map((dist) => (
                                                <option key={dist} value={dist}>
                                                    {dist}
                                                </option>
                                            ))}
                                        </select>
                                        {fieldErrors.district && (
                                            <span className="auth-field-error-msg" role="alert">
                                                <AlertCircle size={12} />
                                                <span>{fieldErrors.district}</span>
                                            </span>
                                        )}
                                    </div>

                                    <div className="auth-form-group">
                                        <label htmlFor="reg-city">
                                            <span>City <span className="auth-required-asterisk">*</span></span>
                                        </label>
                                        <select
                                            id="reg-city"
                                            name="city"
                                            value={city}
                                            onChange={(e) => {
                                                setCity(e.target.value);
                                                if (fieldErrors.city) setFieldErrors((prev) => ({ ...prev, city: "" }));
                                            }}
                                            disabled={!district || loading}
                                            className={`auth-input-field ${fieldErrors.city ? "input-error" : ""}`}
                                            required
                                            aria-invalid={Boolean(fieldErrors.city)}
                                        >
                                            <option value="">Select City</option>
                                            {cityOptions.map((ct) => (
                                                <option key={ct} value={ct}>
                                                    {ct}
                                                </option>
                                            ))}
                                        </select>
                                        {fieldErrors.city && (
                                            <span className="auth-field-error-msg" role="alert">
                                                <AlertCircle size={12} />
                                                <span>{fieldErrors.city}</span>
                                            </span>
                                        )}
                                    </div>
                                </div>

                                <div className="auth-form-group">
                                    <label htmlFor="reg-pincode">
                                        <span>Postal Pincode <span className="auth-required-asterisk">*</span></span>
                                    </label>
                                    <input
                                        id="reg-pincode"
                                        type="text"
                                        name="pincode"
                                        placeholder="6-digit postal pincode"
                                        value={pincode}
                                        maxLength={6}
                                        onChange={(e) => {
                                            const cleanPin = e.target.value.replace(/\D/g, "");
                                            setPincode(cleanPin);
                                            if (fieldErrors.pincode) setFieldErrors((prev) => ({ ...prev, pincode: "" }));
                                        }}
                                        className={`auth-input-field ${fieldErrors.pincode ? "input-error" : ""}`}
                                        disabled={loading}
                                        required
                                        aria-invalid={Boolean(fieldErrors.pincode)}
                                    />
                                    {fieldErrors.pincode && (
                                        <span className="auth-field-error-msg" role="alert">
                                            <AlertCircle size={12} />
                                            <span>{fieldErrors.pincode}</span>
                                        </span>
                                    )}
                                </div>

                                {/* SUBMIT BUTTON */}
                                <button
                                    type="submit"
                                    id="register-submit-btn"
                                    className="auth-submit-btn"
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <>
                                            <Loader2 size={16} className="auth-spin-icon" />
                                            <span>Verifying...</span>
                                        </>
                                    ) : (
                                        <span>Submit Registration</span>
                                    )}
                                </button>
                            </form>

                            {/* SIGN IN SWITCHER */}
                            <div className="auth-card-footer">
                                <span>Already registered? </span>
                                <Link
                                    to="/login"
                                    state={{ from: location.state?.from }}
                                >
                                    Sign in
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