import { db } from "../src/prisma/db.ts";

const RETENTION_DAYS = 30;

const getRestaurant = async (req, res) => {
    try {
        const restaurant = await db.orm.public.Restaurants
            .whereUnique({ restaurantId: req.user.restaurantId })
            .first();

        if (!restaurant) {
            return res.status(404).json({
                success: false,
                message: "Restaurant not found"
            });
        }

        const outlets = await db.orm.public.Outlets
            .where({ restaurantId: restaurant.restaurantId })
            .orderBy((o) => o.outletId.asc())
            .all();

        return res.status(200).json({
            success: true,
            message: "Restaurant fetched successfully",
            data: {
                ...restaurant,
                outlets
            }
        });
    } catch (error) {
        console.error("Get Restaurant Error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const exportRestaurantData = async (req, res) => {
    try {
        const restaurantId = req.user.restaurantId;

        const restaurant = await db.orm.public.Restaurants
            .whereUnique({ restaurantId })
            .first();

        if (!restaurant) {
            return res.status(404).json({
                success: false,
                message: "Restaurant not found"
            });
        }

        const [outlets, categories, menuItems, inventoryItems] = await Promise.all([
            db.orm.public.Outlets.where({ restaurantId }).all(),
            db.orm.public.Categories.where({ restaurantId }).all(),
            db.orm.public.MenuItems.where({ restaurantId }).all(),
            db.orm.public.Inventory.where({ restaurantId }).all()
        ]);

        const outletIds = outlets.map((o) => o.outletId);
        const menuItemIds = menuItems.map((m) => m.id);

        const [users, outletInventory, bills, recipes] = await Promise.all([
            outletIds.length > 0
                ? db.orm.public.Users.where((u) => u.outletId.in(outletIds)).all()
                : [],
            outletIds.length > 0
                ? db.orm.public.OutletInventory.where((oi) => oi.outletId.in(outletIds)).all()
                : [],
            outletIds.length > 0
                ? db.orm.public.Bills
                    .where((b) => b.outletId.in(outletIds))
                    .include("billItems")
                    .all()
                : [],
            menuItemIds.length > 0
                ? db.orm.public.Recipes
                    .where((r) => r.menu_item_id.in(menuItemIds))
                    .include("recipeItems")
                    .all()
                : []
        ]);

        const sanitizedUsers = users.map(({ password, ...rest }) => rest);

        return res.status(200).json({
            success: true,
            message: "Restaurant data exported successfully",
            exportedAt: new Date().toISOString(),
            data: {
                restaurant,
                outlets,
                users: sanitizedUsers,
                categories,
                menuItems,
                recipes,
                inventoryItems,
                outletInventory,
                bills
            }
        });
    } catch (error) {
        console.error("Export Restaurant Data Error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error while exporting restaurant data"
        });
    }
};

const requestRestaurantDeletion = async (req, res) => {
    try {
        const restaurantId = req.user.restaurantId;

        const now = new Date();
        const scheduledFor = new Date(now.getTime() + RETENTION_DAYS * 24 * 60 * 60 * 1000);

        const updated = await db.transaction(async (tx) => {
            const restaurant = await tx.orm.public.Restaurants
                .where({ restaurantId })
                .updateFirst({
                    status: "PENDING_DELETION",
                    deletionRequestedAt: now,
                    deletionScheduledFor: scheduledFor
                });

            await tx.execute(
                tx.raw.sql`
                    UPDATE "outlets"
                    SET "status" = 'DISABLED'
                    WHERE "restaurant_id" = ${restaurantId}
                `.affectedCount().build()
            );

            return restaurant;
        });

        return res.status(200).json({
            success: true,
            message: "Restaurant marked pending deletion. Access disabled while retaining records for legal/backup obligations.",
            data: {
                restaurantId: updated.restaurantId,
                status: updated.status,
                deletionRequestedAt: updated.deletionRequestedAt,
                deletionScheduledFor: updated.deletionScheduledFor
            }
        });
    } catch (error) {
        console.error("Request Restaurant Deletion Error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error while requesting restaurant deletion"
        });
    }
};

export { getRestaurant, exportRestaurantData, requestRestaurantDeletion };
