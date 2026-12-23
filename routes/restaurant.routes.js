import express from "express";
import {
    getRestaurant,
    exportRestaurantData,
    requestRestaurantDeletion
} from "../controllers/restaurant.controller.js";
import { isAuthenticated, requireRoles } from "../middleware/middleware.auth.js";

const router = express.Router();

router.get("/", isAuthenticated, requireRoles("OWNER"), getRestaurant);
router.get("/export", isAuthenticated, requireRoles("OWNER"), exportRestaurantData);
router.post("/delete-request", isAuthenticated, requireRoles("OWNER"), requestRestaurantDeletion);

export default router;
