import express from "express";
import { registerUser, signin } from "../controllers/auth.controller.js";
import { isAuthenticated, requireRoles } from "../middleware/middleware.auth.js";

const router = express.Router();

// Auth routes
router.post("/signup", isAuthenticated, requireRoles("OWNER", "ADMIN"), registerUser);
router.post("/signin", signin);

export default router;
