const express = require("express");

const {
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
} = require("../controllers/authController");

const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

// GET ALL CUSTOMERS (ADMIN)
router.get(
    "/customers",
    verifyToken,
    requireAdmin,
    getCustomers
);

router.get(
    "/users",
    verifyToken,
    requireAdmin,
    getCustomers
);

// UPDATE CUSTOMER ACCOUNT STATUS (ADMIN)
router.patch(
    "/customers/:id/status",
    verifyToken,
    requireAdmin,
    updateCustomerStatus
);


// REGISTER
router.post(
    "/register",
    registerUser
);


// RESEND REGISTER OTP
router.post(
    "/resend-register-otp",
    resendRegisterOtp
);


// VERIFY REGISTER OTP
router.post(
    "/verify-register-otp",
    verifyRegisterOtp
);


// LOGIN
router.post(
    "/login",
    loginUser
);


// FORGOT PASSWORD
router.post(
    "/forgot-password",
    forgotPassword
);


// RESEND FORGOT PASSWORD OTP
router.post(
    "/resend-forgot-password-otp",
    resendForgotPasswordOtp
);


// VERIFY FORGOT PASSWORD OTP
router.post(
    "/verify-forgot-password-otp",
    verifyForgotPasswordOtp
);


// RESET PASSWORD
router.post(
    "/reset-password",
    resetPassword
);

// UPDATE PROFILE (AUTHENTICATED)
router.put(
    "/profile",
    verifyToken,
    updateProfile
);

// CHANGE PASSWORD (AUTHENTICATED)
router.put(
    "/change-password",
    verifyToken,
    changePassword
);

// WISHLIST (AUTHENTICATED)
router.get("/wishlist", verifyToken, getWishlist);
router.post("/wishlist/toggle", verifyToken, toggleWishlist);
router.post("/wishlist/sync", verifyToken, syncWishlist);

module.exports = router;