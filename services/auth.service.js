import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { db } from "../src/prisma/db.ts";

const settoken = async (email, password) => {
    try {
        // 1. Validate required fields
        if (!email || !password) {
            throw new Error("Email and password are required");
        }

        // 2. Find user by email
        const user = await db.orm.public.Users
            .whereUnique({ email: email.trim().toLowerCase() })
            .first();

        // 3. Check whether user exists
        if (!user) {
            throw new Error("Email or password does not match");
        }

        // 4. Compare entered password with stored hash
        const isPasswordValid = await bcrypt.compare(
            password,
            user.password
        );

        if (!isPasswordValid) {
            throw new Error("Email or password does not match");
        }

        // 5. Check JWT secret
        if (!process.env.JWT_SECRET) {
            throw new Error("JWT secret is not configured");
        }

        // 6. Generate JWT
        const token = jwt.sign(
            {
                userId: user.userId,
                email: user.email,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "1d"
            }
        );

        return {
            success: true,
            token
        };

    } catch (error) {
        throw error;
    }
};


const gettoken = async (token) => {
    try {
        if (!token) {
            throw new Error("Token is required");
        }

        if (!process.env.JWT_SECRET) {
            throw new Error("JWT secret is not configured");
        }

        // Verify JWT signature and expiration
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ["HS256"]
            }
        );

        return {
            success: true,
            user: decoded
        };

    } catch (error) {
        if (
            error.name === "JsonWebTokenError" ||
            error.name === "TokenExpiredError" ||
            error.name === "NotBeforeError"
        ) {
            throw new Error("Invalid or expired token");
        }

        throw error;
    }
};



export {settoken,gettoken}