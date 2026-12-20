const mongoose = require("mongoose");
const Coupon = require("../models/Coupon");

const INITIAL_COUPONS = [
    {
        code: "WELCOME10",
        description: "10% Instant Discount on your purchase",
        discountType: "percentage",
        discountValue: 10,
        minimumOrder: 999,
        maximumDiscount: 1000,
        startDate: new Date("2024-01-01"),
        endDate: new Date("2028-12-31"),
        usageLimit: 5000,
        usedCount: 142,
        status: "Active",
        active: true
    },
    {
        code: "TECHSAVE500",
        description: "Flat ₹500 OFF on electronics and gadgets",
        discountType: "fixed",
        discountValue: 500,
        minimumOrder: 4999,
        maximumDiscount: 500,
        startDate: new Date("2024-01-01"),
        endDate: new Date("2028-12-31"),
        usageLimit: 2000,
        usedCount: 88,
        status: "Active",
        active: true
    },
    {
        code: "FESTIVE2000",
        description: "Flat ₹2,000 OFF on premium smartphones and laptops",
        discountType: "fixed",
        discountValue: 2000,
        minimumOrder: 25000,
        maximumDiscount: 2000,
        startDate: new Date("2024-01-01"),
        endDate: new Date("2028-12-31"),
        usageLimit: 1000,
        usedCount: 35,
        status: "Active",
        active: true
    }
];

let initialCouponsChecked = false;
async function ensureInitialCoupons() {
    if (initialCouponsChecked || mongoose.connection.readyState !== 1) return;
    initialCouponsChecked = true;
    try {
        const count = await Coupon.countDocuments({});
        if (count === 0) {
            await Coupon.insertMany(INITIAL_COUPONS);
            console.log("Seeded initial valid ShopKart coupons into MongoDB");
        }
    } catch (err) {
        initialCouponsChecked = false;
        console.warn("Coupon auto-seed error:", err.message);
    }
}

function normalizeCouponData(c) {
    const minOrder = Number(c.minimumOrder ?? c.minPurchaseAmount ?? c.minOrder ?? 0) || 0;
    const discValue = Number(c.discountValue ?? c.value ?? 0) || 0;
    const maxDisc = Number(c.maximumDiscount ?? c.maxDiscount ?? 0) || 0;
    const discType = String(c.discountType || "percentage").toLowerCase().includes("flat") || String(c.discountType).toLowerCase().includes("fixed") ? "fixed" : "percentage";
    const expiry = c.endDate || c.expiryDate || c.validUntil || null;
    const isAct = (c.status ? c.status === "Active" : true) && c.isActive !== false && c.active !== false;

    return {
        id: c._id || c.id,
        _id: c._id || c.id,
        code: String(c.code || "").toUpperCase(),
        description: c.description || (discType === "percentage" ? `${discValue}% OFF on orders above ₹${minOrder}` : `Flat ₹${discValue} OFF on orders above ₹${minOrder}`),
        discountType: discType,
        discountValue: discValue,
        minimumOrder: minOrder,
        maximumDiscount: maxDisc,
        startDate: c.startDate || c.validFrom || null,
        endDate: expiry,
        status: isAct ? "Active" : "Inactive",
        active: isAct,
        usageLimit: Number(c.usageLimit || 0),
        usedCount: Number(c.usedCount || 0)
    };
}

// GET /api/coupons
exports.getCoupons = async (req, res) => {
    try {
        await ensureInitialCoupons();
        const coupons = await Coupon.find({}).sort({ createdAt: -1 }).lean();
        return res.json({
            success: true,
            coupons: coupons.map(normalizeCouponData)
        });
    } catch (error) {
        console.error("GET COUPONS ERROR:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch coupons",
            error: error.message
        });
    }
};

// POST /api/coupons/validate
exports.validateCoupon = async (req, res) => {
    try {
        await ensureInitialCoupons();
        const { code } = req.body || {};
        const cleanCode = String(code || "").trim().toUpperCase();
        const rawAmount = req.body.orderAmount ?? req.body.orderTotal ?? req.body.totalAmount ?? req.body.subtotal ?? 0;
        const orderAmount = Number(rawAmount) || 0;

        if (!cleanCode) {
            return res.status(400).json({
                success: false,
                valid: false,
                message: "Please enter a coupon code."
            });
        }

        const rawCoupon = await Coupon.findOne({ code: cleanCode }).lean();
        if (!rawCoupon) {
            return res.status(404).json({
                success: false,
                valid: false,
                message: `Coupon code '${cleanCode}' is invalid.`
            });
        }

        const coupon = normalizeCouponData(rawCoupon);

        if (!coupon.active) {
            return res.status(400).json({
                success: false,
                valid: false,
                message: `Coupon '${cleanCode}' is currently inactive.`
            });
        }

        const now = new Date();
        if (coupon.startDate && new Date(coupon.startDate) > now) {
            return res.status(400).json({
                success: false,
                valid: false,
                message: `Coupon '${cleanCode}' is not active yet.`
            });
        }

        if (coupon.endDate && new Date(coupon.endDate) < now) {
            return res.status(400).json({
                success: false,
                valid: false,
                message: `Coupon '${cleanCode}' has expired.`
            });
        }

        const numOrderAmount = Number(orderAmount) || 0;
        if (coupon.minimumOrder && numOrderAmount < coupon.minimumOrder) {
            return res.status(400).json({
                success: false,
                valid: false,
                message: `Coupon '${cleanCode}' requires a minimum order of ₹${coupon.minimumOrder.toLocaleString("en-IN")}.`
            });
        }

        if (coupon.usageLimit > 0 && coupon.usedCount >= coupon.usageLimit) {
            return res.status(400).json({
                success: false,
                valid: false,
                message: `Coupon '${cleanCode}' has reached its maximum usage limit.`
            });
        }

        // Calculate discount
        let discount = 0;
        if (coupon.discountType === "percentage") {
            discount = Math.round((numOrderAmount * coupon.discountValue) / 100);
            if (coupon.maximumDiscount > 0 && discount > coupon.maximumDiscount) {
                discount = coupon.maximumDiscount;
            }
        } else {
            discount = Math.min(coupon.discountValue, numOrderAmount);
        }

        return res.json({
            success: true,
            valid: true,
            code: coupon.code,
            discountType: coupon.discountType,
            discountValue: coupon.discountValue,
            discountAmount: discount,
            discount: discount,
            finalAmount: Math.max(0, numOrderAmount - discount),
            coupon
        });
    } catch (error) {
        console.error("VALIDATE COUPON ERROR:", error);
        return res.status(500).json({
            success: false,
            valid: false,
            message: "Failed to validate coupon",
            error: error.message
        });
    }
};

function pickCouponFields(body = {}) {
    const allowed = [
        "code",
        "description",
        "discountType",
        "discountValue",
        "value",
        "minimumOrder",
        "minPurchaseAmount",
        "maximumDiscount",
        "maxDiscount",
        "startDate",
        "validFrom",
        "endDate",
        "expiryDate",
        "usageLimit",
        "status",
        "active",
        "isActive",
    ];
    const data = {};
    for (const key of allowed) {
        if (body[key] !== undefined) data[key] = body[key];
    }
    if (data.code) {
        data.code = String(data.code).trim().toUpperCase();
    }
    if (data.status !== undefined && data.active === undefined) {
        data.active = data.status === "Active";
        data.isActive = data.status === "Active";
    } else if (data.active !== undefined && data.status === undefined) {
        data.status = data.active ? "Active" : "Inactive";
        data.isActive = Boolean(data.active);
    }
    return data;
}

// POST /api/coupons
exports.createCoupon = async (req, res) => {
    try {
        const data = pickCouponFields(req.body || {});
        if (!data.code) {
            return res.status(400).json({ success: false, message: "Coupon code is required." });
        }

        const coupon = await Coupon.create(data);
        return res.status(201).json({
            success: true,
            message: "Coupon created successfully",
            coupon
        });
    } catch (error) {
        const status = error?.code === 11000 || error?.name === "ValidationError" ? 400 : 500;
        return res.status(status).json({
            success: false,
            message: error?.code === 11000 ? "Coupon code already exists." : (error.message || "Failed to create coupon")
        });
    }
};

// PUT /api/coupons/:id
exports.updateCoupon = async (req, res) => {
    try {
        const id = String(req.params.id || "").trim();
        if (!mongoose.Types.ObjectId.isValid(id) || !/^[0-9a-fA-F]{24}$/.test(id)) {
            return res.status(400).json({ success: false, message: "Invalid coupon ID format." });
        }

        const data = pickCouponFields(req.body || {});
        const coupon = await Coupon.findByIdAndUpdate(
            id,
            { $set: data },
            { returnDocument: "after", runValidators: true }
        );
        if (!coupon) {
            return res.status(404).json({ success: false, message: "Coupon not found." });
        }

        return res.json({
            success: true,
            message: "Coupon updated successfully",
            coupon
        });
    } catch (error) {
        const status = error?.code === 11000 || error?.name === "ValidationError" ? 400 : 500;
        return res.status(status).json({
            success: false,
            message: error.message || "Failed to update coupon"
        });
    }
};

// DELETE /api/coupons/:id
exports.deleteCoupon = async (req, res) => {
    try {
        const id = String(req.params.id || "").trim();
        if (!mongoose.Types.ObjectId.isValid(id) || !/^[0-9a-fA-F]{24}$/.test(id)) {
            return res.status(400).json({ success: false, message: "Invalid coupon ID format." });
        }

        const deleted = await Coupon.findByIdAndDelete(id);
        if (!deleted) {
            return res.status(404).json({ success: false, message: "Coupon not found." });
        }

        return res.json({
            success: true,
            message: "Coupon deleted successfully"
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to delete coupon"
        });
    }
};
