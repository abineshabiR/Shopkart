const mongoose = require("mongoose");
const Address = require("../models/Address");
const User = require("../models/User");

/**
 * Helper to normalize address object for frontend consumption
 */
function formatAddress(addr) {
    if (!addr) return null;
    const id = addr._id ? addr._id.toString() : addr.id;
    return {
        id,
        _id: id,
        userId: addr.userId ? addr.userId.toString() : "",
        name: addr.fullName || addr.name || "",
        fullName: addr.fullName || addr.name || "",
        mobile: addr.mobileNumber || addr.mobile || addr.phone || "",
        mobileNumber: addr.mobileNumber || addr.mobile || addr.phone || "",
        house: addr.houseNumber || addr.house || "",
        houseNumber: addr.houseNumber || addr.house || "",
        street: addr.street || "",
        area: addr.area || "",
        landmark: addr.landmark || "",
        city: addr.city || "",
        district: addr.district || "",
        state: addr.state || "",
        pincode: addr.pincode || "",
        label: addr.addressType || addr.label || "Home",
        addressType: addr.addressType || addr.label || "Home",
        isDefault: Boolean(addr.isDefault),
        isDefaultShipping: Boolean(addr.isDefault || addr.isDefaultShipping),
        isDefaultBilling: Boolean(addr.isDefaultBilling),
        createdAt: addr.createdAt,
        updatedAt: addr.updatedAt,
    };
}

/**
 * GET /api/addresses
 * Retrieve all saved addresses for the authenticated user.
 */
exports.getAddresses = async (req, res) => {
    try {
        const userId = String(req.user.id || req.user._id || "");
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const isObjectId = mongoose.Types.ObjectId.isValid(userId) && /^[0-9a-fA-F]{24}$/.test(userId);
        const query = {
            $or: [
                { userId: userId },
                ...(isObjectId ? [{ userId: new mongoose.Types.ObjectId(userId) }] : []),
            ],
        };

        let addresses = await Address.find(query).sort({ isDefault: -1, createdAt: -1 }).lean();

        // If no addresses in the collection, check if the User document has profile address fields
        if (addresses.length === 0) {
            let user = null;
            if (isObjectId) {
                user = await User.findById(userId).lean();
            } else {
                user = await User.findOne({ $or: [{ username: userId }, { email: userId }] }).lean();
            }
            if (user && (user.address || user.street || user.city)) {
                const profileAddr = {
                    userId: user._id,
                    fullName: user.fullName || user.name || req.user.name || "Customer",
                    mobileNumber: user.mobileNumber || user.phone || "",
                    houseNumber: user.address || "",
                    street: user.street || "",
                    area: user.area || user.district || "",
                    city: user.city || "",
                    state: user.state || "",
                    pincode: user.pincode || "",
                    addressType: "Home",
                    isDefault: true,
                };
                const created = await Address.create(profileAddr);
                addresses = [created.toObject ? created.toObject() : created];
            }
        }

        const formatted = addresses.map(formatAddress);

        return res.json({
            success: true,
            count: formatted.length,
            addresses: formatted,
        });
    } catch (error) {
        console.error("Get addresses error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to retrieve saved addresses.",
        });
    }
};

/**
 * POST /api/addresses
 * Add a new delivery address for the authenticated user.
 */
exports.createAddress = async (req, res) => {
    try {
        const userId = String(req.user.id || req.user._id || "");
        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required.",
            });
        }

        const body = req.body || {};
        const fullName = String(body.fullName || body.name || req.user.name || "").trim();
        const mobileNumber = String(body.mobileNumber || body.mobile || body.phone || "").trim();
        const houseNumber = String(body.houseNumber || body.house || body.address || "").trim();
        const street = String(body.street || "").trim();
        const area = String(body.area || "").trim();
        const landmark = String(body.landmark || "").trim();
        const city = String(body.city || "").trim();
        const district = String(body.district || "").trim();
        const state = String(body.state || "").trim();
        const pincode = String(body.pincode || "").trim();
        const addressType = ["Home", "Work", "Other"].includes(body.addressType || body.label)
            ? (body.addressType || body.label)
            : "Home";

        if (!fullName || !mobileNumber || (!houseNumber && !street) || !city || !state || !pincode) {
            return res.status(400).json({
                success: false,
                message: "Please complete all required address fields (Name, Mobile, House/Street, City, State, Pincode).",
            });
        }

        const isObjectId = mongoose.Types.ObjectId.isValid(userId) && /^[0-9a-fA-F]{24}$/.test(userId);
        const query = {
            $or: [
                { userId: userId },
                ...(isObjectId ? [{ userId: new mongoose.Types.ObjectId(userId) }] : []),
            ],
        };

        const existingCount = await Address.countDocuments(query);
        const requestedDefault = Boolean(body.isDefault || body.isDefaultShipping || existingCount === 0);

        if (requestedDefault && existingCount > 0) {
            await Address.updateMany(query, { $set: { isDefault: false, isDefaultShipping: false } });
        }

        const newAddress = await Address.create({
            userId: isObjectId ? new mongoose.Types.ObjectId(userId) : userId,
            fullName,
            mobileNumber,
            houseNumber,
            street,
            area,
            landmark,
            city,
            district,
            state,
            pincode,
            addressType,
            isDefault: requestedDefault,
            isDefaultBilling: Boolean(body.isDefaultBilling),
        });

        return res.status(201).json({
            success: true,
            message: "Address saved successfully.",
            address: formatAddress(newAddress),
        });
    } catch (error) {
        console.error("Create address error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to save address in database.",
        });
    }
};

/**
 * PUT /api/addresses/:id
 * Update an existing address owned by the authenticated user.
 */
exports.updateAddress = async (req, res) => {
    try {
        const userId = String(req.user.id || req.user._id || "");
        const addressId = String(req.params.id || "").trim();

        if (!mongoose.Types.ObjectId.isValid(addressId) || !/^[0-9a-fA-F]{24}$/.test(addressId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid address ID.",
            });
        }

        const existing = await Address.findById(addressId);
        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Address not found.",
            });
        }

        // Verify ownership
        if (existing.userId.toString() !== userId) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You do not own this address.",
            });
        }

        const body = req.body || {};
        if (body.fullName !== undefined || body.name !== undefined) {
            existing.fullName = String(body.fullName || body.name || "").trim();
        }
        if (body.mobileNumber !== undefined || body.mobile !== undefined) {
            existing.mobileNumber = String(body.mobileNumber || body.mobile || "").trim();
        }
        if (body.houseNumber !== undefined || body.house !== undefined) {
            existing.houseNumber = String(body.houseNumber || body.house || "").trim();
        }
        if (body.street !== undefined) existing.street = String(body.street).trim();
        if (body.area !== undefined) existing.area = String(body.area).trim();
        if (body.landmark !== undefined) existing.landmark = String(body.landmark).trim();
        if (body.city !== undefined) existing.city = String(body.city).trim();
        if (body.district !== undefined) existing.district = String(body.district).trim();
        if (body.state !== undefined) existing.state = String(body.state).trim();
        if (body.pincode !== undefined) existing.pincode = String(body.pincode).trim();
        if (body.addressType !== undefined || body.label !== undefined) {
            const label = body.addressType || body.label;
            if (["Home", "Work", "Other"].includes(label)) existing.addressType = label;
        }

        const requestedDefault = body.isDefault !== undefined ? Boolean(body.isDefault) : (body.isDefaultShipping !== undefined ? Boolean(body.isDefaultShipping) : null);
        if (requestedDefault === true) {
            const isObjectId = mongoose.Types.ObjectId.isValid(userId) && /^[0-9a-fA-F]{24}$/.test(userId);
            const query = {
                $or: [
                    { userId: userId },
                    ...(isObjectId ? [{ userId: new mongoose.Types.ObjectId(userId) }] : []),
                ],
                _id: { $ne: existing._id },
            };
            await Address.updateMany(query, { $set: { isDefault: false, isDefaultShipping: false } });
            existing.isDefault = true;
            existing.isDefaultShipping = true;
        } else if (requestedDefault === false) {
            existing.isDefault = false;
            existing.isDefaultShipping = false;
        }

        if (body.isDefaultBilling !== undefined) {
            existing.isDefaultBilling = Boolean(body.isDefaultBilling);
        }

        const saved = await existing.save();

        return res.json({
            success: true,
            message: "Address updated successfully.",
            address: formatAddress(saved),
        });
    } catch (error) {
        console.error("Update address error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to update address.",
        });
    }
};

/**
 * DELETE /api/addresses/:id
 * Delete an address owned by the authenticated user.
 */
exports.deleteAddress = async (req, res) => {
    try {
        const userId = String(req.user.id || req.user._id || "");
        const addressId = String(req.params.id || "").trim();

        if (!mongoose.Types.ObjectId.isValid(addressId) || !/^[0-9a-fA-F]{24}$/.test(addressId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid address ID.",
            });
        }

        const existing = await Address.findById(addressId);
        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Address not found.",
            });
        }

        if (existing.userId.toString() !== userId) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You do not own this address.",
            });
        }

        const wasDefault = existing.isDefault;
        await Address.deleteOne({ _id: existing._id });

        // If the deleted address was default, promote the next available address to default
        if (wasDefault) {
            const isObjectId = mongoose.Types.ObjectId.isValid(userId) && /^[0-9a-fA-F]{24}$/.test(userId);
            const query = {
                $or: [
                    { userId: userId },
                    ...(isObjectId ? [{ userId: new mongoose.Types.ObjectId(userId) }] : []),
                ],
            };
            const nextAddr = await Address.findOne(query).sort({ createdAt: -1 });
            if (nextAddr) {
                nextAddr.isDefault = true;
                await nextAddr.save();
            }
        }

        return res.json({
            success: true,
            message: "Address deleted successfully.",
        });
    } catch (error) {
        console.error("Delete address error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to delete address.",
        });
    }
};

/**
 * PATCH /api/addresses/:id/default
 * Set address as default shipping address.
 */
exports.setDefaultAddress = async (req, res) => {
    try {
        const userId = String(req.user.id || req.user._id || "");
        const addressId = String(req.params.id || "").trim();

        if (!mongoose.Types.ObjectId.isValid(addressId) || !/^[0-9a-fA-F]{24}$/.test(addressId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid address ID.",
            });
        }

        const existing = await Address.findById(addressId);
        if (!existing) {
            return res.status(404).json({
                success: false,
                message: "Address not found.",
            });
        }

        if (existing.userId.toString() !== userId) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You do not own this address.",
            });
        }

        const isObjectId = mongoose.Types.ObjectId.isValid(userId) && /^[0-9a-fA-F]{24}$/.test(userId);
        const query = {
            $or: [
                { userId: userId },
                ...(isObjectId ? [{ userId: new mongoose.Types.ObjectId(userId) }] : []),
            ],
            _id: { $ne: existing._id },
        };

        await Address.updateMany(query, { $set: { isDefault: false, isDefaultShipping: false } });
        existing.isDefault = true;
        existing.isDefaultShipping = true;
        await existing.save();

        return res.json({
            success: true,
            message: "Default address updated successfully.",
            address: formatAddress(existing),
        });
    } catch (error) {
        console.error("Set default address error:", error.message);
        return res.status(500).json({
            success: false,
            message: "Unable to set default address.",
        });
    }
};
