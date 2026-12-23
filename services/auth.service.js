import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { db } from "../src/prisma/db.ts";

class AuthError extends Error {
    constructor(message, statusCode = 401) {
        super(message);
        this.statusCode = statusCode;
    }
}

const resolveUserScope = async (userId) => {
    const user = await db.orm.public.Users
        .whereUnique({ userId })
        .first();

    if (!user) {
        throw new AuthError("User not found", 401);
    }

    if (user.role === "OWNER") {
        const restaurant = await db.orm.public.Restaurants
            .whereUnique({ ownerId: user.userId })
            .first();

        if (!restaurant) {
            throw new AuthError("Owner has no associated restaurant", 403);
        }

        if (restaurant.status !== "ACTIVE") {
            throw new AuthError("Restaurant account is disabled or pending deletion", 403);
        }

        return {
            userId: user.userId,
            username: user.username,
            email: user.email,
            role: user.role,
            restaurantId: restaurant.restaurantId,
            outletId: null
        };
    }

    if (user.role === "ADMIN" || user.role === "CASHIER") {
        if (!user.outletId) {
            throw new AuthError("User is not assigned to an outlet", 403);
        }

        const outlet = await db.orm.public.Outlets
            .whereUnique({ outletId: user.outletId })
            .include("restaurant")
            .first();

        if (!outlet || !outlet.restaurant) {
            throw new AuthError("Assigned outlet or restaurant not found", 403);
        }

        if (outlet.restaurant.status !== "ACTIVE") {
            throw new AuthError("Restaurant account is disabled or pending deletion", 403);
        }

        if (outlet.status !== "ACTIVE") {
            throw new AuthError("Assigned outlet is disabled", 403);
        }

        return {
            userId: user.userId,
            username: user.username,
            email: user.email,
            role: user.role,
            restaurantId: outlet.restaurantId,
            outletId: outlet.outletId
        };
    }

    throw new AuthError("Invalid user role", 403);
};

const settoken = async (email, password) => {
    if (!email || !password) {
        throw new AuthError("Email and password are required", 400);
    }

    const user = await db.orm.public.Users
        .whereUnique({ email: email.trim().toLowerCase() })
        .first();

    if (!user) {
        throw new AuthError("Email or password does not match", 401);
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);

    if (!isPasswordValid) {
        throw new AuthError("Email or password does not match", 401);
    }

    if (!process.env.JWT_SECRET) {
        throw new Error("JWT secret is not configured");
    }

    const scope = await resolveUserScope(user.userId);

    const token = jwt.sign(
        {
            userId: scope.userId,
            email: scope.email,
            role: scope.role,
            restaurantId: scope.restaurantId,
            outletId: scope.outletId
        },
        process.env.JWT_SECRET,
        {
            algorithm: "HS256",
            expiresIn: "1d"
        }
    );

    return {
        success: true,
        token,
        user: scope
    };
};

const gettoken = async (token) => {
    try {
        if (!token) {
            throw new AuthError("Token is required", 401);
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT secret is not configured");
        }

        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ["HS256"]
            }
        );

        const scope = await resolveUserScope(decoded.userId);

        return {
            success: true,
            user: scope
        };
    } catch (error) {
        if (
            error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError" ||
            error.name === "NotBeforeError"
        ) {
            throw new AuthError("Invalid or expired token", 401);
        }

        throw error;
    }
};

export { AuthError, resolveUserScope, settoken, gettoken };
