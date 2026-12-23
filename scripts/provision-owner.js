import "dotenv/config";
import bcrypt from "bcrypt";
import { db } from "../src/prisma/db.ts";

/**
 * Craxnet Owner Provisioning Utility
 * Usage:
 *   node scripts/provision-owner.js "<username>" "<phone>" "<email>" "<password>" "<restaurantName>" "<initialOutletName>"
 */
export const provisionOwnerWithRestaurant = async ({
    username,
    phoneNumber,
    email,
    password,
    restaurantName,
    initialOutletName = "Main Outlet",
    address = null,
    outletPhone = null
}) => {
    const hashedPassword = await bcrypt.hash(password, 10);

    return db.transaction(async (tx) => {
        const owner = await tx.orm.public.Users.create({
            username: username.trim(),
            phoneNumber: phoneNumber.trim(),
            email: email.trim().toLowerCase(),
            password: hashedPassword,
            role: "OWNER",
            outletId: null
        });

        const restaurant = await tx.orm.public.Restaurants.create({
            restaurantName: restaurantName.trim(),
            ownerId: owner.userId,
            status: "ACTIVE"
        });

        const outlet = await tx.orm.public.Outlets.create({
            restaurantId: restaurant.restaurantId,
            outletName: initialOutletName.trim(),
            address,
            phoneNumber: outletPhone,
            status: "ACTIVE"
        });

        return { owner, restaurant, outlet };
    });
};

if (import.meta.url === `file://${process.argv[1]}`) {
    const [username, phoneNumber, email, password, restaurantName, initialOutletName] = process.argv.slice(2);

    if (!username || !phoneNumber || !email || !password || !restaurantName) {
        console.error(
            'Usage: node scripts/provision-owner.js "<username>" "<phone>" "<email>" "<password>" "<restaurantName>" [initialOutletName]'
        );
        process.exit(1);
    }

    provisionOwnerWithRestaurant({
        username,
        phoneNumber,
        email,
        password,
        restaurantName,
        initialOutletName: initialOutletName || "Main Outlet"
    })
        .then(({ owner, restaurant, outlet }) => {
            console.log("Provisioned successfully:", {
                ownerId: owner.userId,
                email: owner.email,
                restaurantId: restaurant.restaurantId,
                restaurantName: restaurant.restaurantName,
                outletId: outlet.outletId,
                outletName: outlet.outletName
            });
            return db.close();
        })
        .catch((err) => {
            console.error("Provisioning failed:", err);
            process.exit(1);
        });
}
