import express from "express";
import {
    createInventoryItem,
    getAllInventoryItems,
    addInventoryQuantity,
    deleteInventoryItem
} from "../controllers/inventory.controller.js";
import { isAuthenticated, requireRoles } from "../middleware/middleware.auth.js";

const router = express.Router();

// Fetch all inventory items
router.get("/", isAuthenticated, getAllInventoryItems);

// Create a new inventory item
router.post("/create", isAuthenticated, requireRoles("OWNER", "ADMIN"), createInventoryItem);

// Add quantity to an existing inventory item
router.post("/:id/add-quantity", isAuthenticated, requireRoles("OWNER", "ADMIN"), addInventoryQuantity);

// Delete Inventory Items
router.post("/:id/delete", isAuthenticated, requireRoles("OWNER", "ADMIN"), deleteInventoryItem);

export default router;
