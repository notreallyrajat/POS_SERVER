import { AuthError, settoken } from "../services/auth.service.js";
import { resolveTargetOutletId, TenantScopeError } from "../middleware/middleware.auth.js";
import bcrypt from "bcrypt";
import { db } from "../src/prisma/db.ts";

const registerUser = async (req, res) => {
    try {
        const { username, phoneNumber, email, password, role, outletId } = req.body;

        if (!username || !phoneNumber || !email || !password) {
            return res.status(400).json({
                success: false,
                message: "All fields are required"
            });
        }

        if (
            typeof username !== "string" ||
            typeof phoneNumber !== "string" ||
            typeof email !== "string" ||
            typeof password !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid input types"
            });
        }

        const cleanUsername = username.trim();
        const cleanPhone = phoneNumber.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (!cleanUsername || !cleanPhone || !cleanEmail || !password.trim()) {
            return res.status(400).json({
                success: false,
                message: "Fields cannot be empty"
            });
        }

        const targetRole = role === undefined ? "CASHIER" : role;
        const allowedRoles = ["CASHIER", "ADMIN", "OWNER"];

        if (!allowedRoles.includes(targetRole)) {
            return res.status(400).json({
                success: false,
                message: "Invalid role. Allowed roles: CASHIER, ADMIN, OWNER"
            });
        }

        // Enforce role creation rules:
        // - OWNER cannot be created via API (provisioned exclusively by Craxnet)
        // - ADMIN can only create CASHIER
        // - OWNER can create ADMIN or CASHIER
        if (targetRole === "OWNER") {
            return res.status(403).json({
                success: false,
                message: "Owner accounts can only be provisioned by Craxnet"
            });
        }

        if (req.user.role === "ADMIN" && targetRole !== "CASHIER") {
            return res.status(403).json({
                success: false,
                message: "Admins can only create CASHIER accounts"
            });
        }

        if (req.user.role === "CASHIER") {
            return res.status(403).json({
                success: false,
                message: "Cashiers cannot create user accounts"
            });
        }

        const targetOutletId = await resolveTargetOutletId(req, outletId, {
            required: true,
            requireActive: true
        });

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = await db.orm.public.Users.create({
            username: cleanUsername,
            phoneNumber: cleanPhone,
            email: cleanEmail,
            password: hashedPassword,
            role: targetRole,
            outletId: targetOutletId
        });

        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            user: {
                userId: user.userId,
                username: user.username,
                phoneNumber: user.phoneNumber,
                email: user.email,
                role: user.role,
                outletId: user.outletId
            }
        });
    } catch (error) {
        console.error("Registration error:", error);

        if (error instanceof TenantScopeError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        if (error.sqlState === "23505") {
            return res.status(409).json({
                success: false,
                message: "Email or phone number already registered"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
};

const signin = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        const result = await settoken(email, password);

        res.cookie("token", result.token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 24 * 60 * 60 * 1000
        });

        return res.status(200).json({
            success: true,
            message: "Login successful",
            token: result.token
        });
    } catch (error) {
        console.error("Signin error:", error);

        if (error instanceof AuthError) {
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

export { registerUser, signin };
