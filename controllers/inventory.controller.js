import { db } from "../src/prisma/db.ts";
import { BigNumber } from "@prisma/orm-postgres/runtime";

const parseCostPrice = (value) => {
    if (
        value === undefined ||
        value === null ||
        !["number", "string"].includes(typeof value) ||
        String(value).trim() === ""
    ) {
        return { error: "A valid cost_price is required" };
    }

    const numericCost = Number(value);

    if (!Number.isFinite(numericCost) || numericCost < 0) {
        return { error: "cost_price must be a valid non-negative number" };
    }

    if (!/^\d+(\.\d{1,2})?$/.test(String(value).trim())) {
        return { error: "cost_price can have a maximum of 2 decimal places" };
    }

    return { value: new BigNumber(String(value).trim()) };
};

const createInventoryItem = async (req, res) => {
    try {
        const { item_name, qty, cost_price, unit, type } = req.body;

        // 1. Validate required fields
        if (
            item_name === undefined ||
            qty === undefined ||
            cost_price === undefined ||
            unit === undefined ||
            type === undefined
        ) {
            return res.status(400).json({
                success: false,
                message: "All fields (item_name, qty, cost_price, unit, type) are required"
            });
        }

        // 2. Validate input types
        if (
            typeof item_name !== "string" ||
            !["number", "string"].includes(typeof qty) ||
            typeof unit !== "string" ||
            typeof type !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid input types"
            });
        }

        const cleanName = item_name.trim();
        const quantity = Number(qty);

        if (!cleanName) {
            return res.status(400).json({
                success: false,
                message: "Item name cannot be empty"
            });
        }

        if (!Number.isFinite(quantity) || quantity < 0) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be a valid non-negative number"
            });
        }

        const parsedCost = parseCostPrice(cost_price);

        if (parsedCost.error) {
            return res.status(400).json({
                success: false,
                message: parsedCost.error
            });
        }

        // 3. Validate enums
        const allowedUnits = ["KG", "GRAM", "LITRE", "ML", "PIECE"];
        const allowedTypes = ["RAW_MATERIAL", "PACKAGED_GOOD"];

        if (!allowedUnits.includes(unit)) {
            return res.status(400).json({
                success: false,
                message: "Invalid inventory unit"
            });
        }

        if (!allowedTypes.includes(type)) {
            return res.status(400).json({
                success: false,
                message: "Invalid inventory type"
            });
        }

        // 4. Create inventory item
        const item = await db.orm.public.Inventory.create({
            item_name: cleanName,
            qty: new BigNumber(String(quantity)),
            cost_price: parsedCost.value,
            unit,
            type
        });

        // 5. Send response
        return res.status(201).json({
            success: true,
            message: "Inventory item created successfully",
            item
        });

    } catch (error) {
        console.error("Inventory creation error:", error);

        if (error.sqlState === "23505") {
            return res.status(409).json({
                success: false,
                message: "An inventory item with this name already exists"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


const addInventoryQuantity = async (req, res) => {
    try {
        const id = Number(req.params.id);
        const { qty, cost_price } = req.body;

        // 1. Validate item ID
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid inventory item ID"
            });
        }

        // 2. Validate quantity
        if (
            qty === undefined ||
            !["number", "string"].includes(typeof qty) ||
            String(qty).trim() === ""
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid quantity is required"
            });
        }

        const quantity = Number(qty);

        if (!Number.isFinite(quantity) || quantity <= 0) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be greater than zero"
            });
        }

        if (!/^\d+(\.\d{1,3})?$/.test(String(qty))) {
            return res.status(400).json({
                success: false,
                message: "Quantity can have a maximum of 3 decimal places"
            });
        }

        let parsedCost = null;
        if (cost_price !== undefined) {
            const costCheck = parseCostPrice(cost_price);
            if (costCheck.error) {
                return res.status(400).json({
                    success: false,
                    message: costCheck.error
                });
            }
            parsedCost = costCheck.value;
        }

        // 3. Add quantity (and update weighted average cost if cost_price provided)
        let updatedItem;
        const addedQty = new BigNumber(String(qty));

        if (parsedCost) {
            updatedItem = await db.transaction(async (tx) => {
                const existing = await tx.orm.public.Inventory
                    .whereUnique({ id })
                    .first();

                if (!existing) {
                    return null;
                }

                const oldQty = new BigNumber(String(existing.qty));
                const oldCost = new BigNumber(String(existing.cost_price));
                const newQty = oldQty.plus(addedQty);

                const weightedCost = new BigNumber(
                    oldQty.times(oldCost)
                        .plus(addedQty.times(parsedCost))
                        .dividedBy(newQty)
                        .toFixed(2)
                );

                return tx.orm.public.Inventory
                    .where({ id })
                    .updateFirst({
                        qty: newQty,
                        cost_price: weightedCost
                    });
            });
        } else {
            updatedItem = await db.orm.public.Inventory
                .where({ id })
                .updateFirst((item, { fns }) => ({
                    qty: fns.add(item.qty, addedQty)
                }));
        }

        // 4. Check whether item exists
        if (!updatedItem) {
            return res.status(404).json({
                success: false,
                message: "Inventory item not found"
            });
        }

        // 5. Send response
        return res.status(200).json({
            success: true,
            message: "Inventory quantity updated successfully",
            item: updatedItem
        });

    } catch (error) {
        console.error("Inventory quantity update error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


const deleteInventoryItem = async (req, res) => {
    try {
        const id = Number(req.params.id);

        // Validate ID
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid inventory item ID"
            });
        }

        // Delete the item using Prisma 8
        const deletedItem = await db.orm.public.Inventory
            .whereUnique({ id })
            .deleteFirst();

        // Check if item exists
        if (!deletedItem) {
            return res.status(404).json({
                success: false,
                message: "Inventory item not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Inventory item deleted successfully",
            deletedItem: {
                id: deletedItem.id,
                item_name: deletedItem.item_name
            }
        });

    } catch (error) {
        console.error("Inventory deletion error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


const getAllInventoryItems = async (req, res) => {
    try {
        const items = await db.orm.public.Inventory.all();

        return res.status(200).json({
            success: true,
            message: "Inventory items fetched successfully",
            count: items.length,
            items
        });
    } catch (error) {
        console.error("Fetch inventory error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};


export {createInventoryItem,getAllInventoryItems,addInventoryQuantity,deleteInventoryItem}