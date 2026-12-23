import { db } from "../src/prisma/db.ts";

const sanitizeUser = (u) => ({
    userId: u.userId,
    username: u.username,
    phoneNumber: u.phoneNumber,
    email: u.email,
    role: u.role,
    outletId: u.outletId
});

const getUsers = async (req, res) => {
    try {
        let users = [];

        if (req.user.role === "OWNER") {
            const outlets = await db.orm.public.Outlets
                .where({ restaurantId: req.user.restaurantId })
                .all();
            const outletIds = outlets.map((o) => o.outletId);

            if (outletIds.length > 0) {
                users = await db.orm.public.Users
                    .where((u) => u.outletId.in(outletIds))
                    .orderBy((u) => u.userId.asc())
                    .all();
            }
        } else if (req.user.role === "ADMIN") {
            users = await db.orm.public.Users
                .where({ outletId: req.user.outletId })
                .orderBy((u) => u.userId.asc())
                .all();
        }

        const sanitized = users.map(sanitizeUser);

        return res.status(200).json({
            success: true,
            message: "Users fetched successfully",
            count: sanitized.length,
            data: sanitized
        });
    } catch (error) {
        console.error("Fetch Users Error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error while fetching users"
        });
    }
};

export { getUsers };
