const mongoose = require("mongoose");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const Otp = require("../models/Otp");
const { sendOtpWhatsApp, getWhatsAppStatus } = require("../services/whatsappService");

const isValidObjectId = (value) =>
    typeof value === "string" && /^[0-9a-fA-F]{24}$/.test(value) && mongoose.Types.ObjectId.isValid(value);

const asString = (value) => (typeof value === "string" ? value.trim() : "");
const asEmail = (value) => (typeof value === "string" ? value.toLowerCase().trim() : "");

function buildUserLookupQuery(reqUser) {
    const userId = String(reqUser?.id || reqUser?._id || "").trim();
    if (isValidObjectId(userId)) {
        return { _id: new mongoose.Types.ObjectId(userId) };
    }
    const email = asEmail(reqUser?.email);
    return email ? { email } : null;
}


// ========================================
// GENERATE CRYPTOGRAPHICALLY SECURE 6 DIGIT OTP
// ========================================

const generateOtp = () => {
    return crypto.randomInt(100000, 1000000).toString();
};


// ========================================
// PASSWORD VALIDATION
// ========================================

const validatePassword = (password) => {
    if (typeof password !== "string") {
        return "Password must be a valid string";
    }

    if (password.length < 8) {
        return "Password must be at least 8 characters";
    }

    if (!/[A-Z]/.test(password)) {
        return "Password must contain at least one uppercase letter";
    }

    if (!/[a-z]/.test(password)) {
        return "Password must contain at least one lowercase letter";
    }

    if (!/[0-9]/.test(password)) {
        return "Password must contain at least one number";
    }

    if (!/[^A-Za-z0-9]/.test(password)) {
        return "Password must contain at least one special symbol";
    }

    return null;
};


// ========================================
// REGISTER - SEND OTP
// ========================================

const registerUser = async (req, res) => {

    try {

        const {
            name,
            email,
            password,
            phone,
            address,
            city,
            district,
            state,
            pincode
        } = req.body;


        if (
            !name ||
            !email ||
            !password ||
            !phone ||
            !address ||
            !city ||
            !district ||
            !state ||
            !pincode
        ) {

            return res.status(400).json({
                message:
                    "Please complete your name, email, password, phone number and address details"
            });
        }

        if (!/^\d{10}$/.test(String(phone).trim())) {
            return res.status(400).json({
                message: "Phone number must be exactly 10 digits"
            });
        }

        if (!/^\d{6}$/.test(String(pincode).trim())) {
            return res.status(400).json({
                message: "Pincode must be exactly 6 digits"
            });
        }


        // Strong password validation

        const passwordError =
            validatePassword(password);


        if (passwordError) {

            return res.status(400).json({
                message:
                    passwordError
            });
        }


        const formattedEmail = asEmail(email);
        if (!formattedEmail) {
            return res.status(400).json({ message: "Please provide a valid email address" });
        }


        // Check existing user

        const existingUser =
            await User.findOne({
                email: formattedEmail
            });


        if (existingUser) {

            return res.status(400).json({
                message:
                    "User already exists"
            });
        }


        // Verify WhatsApp readiness before proceeding
        const waStatus = getWhatsAppStatus();
        if (!waStatus.ready) {
            console.warn(`[WhatsApp Registration] WhatsApp service is offline/not ready. Registration blocked for ${formattedEmail}.`);
            return res.status(503).json({
                message: "WhatsApp OTP delivery is currently unavailable. Please try again shortly.",
                whatsappSent: false
            });
        }

        // Generate cryptographically secure OTP
        const otp = generateOtp();

        // OTP valid for 1 minute
        const expiresAt = new Date(Date.now() + 1 * 60 * 1000);

        // Invalidate any previous OTPs for this email or phone
        await Otp.deleteMany({
            $or: [{ email: formattedEmail }, { phone: String(phone).trim() }],
            purpose: "register"
        });

        // Save OTP
        await Otp.create({
            email: formattedEmail,
            phone: String(phone).trim(),
            otp: otp,
            purpose: "register",
            expiresAt: expiresAt,
            attempts: 0
        });

        // Send OTP via WhatsApp
        let whatsappStatus = { sent: false, error: null };
        try {
            whatsappStatus = await sendOtpWhatsApp({
                phone: String(phone).trim(),
                otp,
                purpose: "register",
                name: name.trim()
            });
        } catch (waErr) {
            console.error("WhatsApp OTP error during registration:", waErr.message);
        }

        // If WhatsApp failed to deliver, do not pretend OTP was sent
        if (!whatsappStatus.sent) {
            // Clean up unreceived OTP
            await Otp.deleteMany({
                email: formattedEmail,
                purpose: "register"
            });

            console.warn(`[WhatsApp Registration] OTP delivery failed to ${phone} for ${formattedEmail}.`);
            return res.status(503).json({
                message: "WhatsApp OTP delivery is currently unavailable. Please try again shortly.",
                whatsappSent: false
            });
        }

        // Terminal output (secure, no OTP exposed)
        console.log("");
        console.log("================================");
        console.log("SHOPKART REGISTRATION OTP");
        console.log("Email:", formattedEmail);
        console.log("Phone:", phone);
        console.log("WhatsApp Status: SENT");
        console.log("Expires in: 1 minute");
        console.log("================================");
        console.log("");

        // Response
        res.status(200).json({
            message: "OTP sent successfully to your WhatsApp number",
            email: formattedEmail,
            phone: String(phone).trim(),
            whatsappSent: true,
        });


    } catch (error) {

        console.error(
            "Registration OTP error:",
            error.message
        );


        res.status(500).json({
            message:
                "Server error"
        });
    }
};


// ========================================
// RESEND REGISTRATION OTP
// ========================================

const resendRegisterOtp = async (
    req,
    res
) => {

    try {

        const {
            name,
            email,
            password,
            phone
        } = req.body;


        if (!name || !email || !password) {

            return res.status(400).json({
                message:
                    "Registration details are missing"
            });
        }


        // Strong password validation

        const passwordError =
            validatePassword(password);


        if (passwordError) {

            return res.status(400).json({
                message:
                    passwordError
            });
        }


        const formattedEmail = asEmail(email);
        if (!formattedEmail) {
            return res.status(400).json({ message: "Please provide a valid email address" });
        }


        // Check existing account

        const existingUser =
            await User.findOne({
                email: formattedEmail
            });


        if (existingUser) {

            return res.status(400).json({
                message:
                    "User already exists"
            });
        }


        // Verify WhatsApp readiness before proceeding
        const waStatus = getWhatsAppStatus();
        if (!waStatus.ready) {
            console.warn(`[WhatsApp Resend OTP] WhatsApp service is offline/not ready for ${formattedEmail}.`);
            return res.status(503).json({
                message: "WhatsApp OTP delivery is currently unavailable. Please try again shortly.",
                whatsappSent: false
            });
        }

        // Find existing phone if not supplied in req.body
        let targetPhone = phone ? String(phone).trim() : "";
        if (!targetPhone) {
            const previousOtp = await Otp.findOne({
                email: formattedEmail,
                purpose: "register"
            }).sort({ createdAt: -1 });

            if (previousOtp && previousOtp.phone) {
                targetPhone = previousOtp.phone;
            }
        }

        if (!targetPhone || !/^\d{10}$/.test(targetPhone)) {
            return res.status(400).json({
                message: "A valid 10-digit phone number is required to receive WhatsApp OTP."
            });
        }

        // Generate new cryptographically secure OTP
        const otp = generateOtp();

        // Valid for 1 minute
        const expiresAt = new Date(Date.now() + 1 * 60 * 1000);

        // Delete old OTPs for this email or phone
        await Otp.deleteMany({
            $or: [{ email: formattedEmail }, { phone: targetPhone }],
            purpose: "register"
        });

        // Save new OTP
        await Otp.create({
            email: formattedEmail,
            phone: targetPhone,
            otp: otp,
            purpose: "register",
            expiresAt: expiresAt,
            attempts: 0
        });

        // Send OTP via WhatsApp
        let whatsappStatus = { sent: false, error: null };
        try {
            whatsappStatus = await sendOtpWhatsApp({
                phone: targetPhone,
                otp,
                purpose: "register",
                name: name ? name.trim() : ""
            });
        } catch (waErr) {
            console.error("WhatsApp resend OTP error:", waErr.message);
        }

        // If WhatsApp failed to deliver, do not pretend OTP was sent
        if (!whatsappStatus.sent) {
            await Otp.deleteMany({
                email: formattedEmail,
                purpose: "register"
            });

            console.warn(`[WhatsApp Resend OTP] Delivery failed to ${targetPhone} for ${formattedEmail}.`);
            return res.status(503).json({
                message: "WhatsApp OTP delivery is currently unavailable. Please try again shortly.",
                whatsappSent: false
            });
        }

        // Terminal output (secure, no OTP exposed)
        console.log("");
        console.log("================================");
        console.log("SHOPKART REGISTRATION OTP");
        console.log("RESEND OTP");
        console.log("Email:", formattedEmail);
        console.log("Phone:", targetPhone);
        console.log("WhatsApp Status: SENT");
        console.log("Expires in: 1 minute");
        console.log("================================");
        console.log("");

        // Response
        res.status(200).json({
            message: "New OTP sent to your WhatsApp number",
            email: formattedEmail,
            phone: targetPhone,
            whatsappSent: true,
        });


    } catch (error) {

        console.error(
            "Resend registration OTP error:",
            error.message
        );


        res.status(500).json({
            message:
                "Server error"
        });
    }
};


// ========================================
// VERIFY REGISTRATION OTP
// ========================================

const verifyRegisterOtp = async (
    req,
    res
) => {

    try {

        const {
            name,
            email,
            password,
            phone,
            address,
            city,
            district,
            state,
            pincode,
            otp
        } = req.body;


        if (
            !name ||
            !email ||
            !password ||
            !phone ||
            !address ||
            !city ||
            !district ||
            !state ||
            !pincode ||
            !otp
        ) {

            return res.status(400).json({
                message:
                    "Please provide all required details and OTP"
            });
        }


        const formattedEmail = asEmail(email);
        if (!formattedEmail) {
            return res.status(400).json({ message: "Please provide a valid email address" });
        }

        if (!/^\d{10}$/.test(String(phone).trim())) {
            return res.status(400).json({
                message: "Phone number must be exactly 10 digits"
            });
        }

        if (!/^\d{6}$/.test(String(pincode).trim())) {
            return res.status(400).json({
                message: "Pincode must be exactly 6 digits"
            });
        }


        // Find OTP
        const otpRecord = await Otp.findOne({
            email: formattedEmail,
            purpose: "register"
        });

        if (!otpRecord) {
            return res.status(400).json({
                message: "OTP not found. Please request a new OTP"
            });
        }

        // Validate that phone matches the registration request phone
        if (otpRecord.phone && otpRecord.phone !== String(phone).trim()) {
            return res.status(400).json({
                message: "Phone number does not match the registration OTP request"
            });
        }

        // Check expiry
        if (new Date() > otpRecord.expiresAt) {
            await Otp.deleteOne({ _id: otpRecord._id });
            return res.status(400).json({
                message: "OTP has expired. Please request a new OTP"
            });
        }

        // Rate limit verification attempts (max 5 attempts per OTP)
        if (otpRecord.attempts && otpRecord.attempts >= 5) {
            await Otp.deleteOne({ _id: otpRecord._id });
            return res.status(400).json({
                message: "Maximum OTP verification attempts exceeded. Please request a new OTP"
            });
        }

        const cleanRegOtp = asString(otp);
        if (!cleanRegOtp || cleanRegOtp !== otpRecord.otp) {
            otpRecord.attempts = (otpRecord.attempts || 0) + 1;
            await otpRecord.save();
            return res.status(400).json({
                message: "Incorrect OTP",
                remainingAttempts: Math.max(0, 5 - otpRecord.attempts)
            });
        }


        // Check existing user

        const existingUser =
            await User.findOne({
                email:
                    formattedEmail
            });


        if (existingUser) {

            return res.status(400).json({
                message:
                    "User already exists"
            });
        }


        // Validate password again

        const passwordError =
            validatePassword(password);


        if (passwordError) {

            return res.status(400).json({
                message:
                    passwordError
            });
        }


        // Hash password

        const hashedPassword =
            await bcrypt.hash(
                password,
                10
            );


        // Create account

        const user =
            await User.create({

                name:
                    name.trim(),

                email:
                    formattedEmail,

                password:
                    hashedPassword,

                phone:
                    String(phone).trim(),

                address:
                    String(address).trim(),

                city:
                    String(city).trim(),

                district:
                    String(district).trim(),

                state:
                    String(state).trim(),

                pincode:
                    String(pincode).trim()
            });


        // Delete used OTP
        await Otp.deleteOne({
            _id: otpRecord._id
        });

        // Issue JWT token
        const token = jwt.sign(
            {
                id: user._id.toString(),
                email: user.email,
                role: user.role || "user",
                name: user.name || "Customer"
            },
            process.env.JWT_SECRET || "shopkart_secret_key",
            { expiresIn: "7d" }
        );

        res.status(201).json({
            message: "Email verified and account created successfully",
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone || "",
                address: user.address || "",
                city: user.city || "",
                district: user.district || "",
                state: user.state || "",
                pincode: user.pincode || "",
                role: user.role
            }
        });


    } catch (error) {

        console.error(
            "Registration verification error:",
            error.message
        );


        res.status(500).json({
            message:
                "Server error"
        });
    }
};


// ========================================
// FORGOT PASSWORD - SEND OTP
// ========================================

const forgotPassword = async (
    req,
    res
) => {

    try {

        const {
            email
        } = req.body;


        if (!email) {

            return res.status(400).json({
                message:
                    "Please provide your email"
            });
        }


        const formattedEmail = asEmail(email);
        if (!formattedEmail) {
            return res.status(400).json({ message: "Please provide a valid email address" });
        }


        // Check user

        const user =
            await User.findOne({
                email:
                    formattedEmail
            });


        if (!user) {

            return res.status(404).json({
                message:
                    "Invalid email ID. Please check your email and try again"
            });
        }


        // Verify WhatsApp readiness before proceeding
        const waStatus = getWhatsAppStatus();
        if (!waStatus.ready) {
            console.warn(`[WhatsApp Forgot Password] WhatsApp service is offline for ${formattedEmail}.`);
            return res.status(503).json({
                message: "WhatsApp OTP delivery is currently unavailable. Please try again shortly.",
                whatsappSent: false
            });
        }

        // Generate cryptographically secure OTP
        const otp = generateOtp();

        // Valid for 1 minute
        const expiresAt = new Date(Date.now() + 1 * 60 * 1000);

        // Delete old OTP
        await Otp.deleteMany({
            email: formattedEmail,
            purpose: "forgot-password"
        });

        // Save OTP
        await Otp.create({
            email: formattedEmail,
            phone: user.phone || "",
            otp: otp,
            purpose: "forgot-password",
            expiresAt: expiresAt,
            attempts: 0
        });

        // Send OTP via WhatsApp
        let whatsappStatus = { sent: false, error: null };
        if (user.phone) {
            try {
                whatsappStatus = await sendOtpWhatsApp({
                    phone: user.phone,
                    otp,
                    purpose: "forgot-password",
                    name: user.name || "Customer"
                });
            } catch (waErr) {
                console.error("WhatsApp forgot password OTP error:", waErr.message);
            }
        }

        if (!whatsappStatus.sent) {
            await Otp.deleteMany({
                email: formattedEmail,
                purpose: "forgot-password"
            });
            return res.status(503).json({
                message: "WhatsApp OTP delivery is currently unavailable. Please try again shortly.",
                whatsappSent: false
            });
        }

        // Terminal (secure, no OTP exposed)
        console.log("");
        console.log("================================");
        console.log("SHOPKART PASSWORD RESET OTP");
        console.log("Email:", formattedEmail);
        console.log("Phone:", user.phone || "Not set");
        console.log("WhatsApp Status: SENT");
        console.log("Expires in: 1 minute");
        console.log("================================");
        console.log("");

        res.status(200).json({
            message: "OTP sent successfully to your WhatsApp number",
            email: formattedEmail,
            phone: user.phone || "",
            whatsappSent: true,
        });

    } catch (error) {
        console.error(
            "Forgot password OTP error:",
            error.message
        );

        res.status(500).json({
            message:
                "Server error"
        });
    }
};


// ========================================
// RESEND FORGOT PASSWORD OTP
// ========================================

const resendForgotPasswordOtp =
    async (
        req,
        res
    ) => {

        try {

            const {
                email
            } = req.body;


            if (!email) {

                return res.status(400).json({
                    message:
                        "Please provide your email"
                });
            }


            const formattedEmail = asEmail(email);
        if (!formattedEmail) {
            return res.status(400).json({ message: "Please provide a valid email address" });
        }


            // Check user

            const user =
                await User.findOne({
                    email:
                        formattedEmail
                });


            if (!user) {

                return res.status(404).json({
                    message:
                        "Invalid email ID. Please check your email and try again"
                });
            }


            // Verify WhatsApp readiness before proceeding
            const waStatus = getWhatsAppStatus();
            if (!waStatus.ready) {
                console.warn(`[WhatsApp Resend Forgot Password] WhatsApp service is offline for ${formattedEmail}.`);
                return res.status(503).json({
                    message: "WhatsApp OTP delivery is currently unavailable. Please try again shortly.",
                    whatsappSent: false
                });
            }

            // Generate cryptographically secure OTP
            const otp = generateOtp();

            // Valid for 1 minute
            const expiresAt = new Date(Date.now() + 1 * 60 * 1000);

            // Delete old OTP
            await Otp.deleteMany({
                email: formattedEmail,
                purpose: "forgot-password"
            });

            // Save OTP
            await Otp.create({
                email: formattedEmail,
                phone: user.phone || "",
                otp: otp,
                purpose: "forgot-password",
                expiresAt: expiresAt,
                attempts: 0
            });

            // Send OTP via WhatsApp
            let whatsappStatus = { sent: false, error: null };
            if (user.phone) {
                try {
                    whatsappStatus = await sendOtpWhatsApp({
                        phone: user.phone,
                        otp,
                        purpose: "forgot-password",
                        name: user.name || "Customer"
                    });
                } catch (waErr) {
                    console.error("WhatsApp resend forgot password OTP error:", waErr.message);
                }
            }

            if (!whatsappStatus.sent) {
                await Otp.deleteMany({
                    email: formattedEmail,
                    purpose: "forgot-password"
                });
                return res.status(503).json({
                    message: "WhatsApp OTP delivery is currently unavailable. Please try again shortly.",
                    whatsappSent: false
                });
            }

            // Terminal (secure, no OTP exposed)
            console.log("");
            console.log("================================");
            console.log("SHOPKART PASSWORD RESET OTP");
            console.log("RESEND OTP");
            console.log("Email:", formattedEmail);
            console.log("Phone:", user.phone || "Not set");
            console.log("WhatsApp Status: SENT");
            console.log("Expires in: 1 minute");
            console.log("================================");
            console.log("");

            res.status(200).json({
                message: "New OTP sent to your WhatsApp number",
                email: formattedEmail,
                phone: user.phone || "",
                whatsappSent: true,
            });


        } catch (error) {

            console.error(
                "Resend forgot password OTP error:",
                error.message
            );


            res.status(500).json({
                message:
                    "Server error"
            });
        }
    };


// ========================================
// VERIFY FORGOT PASSWORD OTP
// ========================================

const verifyForgotPasswordOtp =
    async (
        req,
        res
    ) => {

        try {

            const {
                email,
                otp
            } = req.body;


            if (!email || !otp) {

                return res.status(400).json({
                    message:
                        "Please provide email and OTP"
                });
            }


            const formattedEmail = asEmail(email);
        if (!formattedEmail) {
            return res.status(400).json({ message: "Please provide a valid email address" });
        }


            const otpRecord =
                await Otp.findOne({

                    email:
                        formattedEmail,

                    purpose:
                        "forgot-password"
                });


            if (!otpRecord) {

                return res.status(400).json({
                    message:
                        "OTP not found. Please request a new OTP"
                });
            }


            // Check expiry

            if (
                new Date() >
                otpRecord.expiresAt
            ) {

                await Otp.deleteOne({
                    _id:
                        otpRecord._id
                });


                return res.status(400).json({
                    message:
                        "OTP has expired. Please request a new OTP"
                });
            }


            // Rate limit verification attempts (max 5 attempts per OTP)
            if (otpRecord.attempts && otpRecord.attempts >= 5) {
                await Otp.deleteOne({ _id: otpRecord._id });
                return res.status(400).json({
                    message: "Maximum OTP verification attempts exceeded. Please request a new OTP"
                });
            }

            const cleanForgotOtp = asString(otp);
            // Check OTP
            if (!cleanForgotOtp || cleanForgotOtp !== otpRecord.otp) {
                otpRecord.attempts = (otpRecord.attempts || 0) + 1;
                await otpRecord.save();
                return res.status(400).json({
                    message: "Incorrect OTP",
                    remainingAttempts: Math.max(0, 5 - otpRecord.attempts)
                });
            }


            // Delete OTP

            await Otp.deleteOne({
                _id:
                    otpRecord._id
            });

            // Persist short-lived server verification marker & issue single-purpose resetToken
            const verifiedNow = new Date();
            const expiresAtReset = new Date(verifiedNow.getTime() + 10 * 60 * 1000);
            await User.updateOne(
                { email: formattedEmail },
                {
                    $set: {
                        passwordResetVerifiedAt: verifiedNow,
                        passwordResetExpiresAt: expiresAtReset,
                    },
                }
            );

            const resetToken = jwt.sign(
                { email: formattedEmail, purpose: "password_reset" },
                process.env.JWT_SECRET || "shopkart_secret_key",
                { expiresIn: "10m" }
            );

            res.status(200).json({

                message:
                    "OTP verified successfully",

                verified:
                    true,

                resetToken
            });


        } catch (error) {

            console.error(
                "Forgot password verification error:",
                error.message
            );


            res.status(500).json({
                message:
                    "Server error"
            });
        }
    };


// ========================================
// RESET PASSWORD
// ========================================

const resetPassword = async (
    req,
    res
) => {

    try {

        const {
            email,
            password,
            resetToken
        } = req.body || {};


        const formattedEmail = asEmail(email);
        if (!formattedEmail || typeof password !== "string" || !password) {

            return res.status(400).json({
                message:
                    "Please provide email and new password"
            });
        }


        const passwordError =
            validatePassword(password);


        if (passwordError) {

            return res.status(400).json({
                message:
                    passwordError
            });
        }


        const user =
            await User.findOne({
                email:
                    formattedEmail
            });


        if (!user) {

            return res.status(404).json({
                message:
                    "Invalid email ID"
            });
        }

        // Enforce OTP verification (via resetToken JWT or unexpired DB verification window)
        let resetAuthorized = false;
        if (typeof resetToken === "string" && resetToken.trim()) {
            try {
                const decoded = jwt.verify(
                    resetToken.trim(),
                    process.env.JWT_SECRET || "shopkart_secret_key"
                );
                if (decoded?.purpose === "password_reset" && asEmail(decoded.email) === formattedEmail) {
                    resetAuthorized = true;
                }
            } catch {
                resetAuthorized = false;
            }
        } else if (user.passwordResetExpiresAt && new Date() <= new Date(user.passwordResetExpiresAt)) {
            resetAuthorized = true;
        }

        if (!resetAuthorized) {
            return res.status(403).json({
                message: "OTP verification is required before resetting your password. Please verify your OTP again."
            });
        }


        const hashedPassword =
            await bcrypt.hash(
                password,
                10
            );


        user.password =
            hashedPassword;
        user.passwordResetVerifiedAt = null;
        user.passwordResetExpiresAt = null;


        await user.save();


        res.status(200).json({

            message:
                "Password reset successfully"
        });


    } catch (error) {

        console.error(
            "Reset password error:",
            error.message
        );


        res.status(500).json({
            message:
                "Server error"
        });
    }
};


// ========================================
// LOGIN
// ========================================

const loginUser = async (
    req,
    res
) => {

    try {

        const {
            email,
            password
        } = req.body;


        if (!email || !password) {

            return res.status(400).json({
                message:
                    "Please provide email and password"
            });
        }


        const formattedEmail = asEmail(email);
        if (!formattedEmail) {
            return res.status(400).json({ message: "Please provide a valid email address" });
        }

        // Support Admin Login
        const adminEmail = "admin@shopkart.com";
        const adminPassword = "Admin@12345";
        if (formattedEmail === adminEmail && password === adminPassword) {
            const adminToken = jwt.sign(
                {
                    id: "admin",
                    email: adminEmail,
                    role: "admin",
                    name: "ShopKart Admin"
                },
                process.env.JWT_SECRET || "shopkart_secret_key",
                { expiresIn: "7d" }
            );

            return res.status(200).json({
                message: "Login successful",
                token: adminToken,
                user: {
                    id: "admin",
                    name: "ShopKart Admin",
                    email: adminEmail,
                    role: "admin",
                    phone: "",
                    address: "",
                    city: "",
                    state: "",
                    pincode: ""
                }
            });
        }

        const user =
            await User.findOne({
                email:
                    formattedEmail
            });


        if (!user) {

            return res.status(401).json({
                message:
                    "Invalid email or password"
            });
        }


        const passwordMatch =
            await bcrypt.compare(
                password,
                user.password
            );


        if (!passwordMatch) {

            return res.status(401).json({
                message:
                    "Invalid email or password"
            });
        }

        if (user.accountStatus === "Blocked" || user.accountStatus === "Suspended") {
            return res.status(403).json({
                message: `Your account is currently ${user.accountStatus.toLowerCase()}. Please contact customer support.`
            });
        }

        // Issue JWT token
        const token = jwt.sign(
            {
                id: user._id.toString(),
                email: user.email,
                role: user.role || "user",
                name: user.name || user.fullName || "User",
                phone: user.phone || user.mobileNumber || ""
            },
            process.env.JWT_SECRET || "shopkart_secret_key",
            { expiresIn: "7d" }
        );

        res.status(200).json({
            message: "Login successful",
            token,
            user: {
                id: user._id,
                name: user.name || user.fullName || "User",
                email: user.email,
                phone: user.phone || user.mobileNumber || "",
                address: user.address || "",
                city: user.city || "",
                state: user.state || "",
                pincode: user.pincode || "",
                role: user.role || "user"
            }
        });


    } catch (error) {

        console.error(
            "Login error:",
            error.message
        );


        res.status(500).json({
            message:
                "Server error"
        });
    }
};


// ========================================
// GET ALL CUSTOMERS / USERS (ADMIN)
// ========================================

const getCustomers = async (req, res) => {
    try {
        const users = await User.find({})
            .select("-password")
            .sort({ createdAt: -1 })
            .lean();

        const formatted = users.map((u) => ({
            id: u._id.toString(),
            _id: u._id.toString(),
            name: u.name || u.fullName || "Customer",
            fullName: u.fullName || u.name || "Customer",
            email: u.email || "",
            phone: u.phone || u.mobileNumber || "",
            mobileNumber: u.mobileNumber || u.phone || "",
            address: u.address || "",
            city: u.city || "",
            district: u.district || "",
            state: u.state || "",
            pincode: u.pincode || "",
            role: u.role || "user",
            joinDate: u.createdAt || new Date().toISOString(),
            status: u.accountStatus || "Active",
        }));

        res.status(200).json({
            success: true,
            count: formatted.length,
            customers: formatted,
            users: formatted,
        });
    } catch (error) {
        console.error("Get customers error:", error.message);
        res.status(500).json({
            success: false,
            message: "Unable to fetch customers from database",
        });
    }
};

// ========================================
// UPDATE CUSTOMER ACCOUNT STATUS (ADMIN)
// ========================================
const updateCustomerStatus = async (req, res) => {
    try {
        const targetId = String(req.params.id || "").trim();
        const { status } = req.body || {};
        const validStatuses = ["Active", "Blocked", "Suspended"];

        if (!isValidObjectId(targetId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid customer ID format.",
            });
        }

        if (!status || !validStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: `Status must be one of: ${validStatuses.join(", ")}`,
            });
        }

        const updated = await User.findByIdAndUpdate(
            targetId,
            { $set: { accountStatus: status } },
            { returnDocument: "after" }
        ).select("-password");

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Customer account not found.",
            });
        }

        return res.status(200).json({
            success: true,
            message: `Customer status updated to ${status}.`,
            customer: {
                id: updated._id.toString(),
                _id: updated._id.toString(),
                name: updated.name || updated.fullName || "Customer",
                email: updated.email,
                status: updated.accountStatus,
            },
        });
    } catch (error) {
        console.error("Update customer status error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to update customer account status.",
        });
    }
};

// ========================================
// UPDATE PROFILE
// ========================================
const updateProfile = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id && !req.user.email)) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to update profile.",
            });
        }

        const { name, phone, address, city, district, state, pincode, dateOfBirth } = req.body || {};
        const query = buildUserLookupQuery(req.user);
        if (!query) {
            return res.status(400).json({
                success: false,
                message: "Invalid user identity in token.",
            });
        }

        const user = await User.findOne(query);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User account not found.",
            });
        }

        if (name && typeof name === "string") {
            user.name = name.trim();
            user.fullName = name.trim();
        }
        if (phone && typeof phone === "string") {
            user.phone = phone.trim();
            user.mobileNumber = phone.trim();
        }
        if (address && typeof address === "string") user.address = address.trim();
        if (city && typeof city === "string") user.city = city.trim();
        if (district && typeof district === "string") user.district = district.trim();
        if (state && typeof state === "string") user.state = state.trim();
        if (pincode && typeof pincode === "string") user.pincode = pincode.trim();
        if (dateOfBirth && typeof dateOfBirth === "string") user.dateOfBirth = dateOfBirth.trim();

        await user.save();

        return res.status(200).json({
            success: true,
            message: "Profile updated successfully.",
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                phone: user.phone || "",
                address: user.address || "",
                city: user.city || "",
                district: user.district || "",
                state: user.state || "",
                pincode: user.pincode || "",
                dateOfBirth: user.dateOfBirth || "",
                role: user.role || "user",
            },
        });
    } catch (error) {
        console.error("Update profile error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Server error updating profile.",
        });
    }
};

// ========================================
// CHANGE PASSWORD (AUTHENTICATED)
// ========================================
const changePassword = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id && !req.user.email)) {
            return res.status(401).json({
                success: false,
                message: "Authentication is required to change password.",
            });
        }

        const { currentPassword, newPassword } = req.body;
        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                success: false,
                message: "Please provide both current and new password.",
            });
        }

        const passwordError = validatePassword(newPassword);
        if (passwordError) {
            return res.status(400).json({
                success: false,
                message: passwordError,
            });
        }

        const query = buildUserLookupQuery(req.user);
        if (!query) {
            return res.status(400).json({
                success: false,
                message: "Invalid user identity in token.",
            });
        }

        const user = await User.findOne(query);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User account not found.",
            });
        }

        const isMatch = await bcrypt.compare(currentPassword, user.password);
        if (!isMatch) {
            return res.status(400).json({
                success: false,
                message: "Current password is incorrect.",
            });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        user.password = hashedPassword;
        await user.save();

        return res.status(200).json({
            success: true,
            message: "Password changed successfully.",
        });
    } catch (error) {
        console.error("Change password error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Server error changing password.",
        });
    }
};

// ========================================
// EXPORT
// ========================================

// ========================================
// GET WISHLIST (AUTHENTICATED)
// ========================================
const getWishlist = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id && !req.user.email)) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }
        const query = buildUserLookupQuery(req.user);
        if (!query) {
            return res.status(400).json({ success: false, message: "Invalid user identity." });
        }

        const Product = require("../models/Product");
        const mongoose = require("mongoose");
        const rawUser = await User.findOne(query).lean();
        if (!rawUser) {
            return res.status(404).json({ success: false, message: "User account not found." });
        }

        const rawWishlist = Array.isArray(rawUser.wishlist) ? rawUser.wishlist : [];
        const validObjIds = rawWishlist
            .map((w) => String(w?._id || w || "").trim())
            .filter((s) => /^[0-9a-fA-F]{24}$/.test(s) && mongoose.Types.ObjectId.isValid(s))
            .map((s) => new mongoose.Types.ObjectId(s));

        const legacyStrings = rawWishlist
            .map((w) => String(w?._id || w || "").trim())
            .filter((s) => s && !/^[0-9a-fA-F]{24}$/.test(s));

        let legacyProducts = [];
        if (legacyStrings.length > 0) {
            legacyProducts = await Product.find({
                $or: [{ productId: { $in: legacyStrings } }, { sku: { $in: legacyStrings } }],
            }).lean();
        }

        const resolvedIds = [
            ...validObjIds,
            ...legacyProducts.map((p) => p._id),
        ];
        const uniqueIdStrs = [...new Set(resolvedIds.map((id) => String(id)))];
        const uniqueObjIds = uniqueIdStrs.map((id) => new mongoose.Types.ObjectId(id));

        const products = uniqueObjIds.length > 0
            ? await Product.find({ _id: { $in: uniqueObjIds } }).lean()
            : [];

        return res.json({ success: true, wishlist: products });
    } catch (err) {
        console.error("Get wishlist error:", err.message);
        return res.status(500).json({ success: false, message: "Unable to load wishlist" });
    }
};

// ========================================
// TOGGLE WISHLIST ITEM (AUTHENTICATED)
// ========================================
const toggleWishlist = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id && !req.user.email)) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }
        const { productId } = req.body;
        if (!productId) {
            return res.status(400).json({ success: false, message: "productId is required" });
        }

        const mongoose = require("mongoose");
        const Product = require("../models/Product");

        const isMongoId = typeof productId === "string" && mongoose.Types.ObjectId.isValid(productId) && /^[0-9a-fA-F]{24}$/.test(productId);
        const prod = await Product.findOne({
            $or: [
                ...(isMongoId ? [{ _id: new mongoose.Types.ObjectId(productId) }] : []),
                { productId: String(productId) },
                { sku: String(productId) },
            ],
        });

        if (!prod) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }
        const query = buildUserLookupQuery(req.user);
        if (!query) {
            return res.status(400).json({ success: false, message: "Invalid user identity." });
        }

        const user = await User.findOne(query);
        if (!user) {
            return res.status(404).json({ success: false, message: "User account not found." });
        }

        user.wishlist = (Array.isArray(user.wishlist) ? user.wishlist : [])
            .map((id) => String(id?._id || id || "").trim())
            .filter((s) => /^[0-9a-fA-F]{24}$/.test(s) && mongoose.Types.ObjectId.isValid(s))
            .map((s) => new mongoose.Types.ObjectId(s));
        const prodIdStr = prod._id.toString();
        const existingIdx = user.wishlist.findIndex((id) => id && id.toString() === prodIdStr);

        let wishlisted = false;
        if (existingIdx >= 0) {
            user.wishlist.splice(existingIdx, 1);
            wishlisted = false;
        } else {
            user.wishlist.push(prod._id);
            wishlisted = true;
        }
        await User.updateOne({ _id: user._id }, { $set: { wishlist: user.wishlist } });

        return res.json({ success: true, wishlisted, wishlist: user.wishlist });
    } catch (err) {
        console.error("Toggle wishlist error:", err.message);
        return res.status(500).json({ success: false, message: "Unable to update wishlist" });
    }
};

// ========================================
// SYNC WISHLIST ITEMS (AUTHENTICATED)
// ========================================
const syncWishlist = async (req, res) => {
    try {
        if (!req.user || (!req.user.id && !req.user._id && !req.user.email)) {
            return res.status(401).json({ success: false, message: "Authentication required" });
        }
        const { productIds } = req.body;
        const query = buildUserLookupQuery(req.user);
        if (!query) {
            return res.status(400).json({ success: false, message: "Invalid user identity." });
        }

        if (!Array.isArray(productIds)) {
            const user = await User.findOne(query).select("wishlist");
            return res.json({ success: true, wishlist: user?.wishlist || [] });
        }

        if (productIds.length === 0) {
            const updated = await User.findOneAndUpdate(
                query,
                { $set: { wishlist: [] } },
                { returnDocument: "after" }
            ).select("wishlist");
            return res.json({ success: true, wishlist: [] });
        }

        const Product = require("../models/Product");
        const validMongoIds = productIds
            .filter((id) => mongoose.Types.ObjectId.isValid(id) && /^[0-9a-fA-F]{24}$/.test(id))
            .map((id) => new mongoose.Types.ObjectId(id));
        const stringIds = productIds.map(String);

        const products = await Product.find({
            $or: [
                ...(validMongoIds.length > 0 ? [{ _id: { $in: validMongoIds } }] : []),
                { productId: { $in: stringIds } },
                { sku: { $in: stringIds } },
            ],
        }).select("_id");

        const targetObjIds = products.map((p) => p._id);

        const updated = await User.findOneAndUpdate(
            query,
            { $set: { wishlist: targetObjIds } },
            { returnDocument: "after" }
        ).select("wishlist");

        return res.json({ success: true, wishlist: updated?.wishlist || [] });
    } catch (err) {
        console.error("Sync wishlist error:", err.message);
        return res.status(500).json({ success: false, message: "Unable to sync wishlist" });
    }
};

module.exports = {
    registerUser,
    resendRegisterOtp,
    verifyRegisterOtp,
    forgotPassword,
    resendForgotPasswordOtp,
    verifyForgotPasswordOtp,
    resetPassword,
    loginUser,
    getCustomers,
    updateProfile,
    changePassword,
    getWishlist,
    toggleWishlist,
    syncWishlist,
    updateCustomerStatus,
};
