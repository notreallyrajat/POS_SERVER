import express from "express";
import { getUsers } from "../controllers/user.controller.js";
import { registerUser } from "../controllers/auth.controller.js";
import { isAuthenticated, requireRoles } from "../middleware/middleware.auth.js";

const router = express.Router();

router.get("/", isAuthenticated, requireRoles("OWNER", "ADMIN"), getUsers);
router.post("/", isAuthenticated, requireRoles("OWNER", "ADMIN"), registerUser);

export default router;
