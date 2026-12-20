const express = require("express");
const controller = require("../controllers/couponController");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", controller.getCoupons);
router.post("/validate", controller.validateCoupon);
router.post("/", verifyToken, requireAdmin, controller.createCoupon);
router.put("/:id", verifyToken, requireAdmin, controller.updateCoupon);
router.delete("/:id", verifyToken, requireAdmin, controller.deleteCoupon);

module.exports = router;
