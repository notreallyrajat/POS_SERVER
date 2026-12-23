import { db } from "../src/prisma/db.ts";
import {
    BigNumber,
    IsolationLevel
} from "@prisma/orm-postgres/runtime";
import { resolveTargetOutletId, TenantScopeError } from "../middleware/middleware.auth.js";

class BillError extends Error {
    constructor(message, statusCode = 400) {
        super(message);
        this.statusCode = statusCode;
    }
}

const getSqlState = (error) => {
    let current = error;

    while (current) {
        if (current.sqlState) return current.sqlState;
        current = current.cause;
    }

    return null;
};

const withTransactionRetry = async (operation, maxAttempts = 3) => {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
            return await db.transaction(
                operation,
                { isolationLevel: IsolationLevel.Serializable }
            );
        } catch (error) {
            const sqlState = getSqlState(error);

            const retryable =
                sqlState === "40001" ||
                sqlState === "40P01";

            if (!retryable || attempt === maxAttempts) {
                throw error;
            }
        }
    }
};

const createBill = async (req, res) => {
    try {
        const { items, payment_method, outletId } = req.body;

        if (!Array.isArray(items) || items.length === 0) {
            throw new BillError("At least one menu item is required");
        }

        const allowedPaymentMethods = ["CASH", "UPI", "CARD"];

        if (!allowedPaymentMethods.includes(payment_method)) {
            throw new BillError("Invalid payment method");
        }

        const targetOutletId = await resolveTargetOutletId(req, outletId, {
            required: true,
            requireActive: true
        });

        const itemMap = new Map();

        for (const item of items) {
            const { menu_item_id, quantity } = item ?? {};

            if (
                !Number.isSafeInteger(menu_item_id) ||
                menu_item_id <= 0 ||
                !Number.isSafeInteger(quantity) ||
                quantity <= 0
            ) {
                throw new BillError("Invalid menu_item_id or quantity");
            }

            const newQuantity = (itemMap.get(menu_item_id) || 0) + quantity;

            if (!Number.isSafeInteger(newQuantity)) {
                throw new BillError("Item quantity is too large");
            }

            itemMap.set(menu_item_id, newQuantity);
        }

        const cleanItems = Array.from(
            itemMap,
            ([menu_item_id, quantity]) => ({
                menu_item_id,
                quantity
            })
        );

        const result = await withTransactionRetry(async (tx) => {
            let totalAmount = new BigNumber("0");
            let totalCost = new BigNumber("0");

            const billItems = [];
            const requiredInventory = new Map();
            const inventoryCache = new Map();

            for (const item of cleanItems) {
                const menuItem = await tx.orm.public.MenuItems
                    .whereUnique({ id: item.menu_item_id })
                    .first();

                if (!menuItem || menuItem.restaurantId !== req.user.restaurantId) {
                    throw new BillError(
                        `Menu item ${item.menu_item_id} not found`,
                        404
                    );
                }

                const recipe = await tx.orm.public.Recipes
                    .whereUnique({ menu_item_id: menuItem.id })
                    .first();

                if (!recipe) {
                    throw new BillError(
                        `Recipe not found for ${menuItem.name}`,
                        409
                    );
                }

                const recipeItems = await tx.orm.public.Recipe_Items
                    .where({ recipe_id: recipe.id })
                    .all();

                if (recipeItems.length === 0) {
                    throw new BillError(
                        `Recipe for ${menuItem.name} has no ingredients`,
                        409
                    );
                }

                const unitPrice = new BigNumber(String(menuItem.selling_price));
                const lineTotal = unitPrice.times(item.quantity);
                totalAmount = totalAmount.plus(lineTotal);

                let unitCostRaw = new BigNumber("0");

                for (const ingredient of recipeItems) {
                    const inventoryId = ingredient.inventory_id;
                    let cached = inventoryCache.get(inventoryId);

                    if (!cached) {
                        const inventoryItem = await tx.orm.public.Inventory
                            .whereUnique({ id: inventoryId })
                            .first();

                        if (!inventoryItem || inventoryItem.restaurantId !== req.user.restaurantId) {
                            throw new BillError(
                                `Inventory item ${inventoryId} not found`,
                                409
                            );
                        }

                        const outletStock = await tx.orm.public.OutletInventory
                            .where({ outletId: targetOutletId, inventoryId })
                            .first();

                        cached = {
                            item_name: inventoryItem.item_name,
                            cost_price: outletStock
                                ? outletStock.cost_price
                                : inventoryItem.cost_price
                        };

                        inventoryCache.set(inventoryId, cached);
                    }

                    const qtyRequired = new BigNumber(String(ingredient.qty_required));
                    const ingredientCost = qtyRequired.times(
                        new BigNumber(String(cached.cost_price))
                    );

                    unitCostRaw = unitCostRaw.plus(ingredientCost);

                    const requiredQty = qtyRequired.times(item.quantity);

                    if (requiredInventory.has(inventoryId)) {
                        requiredInventory.set(
                            inventoryId,
                            requiredInventory.get(inventoryId).plus(requiredQty)
                        );
                    } else {
                        requiredInventory.set(inventoryId, requiredQty);
                    }
                }

                const unitCost = new BigNumber(unitCostRaw.toFixed(2));
                const lineCost = new BigNumber(unitCost.times(item.quantity).toFixed(2));
                totalCost = totalCost.plus(lineCost);

                billItems.push({
                    menu_item_id: menuItem.id,
                    quantity: item.quantity,
                    unit_price: unitPrice,
                    line_total: lineTotal,
                    unit_cost: unitCost,
                    line_cost: lineCost
                });
            }

            // Deduct stock atomically from outlet_inventory for targetOutletId ONLY
            for (const [inventoryId, requiredQty] of requiredInventory) {
                const cached = inventoryCache.get(inventoryId);

                const stockUpdate = tx.raw.sql`
                    UPDATE "outlet_inventory"
                    SET
                        "qty" = "qty" - ${requiredQty.toString()}::numeric,
                        "updated_at" = CURRENT_TIMESTAMP
                    WHERE
                        "outlet_id" = ${targetOutletId}
                        AND "inventory_id" = ${inventoryId}
                        AND "qty" >= ${requiredQty.toString()}::numeric
                `.affectedCount().build();

                const updateResult = await tx.execute(stockUpdate);

                if (updateResult.affectedRows !== 1) {
                    throw new BillError(
                        `Insufficient stock for ${cached.item_name}`,
                        409
                    );
                }
            }

            const bill = await tx.orm.public.Bills.create({
                outletId: targetOutletId,
                cashier_id: req.user.userId,
                total_amount: totalAmount,
                total_cost: totalCost,
                payment_method,
                payment_status: "PAID"
            });

            const createdItems = [];

            for (const item of billItems) {
                const createdItem = await tx.orm.public.Bill_Items.create({
                    bill_id: bill.id,
                    menu_item_id: item.menu_item_id,
                    quantity: item.quantity,
                    unit_price: item.unit_price,
                    line_total: item.line_total,
                    unit_cost: item.unit_cost,
                    line_cost: item.line_cost
                });

                createdItems.push(createdItem);
            }

            return {
                bill,
                billItems: createdItems
            };
        });

        return res.status(201).json({
            success: true,
            message: "Bill created successfully",
            data: {
                bill_id: result.bill.id,
                outlet_id: result.bill.outletId,
                total_amount: String(result.bill.total_amount),
                total_cost: String(result.bill.total_cost),
                payment_method: result.bill.payment_method,
                payment_status: result.bill.payment_status,
                items: result.billItems.map((item) => ({
                    menu_item_id: item.menu_item_id,
                    quantity: item.quantity,
                    unit_price: String(item.unit_price),
                    line_total: String(item.line_total),
                    unit_cost: String(item.unit_cost),
                    line_cost: String(item.line_cost)
                }))
            }
        });
    } catch (error) {
        console.error("Create Bill Error:", error);

        if (error instanceof BillError || error instanceof TenantScopeError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        const sqlState = getSqlState(error);

        if (sqlState === "23503") {
            return res.status(409).json({
                success: false,
                message: "A referenced record does not exist"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while creating bill"
        });
    }
};

const getAllBills = async (req, res) => {
    try {
        let allowedOutletIds = [];

        if (req.user.role === "CASHIER" || req.user.role === "ADMIN") {
            const targetOutletId = await resolveTargetOutletId(req, req.query?.outletId, {
                required: true,
                requireActive: false
            });
            allowedOutletIds = [targetOutletId];
        } else if (req.user.role === "OWNER") {
            if (req.query?.outletId !== undefined && req.query.outletId !== "") {
                const targetOutletId = await resolveTargetOutletId(req, req.query.outletId, {
                    required: true,
                    requireActive: false
                });
                allowedOutletIds = [targetOutletId];
            } else {
                const outlets = await db.orm.public.Outlets
                    .where({ restaurantId: req.user.restaurantId })
                    .all();
                allowedOutletIds = outlets.map((o) => o.outletId);
            }
        }

        const bills = allowedOutletIds.length === 0
            ? []
            : await db.orm.public.Bills
                .where((b) => b.outletId.in(allowedOutletIds))
                .include("billItems", (bi) => bi.include("menuItem"))
                .orderBy((b) => b.id.desc())
                .all();

        const formattedBills = bills.map((bill) => ({
            id: bill.id,
            outlet_id: bill.outletId,
            cashier_id: bill.cashier_id,
            total_amount: String(bill.total_amount),
            total_cost: String(bill.total_cost),
            payment_method: bill.payment_method,
            payment_status: bill.payment_status,
            created_at: bill.created_at,
            items: bill.billItems.map((item) => ({
                id: item.id,
                menu_item_id: item.menu_item_id,
                menu_item_name: item.menuItem?.name ?? null,
                quantity: item.quantity,
                unit_price: String(item.unit_price),
                line_total: String(item.line_total),
                unit_cost: String(item.unit_cost),
                line_cost: String(item.line_cost)
            }))
        }));

        return res.status(200).json({
            success: true,
            message: "Bills fetched successfully",
            count: formattedBills.length,
            data: formattedBills
        });
    } catch (error) {
        console.error("Fetch Bills Error:", error);

        if (error instanceof TenantScopeError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while fetching bills"
        });
    }
};

export { createBill, getAllBills };
