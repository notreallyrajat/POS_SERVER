import express from "express";
import {
    createInventoryItem,
    getAllInventoryItems,
    addInventoryQuantity,
    deleteInventoryItem
} from "../controllers/inventory.controller.js";

import { isAuthenticated } from "../middleware/middleware.auth.js";

const router = express.Router();

// Fetch all inventory items
router.get("/", getAllInventoryItems);

// Create a new inventory item
router.post("/create",createInventoryItem);

// Add quantity to an existing inventory item
router.post("/:id/add-quantity",addInventoryQuantity);

// Delete Inventory Items
router.post("/:id/delete", isAuthenticated, deleteInventoryItem);

export default router;
