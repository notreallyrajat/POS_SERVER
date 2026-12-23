import express from "express";
import {
    getDailyReport,
    getWeeklyReport,
    getMonthlyReport
} from "../controllers/report.controller.js";

const router = express.Router();

router.get("/daily", getDailyReport);
router.get("/weekly", getWeeklyReport);
router.get("/monthly", getMonthlyReport);

export default router;
