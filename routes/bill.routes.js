import express from "express";
import { createBill, getAllBills } from "../controllers/bill.controller.js";

const router = express.Router();

router.get("/", getAllBills);
router.post("/create", createBill);

export default router;
