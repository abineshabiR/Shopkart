const express = require("express");
const controller = require("../controllers/productController");
const { verifyToken, requireAdmin } = require("../middleware/authMiddleware");

const router = express.Router();

router.get("/", controller.getProducts);
router.get("/:id", controller.getProduct);
router.post("/", verifyToken, requireAdmin, controller.createProduct);
router.put("/:id", verifyToken, requireAdmin, controller.updateProduct);
router.delete("/:id", verifyToken, requireAdmin, controller.deleteProduct);

module.exports = router;
