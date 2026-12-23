import express from "express";
import { getOutlets, createOutlet, updateOutlet } from "../controllers/outlet.controller.js";
import { isAuthenticated, requireRoles } from "../middleware/middleware.auth.js";

const router = express.Router();

router.get("/", isAuthenticated, getOutlets);
router.post("/", isAuthenticated, requireRoles("OWNER"), createOutlet);
router.patch("/:id", isAuthenticated, requireRoles("OWNER"), updateOutlet);

export default router;
