import { settoken } from "../services/auth.service.js";
import bcrypt from "bcrypt";
import { db } from "../src/prisma/db.ts";

const registerUser = async (req, res) => {
    try {
        const { username, phoneNumber, email, password, role } = req.body;

        // Validate required fields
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

        // Validate role only if provided
        const allowedRoles = ["CASHIER", "ADMIN", "OWNER"];

        if (role !== undefined && !allowedRoles.includes(role)) {
            return res.status(400).json({
                success: false,
                message: "Invalid role. Allowed roles: CASHIER, ADMIN, OWNER"
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Prepare user data
        const userData = {
            username: cleanUsername,
            phoneNumber: cleanPhone,
            email: cleanEmail,
            password: hashedPassword
        };

        // Include role only if provided
        if (role !== undefined) {
            userData.role = role;
        }

        // Create user
        const user = await db.orm.public.Users.create(userData);

        return res.status(201).json({
            success: true,
            message: "User registered successfully",
            user: {
                userId: user.userId,
                username: user.username,
                phoneNumber: user.phoneNumber,
                email: user.email,
                role: user.role
            }
        });

    } catch (error) {
        console.error("Registration error:", error);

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

        // Validate required fields
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required"
            });
        }

        // Generate JWT using authentication service
        const result = await settoken(email, password);

        // Set JWT in browser cookie
        res.cookie("token", result.token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 24 * 60 * 60 * 1000
        });

        // Return token for Android/iOS clients
        return res.status(200).json({
            success: true,
            message: "Login successful",
            token: result.token
        });

    } catch (error) {
        console.error("Signin error:", error);

        if (error.message === "Email or password does not match") {
            return res.status(401).json({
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



export {registerUser,signin}