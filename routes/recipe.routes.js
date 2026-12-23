import express from "express";
import { createRecipe, getAllRecipes } from "../controllers/recipe.controller.js";
import { isAuthenticated, requireRoles } from "../middleware/middleware.auth.js";

const router = express.Router();

router.get("/", isAuthenticated, getAllRecipes);
router.post("/create", isAuthenticated, requireRoles("OWNER", "ADMIN"), createRecipe);

export default router;
