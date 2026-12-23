import express from "express";
import {
    getDailyReport,
    getWeeklyReport,
    getMonthlyReport,
    getOwnerSummaryReport
} from "../controllers/report.controller.js";
import { isAuthenticated, requireRoles } from "../middleware/middleware.auth.js";

const router = express.Router();

router.get("/daily", isAuthenticated, requireRoles("OWNER", "ADMIN"), getDailyReport);
router.get("/weekly", isAuthenticated, requireRoles("OWNER", "ADMIN"), getWeeklyReport);
router.get("/monthly", isAuthenticated, requireRoles("OWNER", "ADMIN"), getMonthlyReport);
router.get("/owner/summary", isAuthenticated, requireRoles("OWNER"), getOwnerSummaryReport);

export default router;
