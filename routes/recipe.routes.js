import express from "express";
import { createRecipe, getAllRecipes } from "../controllers/recipe.controller.js";
import { isAuthenticated } from "../middleware/middleware.auth.js";

const router = express.Router();

router.get("/", getAllRecipes);
router.post("/create", createRecipe);

export default router;