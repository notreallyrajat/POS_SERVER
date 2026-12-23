import { db } from "../src/prisma/db.ts";
import { BigNumber } from "@prisma/orm-postgres/runtime";


// FETCH ALL MENU ITEMS
const getAllMenuItems = async (req, res) => {
    try {
        const menuItems = await db.orm.public.MenuItems
            .orderBy((m) => m.id.asc())
            .all();

        return res.status(200).json({
            success: true,
            message: "Menu items fetched successfully",
            count: menuItems.length,
            data: menuItems
        });
    } catch (error) {
        console.error("Fetch Menu Items Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error while fetching menu items"
        });
    }
};

// CREATE MENU ITEM
const createMenuItem = async (req, res) => {
    try {
        const { name, selling_price } = req.body;

        // Validate name
        if (typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Menu item name is required"
            });
        }

        // Validate selling price
        const price = Number(selling_price);

        if (!Number.isFinite(price) || price <= 0) {
            return res.status(400).json({
                success: false,
                message: "Selling price must be a positive number"
            });
        }

        if (!/^\d+(\.\d{1,2})?$/.test(String(selling_price))) {
            return res.status(400).json({
                success: false,
                message: "Selling price can have at most 2 decimal places"
            });
        }

        const menuItem = await db.orm.public.MenuItems.create({
            name: name.trim(),
            selling_price: new BigNumber(String(selling_price))
        });

        return res.status(201).json({
            success: true,
            message: "Menu item created successfully",
            data: menuItem
        });

    } catch (error) {
        console.error("Create Menu Item Error:", error);

        if (error.sqlState === "23505") {
            return res.status(409).json({
                success: false,
                message: "Menu item already exists"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while creating menu item"
        });
    }
};


// DELETE MENU ITEM
const deleteMenuItem = async (req, res) => {
    try {
        const menuItemId = Number(req.params.id);

        if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid menu item ID is required"
            });
        }

        const menuItem = await db.orm.public.MenuItems
            .whereUnique({ id: menuItemId })
            .first();

        if (!menuItem) {
            return res.status(404).json({
                success: false,
                message: "Menu item not found"
            });
        }

        await db.orm.public.MenuItems
            .whereUnique({ id: menuItemId })
            .delete();

        return res.status(200).json({
            success: true,
            message: "Menu item deleted successfully"
        });

    } catch (error) {
        console.error("Delete Menu Item Error:", error);

        if (error.sqlState === "23503") {
            return res.status(409).json({
                success: false,
                message: "Menu item cannot be deleted because it is referenced by another record"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while deleting menu item"
        });
    }
};

export {
    getAllMenuItems,
    createMenuItem,
    deleteMenuItem
};

