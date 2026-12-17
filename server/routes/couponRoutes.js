const express = require("express");
const controller = require("../controllers/couponController");

const router = express.Router();

router.get("/", controller.getCoupons);
router.post("/validate", controller.validateCoupon);
router.post("/", controller.createCoupon);
router.put("/:id", controller.updateCoupon);
router.delete("/:id", controller.deleteCoupon);

module.exports = router;
