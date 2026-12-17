const express = require("express");
const { verifyToken } = require("../middleware/authMiddleware");
const {
    getAddresses,
    createAddress,
    updateAddress,
    deleteAddress,
    setDefaultAddress,
} = require("../controllers/addressController");

const router = express.Router();

// Enforce authentication on all address routes
router.use(verifyToken);

router.get("/", getAddresses);
router.post("/", createAddress);
router.put("/:id", updateAddress);
router.delete("/:id", deleteAddress);
router.patch("/:id/default", setDefaultAddress);

module.exports = router;
