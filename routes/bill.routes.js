import express from "express";
import { createBill, getAllBills } from "../controllers/bill.controller.js";
import { isAuthenticated, requireRoles } from "../middleware/middleware.auth.js";

const router = express.Router();

router.get("/", isAuthenticated, requireRoles("CASHIER", "ADMIN", "OWNER"), getAllBills);
router.post("/create", isAuthenticated, requireRoles("CASHIER", "ADMIN", "OWNER"), createBill);

export default router;
