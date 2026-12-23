#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/3c527029182b42e9b8f9a5e4906ab924aaeb1a289bfa8995b463807a94a218b2/contract';
import endContract from '../../snapshots/3c527029182b42e9b8f9a5e4906ab924aaeb1a289bfa8995b463807a94a218b2/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/e2f5ef218b5baeb3e4b2379e30fcdea7b7c3f09fce9edab26572acee043d90f4/contract';
import startContract from '../../snapshots/e2f5ef218b5baeb3e4b2379e30fcdea7b7c3f09fce9edab26572acee043d90f4/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'menu_items',
        columns: [
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('selling_price', 'numeric(10,2)', {
            notNull: true,
            codecRef: {
              codecId: 'pg/numeric-bignumber@1',
              typeParams: { precision: 10, scale: 2 },
            },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'recipe_items',
        columns: [
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('inventory_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('qty_required', 'numeric(10,3)', {
            notNull: true,
            codecRef: {
              codecId: 'pg/numeric-bignumber@1',
              typeParams: { precision: 10, scale: 3 },
            },
          }),
          col('recipe_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.createTable({
        schema: 'public',
        table: 'recipes',
        columns: [
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('menu_item_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addUnique({
        schema: 'public',
        table: 'recipe_items',
        constraint: 'recipe_items_recipe_id_inventory_id_key',
        columns: ['recipe_id', 'inventory_id'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'recipes',
        constraint: 'recipes_menu_item_id_key',
        columns: ['menu_item_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'recipe_items',
        index: 'recipe_items_inventory_id_idx_d5937af2',
        columns: ['inventory_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'recipe_items',
        index: 'recipe_items_recipe_id_idx_bc78e692',
        columns: ['recipe_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'recipe_items',
        foreignKey: {
          name: 'recipe_items_inventory_id_fkey',
          columns: ['inventory_id'],
          references: { schema: 'public', table: 'inventory', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'recipe_items',
        foreignKey: {
          name: 'recipe_items_recipe_id_fkey',
          columns: ['recipe_id'],
          references: { schema: 'public', table: 'recipes', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'recipes',
        foreignKey: {
          name: 'recipes_menu_item_id_fkey',
          columns: ['menu_item_id'],
          references: { schema: 'public', table: 'menu_items', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
