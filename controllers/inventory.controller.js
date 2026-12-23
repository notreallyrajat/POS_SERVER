import { db } from "../src/prisma/db.ts";
import { BigNumber } from "@prisma/orm-postgres/runtime";
import { resolveTargetOutletId, TenantScopeError } from "../middleware/middleware.auth.js";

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
        const { item_name, qty, cost_price, unit, type, outletId } = req.body;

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

        const targetOutletId = await resolveTargetOutletId(
            req,
            outletId ?? req.query?.outletId,
            { required: true, requireActive: true }
        );

        const result = await db.transaction(async (tx) => {
            const item = await tx.orm.public.Inventory.create({
                restaurantId: req.user.restaurantId,
                item_name: cleanName,
                cost_price: parsedCost.value,
                unit,
                type
            });

            const outletStock = await tx.orm.public.OutletInventory.create({
                outletId: targetOutletId,
                inventoryId: item.id,
                qty: new BigNumber(String(quantity)),
                cost_price: parsedCost.value
            });

            return {
                ...item,
                qty: outletStock.qty,
                outletId: targetOutletId
            };
        });

        return res.status(201).json({
            success: true,
            message: "Inventory item created successfully",
            item: result
        });
    } catch (error) {
        console.error("Inventory creation error:", error);

        if (error instanceof TenantScopeError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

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
        const { qty, cost_price, outletId } = req.body;

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid inventory item ID"
            });
        }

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

        const targetOutletId = await resolveTargetOutletId(
            req,
            outletId ?? req.query?.outletId,
            { required: true, requireActive: true }
        );

        const addedQty = new BigNumber(String(qty));

        const updatedItem = await db.transaction(async (tx) => {
            const inventoryItem = await tx.orm.public.Inventory
                .whereUnique({ id })
                .first();

            if (!inventoryItem || inventoryItem.restaurantId !== req.user.restaurantId) {
                return null;
            }

            const existingStock = await tx.orm.public.OutletInventory
                .where({ outletId: targetOutletId, inventoryId: id })
                .first();

            let outletStock;
            if (!existingStock) {
                outletStock = await tx.orm.public.OutletInventory.create({
                    outletId: targetOutletId,
                    inventoryId: id,
                    qty: addedQty,
                    cost_price: parsedCost ?? inventoryItem.cost_price
                });
            } else if (parsedCost) {
                const oldQty = new BigNumber(String(existingStock.qty));
                const oldCost = new BigNumber(String(existingStock.cost_price));
                const newQty = oldQty.plus(addedQty);

                const weightedCost = new BigNumber(
                    oldQty.times(oldCost)
                        .plus(addedQty.times(parsedCost))
                        .dividedBy(newQty)
                        .toFixed(2)
                );

                outletStock = await tx.orm.public.OutletInventory
                    .where({ id: existingStock.id })
                    .updateFirst({
                        qty: newQty,
                        cost_price: weightedCost
                    });
            } else {
                outletStock = await tx.orm.public.OutletInventory
                    .where({ id: existingStock.id })
                    .updateFirst((item, { fns }) => ({
                        qty: fns.add(item.qty, addedQty)
                    }));
            }

            return {
                ...inventoryItem,
                qty: outletStock.qty,
                cost_price: outletStock.cost_price,
                updated_at: outletStock.updated_at,
                outletId: targetOutletId
            };
        });

        if (!updatedItem) {
            return res.status(404).json({
                success: false,
                message: "Inventory item not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Inventory quantity updated successfully",
            item: updatedItem
        });
    } catch (error) {
        console.error("Inventory quantity update error:", error);

        if (error instanceof TenantScopeError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const deleteInventoryItem = async (req, res) => {
    try {
        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid inventory item ID"
            });
        }

        const existing = await db.orm.public.Inventory
            .whereUnique({ id })
            .first();

        if (!existing || existing.restaurantId !== req.user.restaurantId) {
            return res.status(404).json({
                success: false,
                message: "Inventory item not found"
            });
        }

        const deletedItem = await db.orm.public.Inventory
            .whereUnique({ id })
            .deleteFirst();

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

        if (error.sqlState === "23503") {
            return res.status(409).json({
                success: false,
                message: "Inventory item cannot be deleted because it is used in a recipe"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const getAllInventoryItems = async (req, res) => {
    try {
        const targetOutletId = await resolveTargetOutletId(req, req.query?.outletId, {
            required: true,
            requireActive: false
        });

        const [inventoryItems, outletStocks] = await Promise.all([
            db.orm.public.Inventory
                .where({ restaurantId: req.user.restaurantId })
                .orderBy((i) => i.id.asc())
                .all(),
            db.orm.public.OutletInventory
                .where({ outletId: targetOutletId })
                .all()
        ]);

        const stockByInventoryId = new Map(
            outletStocks.map((s) => [s.inventoryId, s])
        );

        const items = inventoryItems.map((item) => {
            const stock = stockByInventoryId.get(item.id);
            return {
                id: item.id,
                restaurantId: item.restaurantId,
                outletId: targetOutletId,
                item_name: item.item_name,
                qty: stock ? stock.qty : "0.000",
                cost_price: stock ? stock.cost_price : item.cost_price,
                unit: item.unit,
                type: item.type,
                updated_at: stock ? stock.updated_at : item.updated_at
            };
        });

        return res.status(200).json({
            success: true,
            message: "Inventory items fetched successfully",
            count: items.length,
            items
        });
    } catch (error) {
        console.error("Fetch inventory error:", error);

        if (error instanceof TenantScopeError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

export { createInventoryItem, getAllInventoryItems, addInventoryQuantity, deleteInventoryItem };
