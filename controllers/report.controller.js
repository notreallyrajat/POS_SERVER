import { db } from "../src/prisma/db.ts";
import { BigNumber } from "@prisma/orm-postgres/runtime";
import { resolveTargetOutletId, TenantScopeError } from "../middleware/middleware.auth.js";

class ReportError extends Error {
    constructor(message, statusCode = 400) {
        super(message);
        this.statusCode = statusCode;
    }
}

const formatDateOnly = (date) => {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    const day = String(date.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
};

const parseDateParam = (dateStr) => {
    if (dateStr === undefined) {
        const now = new Date();
        return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    }

    if (typeof dateStr !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
        throw new ReportError("Invalid date format. Expected YYYY-MM-DD");
    }

    const parsed = new Date(`${dateStr.trim()}T00:00:00.000Z`);

    if (Number.isNaN(parsed.getTime()) || formatDateOnly(parsed) !== dateStr.trim()) {
        throw new ReportError("Invalid calendar date");
    }

    return parsed;
};

const summarizeBills = (bills) => {
    let totalSales = new BigNumber("0");
    let totalCost = new BigNumber("0");

    for (const bill of bills) {
        totalSales = totalSales.plus(new BigNumber(String(bill.total_amount)));
        totalCost = totalCost.plus(new BigNumber(String(bill.total_cost)));
    }

    const profitOrLoss = totalSales.minus(totalCost);
    const status = profitOrLoss.isNegative() ? "LOSS" : "PROFIT";
    const profitMarginPct = totalSales.isZero()
        ? "0.00"
        : profitOrLoss.dividedBy(totalSales).times(100).toFixed(2);

    return {
        bill_count: bills.length,
        total_sales: totalSales.toFixed(2),
        total_cost: totalCost.toFixed(2),
        profit_or_loss: profitOrLoss.toFixed(2),
        status,
        profit_margin_pct: profitMarginPct
    };
};

const resolveAuthorizedReportOutletIds = async (req) => {
    if (req.user.role === "ADMIN") {
        const targetOutletId = await resolveTargetOutletId(req, req.query?.outletId, {
            required: true,
            requireActive: false
        });
        return [targetOutletId];
    }

    if (req.user.role === "OWNER") {
        if (req.query?.outletId !== undefined && req.query.outletId !== "") {
            const targetOutletId = await resolveTargetOutletId(req, req.query.outletId, {
                required: true,
                requireActive: false
            });
            return [targetOutletId];
        }

        const outlets = await db.orm.public.Outlets
            .where({ restaurantId: req.user.restaurantId })
            .all();
        return outlets.map((o) => o.outletId);
    }

    throw new TenantScopeError("Access denied", 403);
};

const generateReportData = async (outletIds, startDate, endDate, includeDailyBreakdown = false) => {
    const bills = outletIds.length === 0
        ? []
        : await db.orm.public.Bills
            .where((b) => b.outletId.in(outletIds))
            .where({ payment_status: "PAID" })
            .where((b) => b.created_at.gte(startDate))
            .where((b) => b.created_at.lt(endDate))
            .orderBy((b) => b.created_at.asc())
            .all();

    const summary = summarizeBills(bills);

    if (!includeDailyBreakdown) {
        return summary;
    }

    const byDay = new Map();

    for (const bill of bills) {
        const dayKey = formatDateOnly(new Date(bill.created_at));
        if (!byDay.has(dayKey)) {
            byDay.set(dayKey, []);
        }
        byDay.get(dayKey).push(bill);
    }

    const dailyBreakdown = Array.from(byDay, ([date, dayBills]) => ({
        date,
        ...summarizeBills(dayBills)
    }));

    return {
        ...summary,
        daily_breakdown: dailyBreakdown
    };
};

const getDailyReport = async (req, res) => {
    try {
        const outletIds = await resolveAuthorizedReportOutletIds(req);
        const startDate = parseDateParam(req.query?.date);
        const endDate = new Date(startDate.getTime() + 24 * 60 * 60 * 1000);

        const report = await generateReportData(outletIds, startDate, endDate, false);

        return res.status(200).json({
            success: true,
            message: "Daily report fetched successfully",
            period: "daily",
            date: formatDateOnly(startDate),
            data: report
        });
    } catch (error) {
        console.error("Daily Report Error:", error);

        if (error instanceof ReportError || error instanceof TenantScopeError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while generating daily report"
        });
    }
};

const getWeeklyReport = async (req, res) => {
    try {
        const outletIds = await resolveAuthorizedReportOutletIds(req);
        const targetDate = parseDateParam(req.query?.date);

        const dayOfWeek = targetDate.getUTCDay() || 7;
        const startDate = new Date(targetDate.getTime() - (dayOfWeek - 1) * 24 * 60 * 60 * 1000);
        const endDate = new Date(startDate.getTime() + 7 * 24 * 60 * 60 * 1000);
        const inclusiveEndDate = new Date(endDate.getTime() - 24 * 60 * 60 * 1000);

        const report = await generateReportData(outletIds, startDate, endDate, true);

        return res.status(200).json({
            success: true,
            message: "Weekly report fetched successfully",
            period: "weekly",
            start_date: formatDateOnly(startDate),
            end_date: formatDateOnly(inclusiveEndDate),
            data: report
        });
    } catch (error) {
        console.error("Weekly Report Error:", error);

        if (error instanceof ReportError || error instanceof TenantScopeError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while generating weekly report"
        });
    }
};

const getMonthlyReport = async (req, res) => {
    try {
        const outletIds = await resolveAuthorizedReportOutletIds(req);
        const now = new Date();
        const year = req.query?.year !== undefined ? Number(req.query.year) : now.getUTCFullYear();
        const month = req.query?.month !== undefined ? Number(req.query.month) : now.getUTCMonth() + 1;

        if (!Number.isInteger(year) || year < 2000 || year > 2100) {
            throw new ReportError("Invalid year. Expected an integer between 2000 and 2100");
        }

        if (!Number.isInteger(month) || month < 1 || month > 12) {
            throw new ReportError("Invalid month. Expected an integer between 1 and 12");
        }

        const startDate = new Date(Date.UTC(year, month - 1, 1));
        const endDate = new Date(Date.UTC(year, month, 1));

        const report = await generateReportData(outletIds, startDate, endDate, true);

        return res.status(200).json({
            success: true,
            message: "Monthly report fetched successfully",
            period: "monthly",
            year,
            month,
            data: report
        });
    } catch (error) {
        console.error("Monthly Report Error:", error);

        if (error instanceof ReportError || error instanceof TenantScopeError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while generating monthly report"
        });
    }
};

const getOwnerSummaryReport = async (req, res) => {
    try {
        const outlets = await db.orm.public.Outlets
            .where({ restaurantId: req.user.restaurantId })
            .orderBy((o) => o.outletId.asc())
            .all();

        const outletIds = outlets.map((o) => o.outletId);

        let billsQuery = outletIds.length === 0
            ? []
            : await db.orm.public.Bills
                .where((b) => b.outletId.in(outletIds))
                .where({ payment_status: "PAID" })
                .all();

        if (req.query?.startDate) {
            const start = parseDateParam(req.query.startDate);
            billsQuery = billsQuery.filter((b) => new Date(b.created_at) >= start);
        }

        if (req.query?.endDate) {
            const end = new Date(parseDateParam(req.query.endDate).getTime() + 24 * 60 * 60 * 1000);
            billsQuery = billsQuery.filter((b) => new Date(b.created_at) < end);
        }

        const billsByOutlet = new Map();
        for (const outlet of outlets) {
            billsByOutlet.set(outlet.outletId, []);
        }
        for (const bill of billsQuery) {
            if (billsByOutlet.has(bill.outletId)) {
                billsByOutlet.get(bill.outletId).push(bill);
            }
        }

        const overall = summarizeBills(billsQuery);
        const outletBreakdown = outlets.map((outlet) => ({
            outletId: outlet.outletId,
            outletName: outlet.outletName,
            status: outlet.status,
            ...summarizeBills(billsByOutlet.get(outlet.outletId) || [])
        }));

        return res.status(200).json({
            success: true,
            message: "Owner analytics summary fetched successfully",
            data: {
                restaurantId: req.user.restaurantId,
                overall,
                outlets: outletBreakdown
            }
        });
    } catch (error) {
        console.error("Owner Summary Error:", error);

        if (error instanceof ReportError) {
            return res.status(error.statusCode).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error while generating owner summary"
        });
    }
};

export { getDailyReport, getWeeklyReport, getMonthlyReport, getOwnerSummaryReport };
