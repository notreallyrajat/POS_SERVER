import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import app from "../index.js";
import { db } from "../src/prisma/db.ts";
import { provisionOwnerWithRestaurant } from "../scripts/provision-owner.js";

let server;
let baseUrl;

const request = async (method, path, { token, body } = {}) => {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${baseUrl}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined
    });

    const data = await res.json();
    return { status: res.status, data };
};

test.before(async () => {
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.close();
});

test("0. Legacy production data migration & backfill preserved all records", async () => {
    const restaurants = await db.orm.public.Restaurants.all();
    assert.ok(restaurants.length >= 1);
    const defaultRest = restaurants.find((r) => r.restaurantName === "Default Restaurant");
    assert.ok(defaultRest);

    const outlets = await db.orm.public.Outlets.where({ restaurantId: defaultRest.restaurantId }).all();
    assert.equal(outlets.length, 1);
    assert.equal(outlets[0].outletName, "Main Outlet");

    const legacyOwner = await db.orm.public.Users.whereUnique({ email: "legacy_owner@example.com" }).first();
    assert.equal(legacyOwner.role, "OWNER");
    assert.equal(legacyOwner.outletId, null);

    const legacyCashier = await db.orm.public.Users.whereUnique({ email: "legacy_cashier@example.com" }).first();
    assert.equal(legacyCashier.role, "CASHIER");
    assert.equal(legacyCashier.outletId, outlets[0].outletId);

    const outletStock = await db.orm.public.OutletInventory.where({ outletId: outlets[0].outletId }).all();
    assert.equal(outletStock.length, 1);
    assert.equal(Number(outletStock[0].qty), 5);

    const legacyBills = await db.orm.public.Bills.where({ outletId: outlets[0].outletId }).all();
    assert.equal(legacyBills.length, 1);
    assert.equal(Number(legacyBills[0].total_amount), 240);
});

test("1-14. Multi-tenant, multi-outlet isolation, RBAC, shared menu, outlet inventory, analytics & deletion", async () => {
    // Provision two independent restaurant brands via Craxnet utility
    const rt = await provisionOwnerWithRestaurant({
        username: "RT Owner",
        phoneNumber: "9111111101",
        email: "owner@rottentomatoes.com",
        password: "Password123!",
        restaurantName: "Rotten Tomatoes",
        initialOutletName: "Jodhpur Outlet"
    });

    const ss = await provisionOwnerWithRestaurant({
        username: "SS Owner",
        phoneNumber: "9222222201",
        email: "owner@sukhisabzi.com",
        password: "Password123!",
        restaurantName: "Sukhi Sabzi",
        initialOutletName: "Jaipur Outlet"
    });

    // Sign in both owners
    const rtSignin = await request("POST", "/api/auth/signin", {
        body: { email: "owner@rottentomatoes.com", password: "Password123!" }
    });
    assert.equal(rtSignin.status, 200);
    const rtOwnerToken = rtSignin.data.token;

    const ssSignin = await request("POST", "/api/auth/signin", {
        body: { email: "owner@sukhisabzi.com", password: "Password123!" }
    });
    assert.equal(ssSignin.status, 200);
    const ssOwnerToken = ssSignin.data.token;

    // Public owner registration must be blocked
    const unauthSignup = await request("POST", "/api/auth/signup", {
        body: {
            username: "Hacker",
            phoneNumber: "9999999999",
            email: "hacker@example.com",
            password: "Password123!",
            role: "OWNER"
        }
    });
    assert.equal(unauthSignup.status, 401);

    const ownerSignupAttempt = await request("POST", "/api/auth/signup", {
        token: rtOwnerToken,
        body: {
            username: "Rogue Owner",
            phoneNumber: "9999999998",
            email: "rogue@example.com",
            password: "Password123!",
            role: "OWNER"
        }
    });
    assert.equal(ownerSignupAttempt.status, 403);

    // Scenario 1: OWNER 1 creates Jaipur and Udaipur outlets
    const jaipurRes = await request("POST", "/api/outlets", {
        token: rtOwnerToken,
        body: { outletName: "Jaipur Outlet", address: "MI Road, Jaipur" }
    });
    assert.equal(jaipurRes.status, 201);
    const rtJaipurId = jaipurRes.data.data.outletId;

    const udaipurRes = await request("POST", "/api/outlets", {
        token: rtOwnerToken,
        body: { outletName: "Udaipur Outlet", address: "Fateh Sagar, Udaipur" }
    });
    assert.equal(udaipurRes.status, 201);
    const rtUdaipurId = udaipurRes.data.data.outletId;

    const rtOutletsRes = await request("GET", "/api/outlets", { token: rtOwnerToken });
    assert.equal(rtOutletsRes.status, 200);
    assert.equal(rtOutletsRes.data.count, 3);

    // Scenario 2: OWNER 1 cannot access Sukhi Sabzi's outlet
    const crossOutletInv = await request("GET", `/api/inventory?outletId=${ss.outlet.outletId}`, {
        token: rtOwnerToken
    });
    assert.equal(crossOutletInv.status, 403);

    const crossOutletPatch = await request("PATCH", `/api/outlets/${ss.outlet.outletId}`, {
        token: rtOwnerToken,
        body: { outletName: "Hacked" }
    });
    assert.equal(crossOutletPatch.status, 404);

    // Scenario 3 & 4: OWNER 1 creates ADMIN for Jodhpur and ADMIN for Jaipur, plus CASHIER for Udaipur
    const jodhpurAdminRes = await request("POST", "/api/auth/signup", {
        token: rtOwnerToken,
        body: {
            username: "Jodhpur Admin",
            phoneNumber: "9111111102",
            email: "admin.jodhpur@rottentomatoes.com",
            password: "Password123!",
            role: "ADMIN",
            outletId: rt.outlet.outletId
        }
    });
    assert.equal(jodhpurAdminRes.status, 201);

    const jaipurAdminRes = await request("POST", "/api/auth/signup", {
        token: rtOwnerToken,
        body: {
            username: "Jaipur Admin",
            phoneNumber: "9111111103",
            email: "admin.jaipur@rottentomatoes.com",
            password: "Password123!",
            role: "ADMIN",
            outletId: rtJaipurId
        }
    });
    assert.equal(jaipurAdminRes.status, 201);

    const udaipurCashierRes = await request("POST", "/api/auth/signup", {
        token: rtOwnerToken,
        body: {
            username: "Udaipur Cashier",
            phoneNumber: "9111111104",
            email: "cashier.udaipur@rottentomatoes.com",
            password: "Password123!",
            role: "CASHIER",
            outletId: rtUdaipurId
        }
    });
    assert.equal(udaipurCashierRes.status, 201);

    const jodhpurAdminToken = (await request("POST", "/api/auth/signin", {
        body: { email: "admin.jodhpur@rottentomatoes.com", password: "Password123!" }
    })).data.token;

    const jaipurAdminToken = (await request("POST", "/api/auth/signin", {
        body: { email: "admin.jaipur@rottentomatoes.com", password: "Password123!" }
    })).data.token;

    const udaipurCashierToken = (await request("POST", "/api/auth/signin", {
        body: { email: "cashier.udaipur@rottentomatoes.com", password: "Password123!" }
    })).data.token;

    // Scenario 5 & 6: ADMIN can create CASHIER for own outlet, cannot create ADMIN
    const jodhpurCashierRes = await request("POST", "/api/auth/signup", {
        token: jodhpurAdminToken,
        body: {
            username: "Jodhpur Cashier",
            phoneNumber: "9111111105",
            email: "cashier.jodhpur@rottentomatoes.com",
            password: "Password123!",
            role: "CASHIER"
        }
    });
    assert.equal(jodhpurCashierRes.status, 201);
    assert.equal(jodhpurCashierRes.data.user.outletId, rt.outlet.outletId);

    const adminCreateAdmin = await request("POST", "/api/auth/signup", {
        token: jodhpurAdminToken,
        body: {
            username: "Illegal Admin",
            phoneNumber: "9111111106",
            email: "illegal.admin@rottentomatoes.com",
            password: "Password123!",
            role: "ADMIN"
        }
    });
    assert.equal(adminCreateAdmin.status, 403);

    const jodhpurCashierToken = (await request("POST", "/api/auth/signin", {
        body: { email: "cashier.jodhpur@rottentomatoes.com", password: "Password123!" }
    })).data.token;

    // Scenario 7: ADMIN cannot access another outlet
    const adminCrossOutlet = await request("GET", `/api/inventory?outletId=${rtJaipurId}`, {
        token: jodhpurAdminToken
    });
    assert.equal(adminCrossOutlet.status, 403);

    // Scenario 10 & 11: Shared Menu + Independent Outlet Inventory
    // Jodhpur Admin creates Butter (5 kg)
    const butterCreate = await request("POST", "/api/inventory/create", {
        token: jodhpurAdminToken,
        body: {
            item_name: "Butter",
            qty: 5,
            cost_price: 500,
            unit: "KG",
            type: "RAW_MATERIAL"
        }
    });
    assert.equal(butterCreate.status, 201);
    const butterId = butterCreate.data.item.id;

    // Jaipur Admin adds 2 kg Butter to Jaipur Outlet
    const jaipurAddStock = await request("POST", `/api/inventory/${butterId}/add-quantity`, {
        token: jaipurAdminToken,
        body: { qty: 2, cost_price: 520 }
    });
    assert.equal(jaipurAddStock.status, 200);
    assert.equal(Number(jaipurAddStock.data.item.qty), 2);

    // Verify Udaipur has 0 Butter
    const udaipurInv = await request("GET", "/api/inventory", { token: udaipurCashierToken });
    assert.equal(udaipurInv.status, 200);
    assert.equal(Number(udaipurInv.data.items[0].qty), 0);

    // Jodhpur Admin creates shared menu item + recipe
    const menuRes = await request("POST", "/api/menu/create", {
        token: jodhpurAdminToken,
        body: { name: "Butter Paneer", selling_price: 250 }
    });
    assert.equal(menuRes.status, 201);
    const menuItemId = menuRes.data.data.id;

    const recipeRes = await request("POST", "/api/recipe/create", {
        token: jodhpurAdminToken,
        body: {
            menu_item_id: menuItemId,
            ingredients: [{ inventory_id: butterId, qty_required: 1 }]
        }
    });
    assert.equal(recipeRes.status, 201);

    // Jaipur & Udaipur see the same shared menu item
    const jaipurMenu = await request("GET", "/api/menu", { token: jaipurAdminToken });
    assert.equal(jaipurMenu.status, 200);
    assert.equal(jaipurMenu.data.count, 1);
    assert.equal(jaipurMenu.data.data[0].name, "Butter Paneer");

    // Sukhi Sabzi does NOT see Rotten Tomatoes' menu
    const ssMenu = await request("GET", "/api/menu", { token: ssOwnerToken });
    assert.equal(ssMenu.status, 200);
    assert.equal(ssMenu.data.count, 0);

    // Scenario 8 & 9: CASHIER creates bill in Jodhpur (uses 1 kg Butter -> 4 kg left)
    const jodhpurBill = await request("POST", "/api/bills/create", {
        token: jodhpurCashierToken,
        body: {
            items: [{ menu_item_id: menuItemId, quantity: 1 }],
            payment_method: "UPI"
        }
    });
    assert.equal(jodhpurBill.status, 201);
    assert.equal(Number(jodhpurBill.data.data.total_amount), 250);

    // Cashier cannot create bill for another outlet
    const cashierCrossBill = await request("POST", "/api/bills/create", {
        token: jodhpurCashierToken,
        body: {
            outletId: rtJaipurId,
            items: [{ menu_item_id: menuItemId, quantity: 1 }],
            payment_method: "CASH"
        }
    });
    assert.equal(cashierCrossBill.status, 403);

    // Udaipur Cashier tries to bill Butter Paneer -> 409 Insufficient stock (Udaipur has 0 Butter)
    const udaipurBillFail = await request("POST", "/api/bills/create", {
        token: udaipurCashierToken,
        body: {
            items: [{ menu_item_id: menuItemId, quantity: 1 }],
            payment_method: "CASH"
        }
    });
    assert.equal(udaipurBillFail.status, 409);

    // Jaipur stock is still 2.000
    const jaipurInvAfter = await request("GET", "/api/inventory", { token: jaipurAdminToken });
    assert.equal(Number(jaipurInvAfter.data.items[0].qty), 2);

    // Create a bill in Jaipur too (2 items = 500.00)
    const jaipurBill = await request("POST", "/api/bills/create", {
        token: jaipurAdminToken,
        body: {
            items: [{ menu_item_id: menuItemId, quantity: 2 }],
            payment_method: "CARD"
        }
    });
    assert.equal(jaipurBill.status, 201);

    // Scenario 9: Cashier cannot access another outlet's bills or create users
    const cashierCrossBills = await request("GET", `/api/bills?outletId=${rtJaipurId}`, {
        token: jodhpurCashierToken
    });
    assert.equal(cashierCrossBills.status, 403);

    const cashierCreateUser = await request("POST", "/api/auth/signup", {
        token: jodhpurCashierToken,
        body: {
            username: "X",
            phoneNumber: "9111111199",
            email: "x@rottentomatoes.com",
            password: "Password123!"
        }
    });
    assert.equal(cashierCreateUser.status, 403);

    // Scenario 12: Owner-level analytics aggregate all outlets (250 + 500 = 750)
    const ownerSummary = await request("GET", "/api/reports/owner/summary", { token: rtOwnerToken });
    assert.equal(ownerSummary.status, 200);
    assert.equal(ownerSummary.data.data.overall.bill_count, 2);
    assert.equal(ownerSummary.data.data.overall.total_sales, "750.00");
    assert.equal(ownerSummary.data.data.outlets.length, 3);

    const jodhpurDaily = await request("GET", "/api/reports/daily", { token: jodhpurAdminToken });
    assert.equal(jodhpurDaily.status, 200);
    assert.equal(jodhpurDaily.data.data.total_sales, "250.00");

    // Scenario 13: Export & Restaurant Deletion does not affect Sukhi Sabzi
    const exportRes = await request("GET", "/api/restaurant/export", { token: rtOwnerToken });
    assert.equal(exportRes.status, 200);
    assert.equal(exportRes.data.data.outlets.length, 3);
    assert.equal(exportRes.data.data.bills.length, 2);

    const delReq = await request("POST", "/api/restaurant/delete-request", { token: rtOwnerToken });
    assert.equal(delReq.status, 200);
    assert.equal(delReq.data.data.status, "PENDING_DELETION");

    // Rotten Tomatoes owner & staff are now blocked
    const rtAfterDel = await request("GET", "/api/menu", { token: rtOwnerToken });
    assert.equal(rtAfterDel.status, 403);

    // Sukhi Sabzi is completely unaffected
    const ssAfterDel = await request("GET", "/api/outlets", { token: ssOwnerToken });
    assert.equal(ssAfterDel.status, 200);
    assert.equal(ssAfterDel.data.count, 1);

    // Scenario 14: /test healthcheck
    const health = await request("GET", "/test");
    assert.equal(health.status, 200);
    assert.equal(health.data.message, "The server is running fine");
});

test("15. All API endpoints enforce authentication, RBAC, IDOR protection, and respond cleanly", async () => {
    // 1. Unauthenticated requests must return 401 on every protected endpoint
    const protectedEndpoints = [
        ["POST", "/api/auth/signup"],
        ["GET", "/api/menu"],
        ["POST", "/api/menu/create"],
        ["DELETE", "/api/menu/1"],
        ["GET", "/api/recipe"],
        ["POST", "/api/recipe/create"],
        ["GET", "/api/inventory"],
        ["POST", "/api/inventory/create"],
        ["POST", "/api/inventory/1/add-quantity"],
        ["POST", "/api/inventory/1/delete"],
        ["GET", "/api/bills"],
        ["POST", "/api/bills/create"],
        ["GET", "/api/reports/daily"],
        ["GET", "/api/reports/weekly"],
        ["GET", "/api/reports/monthly"],
        ["GET", "/api/reports/owner/summary"],
        ["GET", "/api/outlets"],
        ["POST", "/api/outlets"],
        ["PATCH", "/api/outlets/1"],
        ["GET", "/api/users"],
        ["POST", "/api/users"],
        ["GET", "/api/restaurant"],
        ["GET", "/api/restaurant/export"],
        ["POST", "/api/restaurant/delete-request"]
    ];

    for (const [method, path] of protectedEndpoints) {
        const body = method === "GET" || method === "HEAD" ? undefined : {};
        const res = await request(method, path, { body });
        assert.equal(res.status, 401, `Expected 401 without token on ${method} ${path}, got ${res.status}`);

        const badTokenRes = await request(method, path, { token: "invalid.jwt.token", body });
        assert.equal(badTokenRes.status, 401, `Expected 401 with invalid token on ${method} ${path}, got ${badTokenRes.status}`);
    }

    // 2. Provision a fresh active restaurant for full endpoint responsiveness + RBAC checks
    const brand = await provisionOwnerWithRestaurant({
        username: "Sec Owner",
        phoneNumber: "9333333301",
        email: "owner@secbrand.com",
        password: "Password123!",
        restaurantName: "Sec Brand",
        initialOutletName: "Branch 1"
    });

    const ownerToken = (await request("POST", "/api/auth/signin", {
        body: { email: "owner@secbrand.com", password: "Password123!" }
    })).data.token;

    // Owner creates Admin and Cashier via /api/users
    const adminRes = await request("POST", "/api/users", {
        token: ownerToken,
        body: {
            username: "Sec Admin",
            phoneNumber: "9333333302",
            email: "admin@secbrand.com",
            password: "Password123!",
            role: "ADMIN",
            outletId: brand.outlet.outletId
        }
    });
    assert.equal(adminRes.status, 201);

    const cashierRes = await request("POST", "/api/users", {
        token: ownerToken,
        body: {
            username: "Sec Cashier",
            phoneNumber: "9333333303",
            email: "cashier@secbrand.com",
            password: "Password123!",
            role: "CASHIER",
            outletId: brand.outlet.outletId
        }
    });
    assert.equal(cashierRes.status, 201);

    const adminToken = (await request("POST", "/api/auth/signin", {
        body: { email: "admin@secbrand.com", password: "Password123!" }
    })).data.token;

    const cashierToken = (await request("POST", "/api/auth/signin", {
        body: { email: "cashier@secbrand.com", password: "Password123!" }
    })).data.token;

    // 3. Cashier must get 403 on all admin/owner-only endpoints
    const cashierForbidden = [
        ["POST", "/api/menu/create", { name: "X", selling_price: 10 }],
        ["DELETE", "/api/menu/1"],
        ["POST", "/api/recipe/create", { menu_item_id: 1, ingredients: [] }],
        ["POST", "/api/inventory/create", { item_name: "X", qty: 1, cost_price: 1, unit: "KG", type: "RAW_MATERIAL" }],
        ["POST", "/api/inventory/1/add-quantity", { qty: 1 }],
        ["POST", "/api/inventory/1/delete"],
        ["GET", "/api/reports/daily"],
        ["GET", "/api/reports/weekly"],
        ["GET", "/api/reports/monthly"],
        ["GET", "/api/reports/owner/summary"],
        ["POST", "/api/outlets", { outletName: "X" }],
        ["PATCH", `/api/outlets/${brand.outlet.outletId}`, { outletName: "X" }],
        ["GET", "/api/users"],
        ["POST", "/api/users", { username: "X", phoneNumber: "1", email: "x@x.com", password: "123" }],
        ["GET", "/api/restaurant"],
        ["GET", "/api/restaurant/export"],
        ["POST", "/api/restaurant/delete-request"]
    ];
    for (const [method, path, body] of cashierForbidden) {
        const res = await request(method, path, { token: cashierToken, body });
        assert.equal(res.status, 403, `Expected 403 for CASHIER on ${method} ${path}, got ${res.status}`);
    }

    // 4. Admin must get 403 on all owner-only endpoints
    const adminForbidden = [
        ["GET", "/api/reports/owner/summary"],
        ["POST", "/api/outlets", { outletName: "X" }],
        ["PATCH", `/api/outlets/${brand.outlet.outletId}`, { outletName: "X" }],
        ["GET", "/api/restaurant"],
        ["GET", "/api/restaurant/export"],
        ["POST", "/api/restaurant/delete-request"]
    ];
    for (const [method, path, body] of adminForbidden) {
        const res = await request(method, path, { token: adminToken, body });
        assert.equal(res.status, 403, `Expected 403 for ADMIN on ${method} ${path}, got ${res.status}`);
    }

    // 5. Verify all remaining endpoints respond cleanly with 200/201
    assert.equal((await request("GET", "/api/restaurant", { token: ownerToken })).status, 200);
    assert.equal((await request("GET", "/api/users", { token: ownerToken })).status, 200);
    assert.equal((await request("GET", "/api/users", { token: adminToken })).status, 200);
    assert.equal((await request("GET", "/api/recipe", { token: cashierToken })).status, 200);
    assert.equal((await request("GET", "/api/bills", { token: cashierToken })).status, 200);
    assert.equal((await request("GET", "/api/reports/weekly", { token: adminToken })).status, 200);
    assert.equal((await request("GET", "/api/reports/monthly", { token: ownerToken })).status, 200);

    // Create & delete menu item + inventory item cleanly (and verify cross-tenant 404 IDOR protection)
    const invCreate = await request("POST", "/api/inventory/create", {
        token: ownerToken,
        body: { item_name: "Temp Sugar", qty: 5, cost_price: 40, unit: "KG", type: "RAW_MATERIAL" }
    });
    assert.equal(invCreate.status, 201);
    const invId = invCreate.data.item.id;

    const menuCreate = await request("POST", "/api/menu/create", {
        token: ownerToken,
        body: { name: "Temp Tea", selling_price: 20 }
    });
    assert.equal(menuCreate.status, 201);
    const menuId = menuCreate.data.data.id;

    // Cross-tenant delete by Sukhi Sabzi owner (from test 1-14) must return 404 (not found in their tenant)
    const ssOwnerToken = (await request("POST", "/api/auth/signin", {
        body: { email: "owner@sukhisabzi.com", password: "Password123!" }
    })).data.token;
    assert.equal((await request("DELETE", `/api/menu/${menuId}`, { token: ssOwnerToken })).status, 404);
    assert.equal((await request("POST", `/api/inventory/${invId}/delete`, { token: ssOwnerToken })).status, 404);

    // Own owner deletes cleanly
    assert.equal((await request("DELETE", `/api/menu/${menuId}`, { token: ownerToken })).status, 200);
    assert.equal((await request("POST", `/api/inventory/${invId}/delete`, { token: ownerToken })).status, 200);
});
