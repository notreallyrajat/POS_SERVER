import express from "express";
import authRoutes from "./routes/auth.routes.js";
import cookieParser from "cookie-parser";
import inventoryRoutes from "./routes/inventory.routes.js";
import recipieRoutes from "./routes/recipe.routes.js";
import menuRoutes from "./routes/menu.routes.js";
import billRoutes from "./routes/bill.routes.js";
import reportRoutes from "./routes/report.routes.js";
import outletRoutes from "./routes/outlet.routes.js";
import userRoutes from "./routes/user.routes.js";
import restaurantRoutes from "./routes/restaurant.routes.js";

const app = express();

// Middleware
app.use(express.json());
app.use(cookieParser());

// Mount existing routes (contracts preserved)
app.use("/api/auth", authRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/recipe", recipieRoutes);
app.use("/api/menu", menuRoutes);
app.use("/api/bills", billRoutes);
app.use("/api/reports", reportRoutes);

// Mount multi-tenant / multi-outlet management routes
app.use("/api/outlets", outletRoutes);
app.use("/api/users", userRoutes);
app.use("/api/restaurant", restaurantRoutes);

app.get("/test", (req, res) => {
    res.json({
        message: "The server is running fine"
    });
});

const PORT = process.env.PORT || 8000;

if (import.meta.url === `file://${process.argv[1]}`) {
    app.listen(PORT, "0.0.0.0", () => {
        console.log(`Server running on port ${PORT}`);
    });
}

export default app;
