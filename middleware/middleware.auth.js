import { AuthError, gettoken } from "../services/auth.service.js";
import { db } from "../src/prisma/db.ts";

const isAuthenticated = async (req, res, next) => {
    try {
        let token;

        if (req.cookies?.token) {
            token = req.cookies.token;
        } else if (req.headers.authorization?.startsWith("Bearer ")) {
            token = req.headers.authorization.split(" ")[1];
        }

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Authentication required. Token missing."
            });
        }

        const result = await gettoken(token);
        req.user = result.user;

        next();
    } catch (error) {
        if (error instanceof AuthError && error.statusCode === 403) {
            return res.status(403).json({
                success: false,
                message: error.message
            });
        }

        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token"
        });
    }
};

const requireRoles = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user || !allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. Insufficient permissions."
            });
        }
        next();
    };
};

class TenantScopeError extends Error {
    constructor(message, statusCode = 403) {
        super(message);
        this.statusCode = statusCode;
    }
}

/**
 * Resolves the authorized outletId for the current request.
 * - ADMIN / CASHIER: locked to req.user.outletId (rejects any cross-outlet parameter).
 * - OWNER: validates requestedOutletId belongs to req.user.restaurantId, or falls back to their first active outlet.
 */
const resolveTargetOutletId = async (req, requestedOutletId, { required = true, requireActive = true } = {}) => {
    const user = req.user;

    if (user.role === "ADMIN" || user.role === "CASHIER") {
        if (requestedOutletId !== undefined && requestedOutletId !== null && requestedOutletId !== "") {
            const parsed = Number(requestedOutletId);
            if (!Number.isInteger(parsed) || parsed <= 0) {
                throw new TenantScopeError("Invalid outletId", 400);
            }
            if (parsed !== user.outletId) {
                throw new TenantScopeError("Access denied. You cannot access another outlet.", 403);
            }
        }
        return user.outletId;
    }

    if (user.role === "OWNER") {
        if (requestedOutletId !== undefined && requestedOutletId !== null && requestedOutletId !== "") {
            const parsed = Number(requestedOutletId);
            if (!Number.isInteger(parsed) || parsed <= 0) {
                throw new TenantScopeError("Invalid outletId", 400);
            }

            const outlet = await db.orm.public.Outlets
                .whereUnique({ outletId: parsed })
                .first();

            if (!outlet || outlet.restaurantId !== user.restaurantId) {
                throw new TenantScopeError("Access denied. Outlet does not belong to your restaurant.", 403);
            }

            if (requireActive && outlet.status !== "ACTIVE") {
                throw new TenantScopeError("Outlet is disabled", 403);
            }

            return outlet.outletId;
        }

        const outlets = await db.orm.public.Outlets
            .where({ restaurantId: user.restaurantId })
            .orderBy((o) => o.outletId.asc())
            .all();

        const activeOutlet = outlets.find((o) => o.status === "ACTIVE") || outlets[0];

        if (!activeOutlet) {
            if (required) {
                throw new TenantScopeError("No active outlet found for this restaurant", 404);
            }
            return null;
        }

        if (requireActive && activeOutlet.status !== "ACTIVE") {
            throw new TenantScopeError("No active outlet found for this restaurant", 403);
        }

        return activeOutlet.outletId;
    }

    throw new TenantScopeError("Unauthorized role", 403);
};

export { isAuthenticated, requireRoles, resolveTargetOutletId, TenantScopeError };
