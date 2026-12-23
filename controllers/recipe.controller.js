import { db } from "../src/prisma/db.ts";
import { BigNumber } from "@prisma/orm-postgres/runtime";

const createRecipe = async (req, res) => {
    try {
        const { menu_item_id, ingredients } = req.body;

        const menuItemId = Number(menu_item_id);

        if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Valid menu_item_id is required"
            });
        }

        if (!Array.isArray(ingredients) || ingredients.length === 0) {
            return res.status(400).json({
                success: false,
                message: "At least one ingredient is required"
            });
        }

        const seenInventoryIds = new Set();
        const cleanIngredients = [];

        for (const ingredient of ingredients) {
            const inventoryId = Number(ingredient.inventory_id);
            const quantity = Number(ingredient.qty_required);

            if (!Number.isInteger(inventoryId) || inventoryId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Every ingredient must have a valid inventory_id"
                });
            }

            if (!Number.isFinite(quantity) || quantity <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Ingredient quantities must be positive numbers"
                });
            }

            if (!/^\d+(\.\d{1,3})?$/.test(String(ingredient.qty_required))) {
                return res.status(400).json({
                    success: false,
                    message: "Ingredient quantity can have at most 3 decimal places"
                });
            }

            if (seenInventoryIds.has(inventoryId)) {
                return res.status(400).json({
                    success: false,
                    message: "Duplicate inventory items are not allowed"
                });
            }

            seenInventoryIds.add(inventoryId);

            cleanIngredients.push({
                inventory_id: inventoryId,
                qty_required: new BigNumber(String(ingredient.qty_required))
            });
        }

        // Check menu item exists and belongs to the user's restaurant
        const menuItem = await db.orm.public.MenuItems
            .whereUnique({ id: menuItemId })
            .first();

        if (!menuItem || menuItem.restaurantId !== req.user.restaurantId) {
            return res.status(404).json({
                success: false,
                message: "Menu item not found"
            });
        }

        const existingRecipe = await db.orm.public.Recipes
            .whereUnique({ menu_item_id: menuItemId })
            .first();

        if (existingRecipe) {
            return res.status(409).json({
                success: false,
                message: "Recipe already exists for this menu item"
            });
        }

        // Check all inventory items exist and belong to the user's restaurant
        for (const ingredient of cleanIngredients) {
            const inventoryItem = await db.orm.public.Inventory
                .whereUnique({ id: ingredient.inventory_id })
                .first();

            if (!inventoryItem || inventoryItem.restaurantId !== req.user.restaurantId) {
                return res.status(404).json({
                    success: false,
                    message: `Inventory item with ID ${ingredient.inventory_id} not found`
                });
            }
        }

        const result = await db.transaction(async (tx) => {
            const recipe = await tx.orm.public.Recipes.create({
                menu_item_id: menuItemId
            });

            const recipeItems = [];

            for (const ingredient of cleanIngredients) {
                const recipeItem = await tx.orm.public.Recipe_Items.create({
                    recipe_id: recipe.id,
                    inventory_id: ingredient.inventory_id,
                    qty_required: ingredient.qty_required
                });

                recipeItems.push(recipeItem);
            }

            return {
                recipe,
                ingredients: recipeItems
            };
        });

        return res.status(201).json({
            success: true,
            message: "Recipe created successfully",
            data: result
        });
    } catch (error) {
        console.error("Create Recipe Error:", error);

        if (error.sqlState === "23505") {
            return res.status(409).json({
                success: false,
                message: "Recipe or ingredient already exists"
            });
        }

        if (error.sqlState === "23503") {
            return res.status(400).json({
                success: false,
                message: "Invalid menu item or inventory reference"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while creating recipe"
        });
    }
};

const getAllRecipes = async (req, res) => {
    try {
        const allRecipes = await db.orm.public.Recipes
            .include("menuItem")
            .include("recipeItems", (ri) => ri.include("inventory"))
            .orderBy((r) => r.id.asc())
            .all();

        const recipes = allRecipes.filter(
            (r) => r.menuItem && r.menuItem.restaurantId === req.user.restaurantId
        );

        return res.status(200).json({
            success: true,
            message: "Recipes fetched successfully",
            count: recipes.length,
            data: recipes
        });
    } catch (error) {
        console.error("Fetch Recipes Error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error while fetching recipes"
        });
    }
};

export { createRecipe, getAllRecipes };
