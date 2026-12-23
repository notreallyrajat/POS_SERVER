import { db } from "../src/prisma/db.ts";

const getOutlets = async (req, res) => {
    try {
        let outlets;

        if (req.user.role === "OWNER") {
            outlets = await db.orm.public.Outlets
                .where({ restaurantId: req.user.restaurantId })
                .orderBy((o) => o.outletId.asc())
                .all();
        } else {
            const outlet = await db.orm.public.Outlets
                .whereUnique({ outletId: req.user.outletId })
                .first();
            outlets = outlet ? [outlet] : [];
        }

        return res.status(200).json({
            success: true,
            message: "Outlets fetched successfully",
            count: outlets.length,
            data: outlets
        });
    } catch (error) {
        console.error("Fetch Outlets Error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error while fetching outlets"
        });
    }
};

const createOutlet = async (req, res) => {
    try {
        const { outletName, address, phoneNumber } = req.body;

        if (typeof outletName !== "string" || !outletName.trim()) {
            return res.status(400).json({
                success: false,
                message: "outletName is required"
            });
        }

        if (address !== undefined && address !== null && typeof address !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid address"
            });
        }

        if (phoneNumber !== undefined && phoneNumber !== null && typeof phoneNumber !== "string") {
            return res.status(400).json({
                success: false,
                message: "Invalid phoneNumber"
            });
        }

        const outlet = await db.orm.public.Outlets.create({
            restaurantId: req.user.restaurantId,
            outletName: outletName.trim(),
            address: address ? address.trim() : null,
            phoneNumber: phoneNumber ? phoneNumber.trim() : null,
            status: "ACTIVE"
        });

        return res.status(201).json({
            success: true,
            message: "Outlet created successfully",
            data: outlet
        });
    } catch (error) {
        console.error("Create Outlet Error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error while creating outlet"
        });
    }
};

const updateOutlet = async (req, res) => {
    try {
        const outletId = Number(req.params.id);

        if (!Number.isInteger(outletId) || outletId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid outlet ID"
            });
        }

        const existing = await db.orm.public.Outlets
            .whereUnique({ outletId })
            .first();

        if (!existing || existing.restaurantId !== req.user.restaurantId) {
            return res.status(404).json({
                success: false,
                message: "Outlet not found"
            });
        }

        const { outletName, address, phoneNumber, status } = req.body;
        const updates = {};

        if (outletName !== undefined) {
            if (typeof outletName !== "string" || !outletName.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "outletName cannot be empty"
                });
            }
            updates.outletName = outletName.trim();
        }

        if (address !== undefined) {
            if (address !== null && typeof address !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "Invalid address"
                });
            }
            updates.address = address ? address.trim() : null;
        }

        if (phoneNumber !== undefined) {
            if (phoneNumber !== null && typeof phoneNumber !== "string") {
                return res.status(400).json({
                    success: false,
                    message: "Invalid phoneNumber"
                });
            }
            updates.phoneNumber = phoneNumber ? phoneNumber.trim() : null;
        }

        if (status !== undefined) {
            if (!["ACTIVE", "DISABLED"].includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid status. Allowed: ACTIVE, DISABLED"
                });
            }
            updates.status = status;
        }

        if (Object.keys(updates).length === 0) {
            return res.status(400).json({
                success: false,
                message: "No valid fields provided to update"
            });
        }

        const updated = await db.orm.public.Outlets
            .where({ outletId })
            .updateFirst(updates);

        return res.status(200).json({
            success: true,
            message: "Outlet updated successfully",
            data: updated
        });
    } catch (error) {
        console.error("Update Outlet Error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error while updating outlet"
        });
    }
};

export { getOutlets, createOutlet, updateOutlet };
