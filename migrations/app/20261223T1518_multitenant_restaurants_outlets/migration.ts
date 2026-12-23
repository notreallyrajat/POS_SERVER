#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/0b4c616f58bd0eed0d767d1951260fb5c274efd954093dac204554e132aab12a/contract';
import endContract from '../../snapshots/0b4c616f58bd0eed0d767d1951260fb5c274efd954093dac204554e132aab12a/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/15381341d29d32f17086f82030d376d08c70b71f11158b59c1f9b01e97e39791/contract';
import startContract from '../../snapshots/15381341d29d32f17086f82030d376d08c70b71f11158b59c1f9b01e97e39791/contract.json' with { type: 'json' };
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

const raw = postgres({ contract: contractFromJson<End>(endContract) }).raw;

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      // 1. Create new multi-tenant tables
      this.createTable({
        schema: 'public',
        table: 'restaurants',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deletion_requested_at', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('deletion_scheduled_for', 'timestamptz(3)', {
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('owner_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('restaurant_id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('restaurant_name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('ACTIVE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['restaurant_id']),
          checkExpression(
            'restaurants_status_check_dad69775',
            sql`"status" IN ('ACTIVE', 'DISABLED', 'PENDING_DELETION')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'outlets',
        columns: [
          col('address', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('outlet_id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('outlet_name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('phone_number', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('restaurant_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('ACTIVE'),
            codecRef: { codecId: 'pg/text@1' },
          }),
        ],
        constraints: [
          primaryKey(['outlet_id']),
          checkExpression('outlets_status_check_56c81764', sql`"status" IN ('ACTIVE', 'DISABLED')`),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'categories',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('restaurant_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'outlet_inventory',
        columns: [
          col('cost_price', 'numeric(10,2)', {
            notNull: true,
            default: lit('0.00'),
            codecRef: {
              codecId: 'pg/numeric-bignumber@1',
              typeParams: { precision: 10, scale: 2 },
            },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('inventory_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('outlet_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('qty', 'numeric(10,3)', {
            notNull: true,
            default: lit('0.000'),
            codecRef: {
              codecId: 'pg/numeric-bignumber@1',
              typeParams: { precision: 10, scale: 3 },
            },
          }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),

      // 2. Add nullable relationship columns to existing tables
      this.addColumn({
        schema: 'public',
        table: 'Users',
        column: col('outlet_id', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'menu_items',
        column: col('category_id', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'menu_items',
        column: col('restaurant_id', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'inventory',
        column: col('restaurant_id', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'bills',
        column: col('outlet_id', 'int4', { codecRef: { codecId: 'pg/int4@1' } }),
      }),

      // 3. Backfill initial restaurant, initial outlet, users, inventory, outlet_inventory, menu_items, and bills
      this.dataTransform(endContract, 'backfill-initial-restaurant-and-outlet', {
        run: () => raw.sql`
          DO $$
          DECLARE
            v_owner_id int4;
            v_restaurant_id int4;
            v_outlet_id int4;
          BEGIN
            IF EXISTS (SELECT 1 FROM "Users")
               OR EXISTS (SELECT 1 FROM "inventory")
               OR EXISTS (SELECT 1 FROM "menu_items")
               OR EXISTS (SELECT 1 FROM "bills") THEN

              SELECT "userid" INTO v_owner_id
              FROM "Users"
              WHERE "role" = 'OWNER'
              ORDER BY "userid" ASC
              LIMIT 1;

              IF v_owner_id IS NULL THEN
                SELECT "userid" INTO v_owner_id
                FROM "Users"
                ORDER BY "userid" ASC
                LIMIT 1;

                IF v_owner_id IS NOT NULL THEN
                  UPDATE "Users" SET "role" = 'OWNER' WHERE "userid" = v_owner_id;
                END IF;
              END IF;

              IF v_owner_id IS NOT NULL THEN
                SELECT "restaurant_id" INTO v_restaurant_id
                FROM "restaurants"
                WHERE "owner_id" = v_owner_id
                LIMIT 1;

                IF v_restaurant_id IS NULL THEN
                  INSERT INTO "restaurants" ("restaurant_name", "owner_id", "status", "created_at")
                  VALUES ('Default Restaurant', v_owner_id, 'ACTIVE', CURRENT_TIMESTAMP)
                  RETURNING "restaurant_id" INTO v_restaurant_id;
                END IF;

                SELECT "outlet_id" INTO v_outlet_id
                FROM "outlets"
                WHERE "restaurant_id" = v_restaurant_id
                ORDER BY "outlet_id" ASC
                LIMIT 1;

                IF v_outlet_id IS NULL THEN
                  INSERT INTO "outlets" ("restaurant_id", "outlet_name", "status", "created_at")
                  VALUES (v_restaurant_id, 'Main Outlet', 'ACTIVE', CURRENT_TIMESTAMP)
                  RETURNING "outlet_id" INTO v_outlet_id;
                END IF;

                UPDATE "Users"
                SET "outlet_id" = NULL
                WHERE "role" = 'OWNER';

                UPDATE "Users"
                SET "outlet_id" = v_outlet_id
                WHERE "role" IN ('ADMIN', 'CASHIER') AND "outlet_id" IS NULL;

                INSERT INTO "outlet_inventory" ("outlet_id", "inventory_id", "qty", "cost_price", "updated_at")
                SELECT v_outlet_id, i."id", i."qty", i."cost_price", i."updated_at"
                FROM "inventory" i
                ON CONFLICT DO NOTHING;
              END IF;
            END IF;
          END $$;
        `.affectedCount().build(),
      }),
      this.dataTransform(endContract, 'backfill-inventory-restaurant_id', {
        backfillsColumn: { schema: 'public', table: 'inventory', column: 'restaurant_id' },
        run: () => raw.sql`
          UPDATE "inventory"
          SET "restaurant_id" = (SELECT "restaurant_id" FROM "restaurants" ORDER BY "restaurant_id" ASC LIMIT 1)
          WHERE "restaurant_id" IS NULL
        `.affectedCount().build(),
        check: () => raw.sql`SELECT 1 FROM "inventory" WHERE "restaurant_id" IS NULL`.affectedCount().build(),
      }),
      this.dataTransform(endContract, 'backfill-menu_items-restaurant_id', {
        backfillsColumn: { schema: 'public', table: 'menu_items', column: 'restaurant_id' },
        run: () => raw.sql`
          UPDATE "menu_items"
          SET "restaurant_id" = (SELECT "restaurant_id" FROM "restaurants" ORDER BY "restaurant_id" ASC LIMIT 1)
          WHERE "restaurant_id" IS NULL
        `.affectedCount().build(),
        check: () => raw.sql`SELECT 1 FROM "menu_items" WHERE "restaurant_id" IS NULL`.affectedCount().build(),
      }),
      this.dataTransform(endContract, 'backfill-bills-outlet_id', {
        backfillsColumn: { schema: 'public', table: 'bills', column: 'outlet_id' },
        run: () => raw.sql`
          UPDATE "bills"
          SET "outlet_id" = (SELECT "outlet_id" FROM "outlets" ORDER BY "outlet_id" ASC LIMIT 1)
          WHERE "outlet_id" IS NULL
        `.affectedCount().build(),
        check: () => raw.sql`SELECT 1 FROM "bills" WHERE "outlet_id" IS NULL`.affectedCount().build(),
      }),

      // 4. Enforce NOT NULL after backfill
      this.setNotNull({ schema: 'public', table: 'bills', column: 'outlet_id' }),
      this.setNotNull({ schema: 'public', table: 'inventory', column: 'restaurant_id' }),
      this.setNotNull({ schema: 'public', table: 'menu_items', column: 'restaurant_id' }),

      // 5. Drop old global unique constraint on inventory.item_name and legacy inventory.qty column
      //    (only AFTER outlet_inventory has been populated!)
      this.dropConstraint({
        schema: 'public',
        table: 'inventory',
        constraint: 'inventory_item_name_key',
      }),
      this.dropColumn({ schema: 'public', table: 'inventory', column: 'qty' }),

      // 6. Add unique constraints, indexes, and foreign keys
      this.addUnique({
        schema: 'public',
        table: 'categories',
        constraint: 'categories_restaurant_id_name_key',
        columns: ['restaurant_id', 'name'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'inventory',
        constraint: 'inventory_restaurant_id_item_name_key',
        columns: ['restaurant_id', 'item_name'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'menu_items',
        constraint: 'menu_items_restaurant_id_name_key',
        columns: ['restaurant_id', 'name'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'outlet_inventory',
        constraint: 'outlet_inventory_outlet_id_inventory_id_key',
        columns: ['outlet_id', 'inventory_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'restaurants',
        constraint: 'restaurants_owner_id_key',
        columns: ['owner_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'Users',
        index: 'Users_outlet_id_idx_a8504d25',
        columns: ['outlet_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'bills',
        index: 'bills_outlet_id_created_at_idx_b6910c12',
        columns: ['outlet_id', 'created_at'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'bills',
        index: 'bills_outlet_id_idx_a8504d25',
        columns: ['outlet_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'categories',
        index: 'categories_restaurant_id_idx_5fa03bd5',
        columns: ['restaurant_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'inventory',
        index: 'inventory_restaurant_id_idx_5fa03bd5',
        columns: ['restaurant_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'menu_items',
        index: 'menu_items_category_id_idx_da7213d4',
        columns: ['category_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'menu_items',
        index: 'menu_items_restaurant_id_idx_5fa03bd5',
        columns: ['restaurant_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'outlet_inventory',
        index: 'outlet_inventory_inventory_id_idx_d5937af2',
        columns: ['inventory_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'outlet_inventory',
        index: 'outlet_inventory_outlet_id_idx_a8504d25',
        columns: ['outlet_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'outlets',
        index: 'outlets_restaurant_id_idx_5fa03bd5',
        columns: ['restaurant_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'categories',
        foreignKey: {
          name: 'categories_restaurant_id_fkey',
          columns: ['restaurant_id'],
          references: { schema: 'public', table: 'restaurants', columns: ['restaurant_id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'menu_items',
        foreignKey: {
          name: 'menu_items_category_id_fkey',
          columns: ['category_id'],
          references: { schema: 'public', table: 'categories', columns: ['id'] },
          onDelete: 'setNull',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'outlet_inventory',
        foreignKey: {
          name: 'outlet_inventory_inventory_id_fkey',
          columns: ['inventory_id'],
          references: { schema: 'public', table: 'inventory', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'outlet_inventory',
        foreignKey: {
          name: 'outlet_inventory_outlet_id_fkey',
          columns: ['outlet_id'],
          references: { schema: 'public', table: 'outlets', columns: ['outlet_id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'outlets',
        foreignKey: {
          name: 'outlets_restaurant_id_fkey',
          columns: ['restaurant_id'],
          references: { schema: 'public', table: 'restaurants', columns: ['restaurant_id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'Users',
        foreignKey: {
          name: 'Users_outlet_id_fkey',
          columns: ['outlet_id'],
          references: { schema: 'public', table: 'outlets', columns: ['outlet_id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'bills',
        foreignKey: {
          name: 'bills_outlet_id_fkey',
          columns: ['outlet_id'],
          references: { schema: 'public', table: 'outlets', columns: ['outlet_id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'restaurants',
        foreignKey: {
          name: 'restaurants_owner_id_fkey',
          columns: ['owner_id'],
          references: { schema: 'public', table: 'Users', columns: ['userid'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'inventory',
        foreignKey: {
          name: 'inventory_restaurant_id_fkey',
          columns: ['restaurant_id'],
          references: { schema: 'public', table: 'restaurants', columns: ['restaurant_id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'menu_items',
        foreignKey: {
          name: 'menu_items_restaurant_id_fkey',
          columns: ['restaurant_id'],
          references: { schema: 'public', table: 'restaurants', columns: ['restaurant_id'] },
          onDelete: 'cascade',
        },
      }),

      // 7. Enforce role and outlet_id consistency at the database level
      this.dataTransform(endContract, 'add-users-role-outlet-check', {
        run: () => raw.sql`
          ALTER TABLE "Users"
          DROP CONSTRAINT IF EXISTS "Users_role_outlet_check",
          ADD CONSTRAINT "Users_role_outlet_check" CHECK (
            ("role" = 'OWNER' AND "outlet_id" IS NULL)
            OR ("role" IN ('ADMIN', 'CASHIER') AND "outlet_id" IS NOT NULL)
          )
        `.affectedCount().build(),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
