import express from "express";
import {
    getAllMenuItems,
    createMenuItem,
    deleteMenuItem
} from "../controllers/menu.controller.js";
import { isAuthenticated, requireRoles } from "../middleware/middleware.auth.js";

const router = express.Router();

router.get("/", isAuthenticated, getAllMenuItems);
router.post("/create", isAuthenticated, requireRoles("OWNER", "ADMIN"), createMenuItem);
router.delete("/:id", isAuthenticated, requireRoles("OWNER", "ADMIN"), deleteMenuItem);

export default router;
