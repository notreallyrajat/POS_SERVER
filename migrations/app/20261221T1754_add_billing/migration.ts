#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/3c527029182b42e9b8f9a5e4906ab924aaeb1a289bfa8995b463807a94a218b2/contract';
import startContract from '../../snapshots/3c527029182b42e9b8f9a5e4906ab924aaeb1a289bfa8995b463807a94a218b2/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/7ca4aafbc267f00aa3cd0abec8a75e0ebbe9ed852183224c280617eb0043a2a6/contract';
import endContract from '../../snapshots/7ca4aafbc267f00aa3cd0abec8a75e0ebbe9ed852183224c280617eb0043a2a6/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'bill_items',
        columns: [
          col('bill_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('line_total', 'numeric(10,2)', {
            notNull: true,
            codecRef: {
              codecId: 'pg/numeric-bignumber@1',
              typeParams: { precision: 10, scale: 2 },
            },
          }),
          col('menu_item_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('quantity', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('unit_price', 'numeric(10,2)', {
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
        table: 'bills',
        columns: [
          col('cashier_id', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('payment_method', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('payment_status', 'text', {
            notNull: true,
            default: lit('PAID'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('total_amount', 'numeric(10,2)', {
            notNull: true,
            codecRef: {
              codecId: 'pg/numeric-bignumber@1',
              typeParams: { precision: 10, scale: 2 },
            },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'bills_payment_method_check_350acf0e',
            sql`"payment_method" IN ('CASH', 'UPI', 'CARD')`,
          ),
          checkExpression(
            'bills_payment_status_check_c7d94973',
            sql`"payment_status" IN ('PAID', 'PENDING')`,
          ),
        ],
      }),
      this.createIndex({
        schema: 'public',
        table: 'bill_items',
        index: 'bill_items_bill_id_idx_c7024b1e',
        columns: ['bill_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'bill_items',
        index: 'bill_items_menu_item_id_idx_039fe39b',
        columns: ['menu_item_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'bills',
        index: 'bills_cashier_id_idx_5c8b2bf9',
        columns: ['cashier_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'bill_items',
        foreignKey: {
          name: 'bill_items_bill_id_fkey',
          columns: ['bill_id'],
          references: { schema: 'public', table: 'bills', columns: ['id'] },
          onDelete: 'cascade',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'bill_items',
        foreignKey: {
          name: 'bill_items_menu_item_id_fkey',
          columns: ['menu_item_id'],
          references: { schema: 'public', table: 'menu_items', columns: ['id'] },
          onDelete: 'restrict',
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'bills',
        foreignKey: {
          name: 'bills_cashier_id_fkey',
          columns: ['cashier_id'],
          references: { schema: 'public', table: 'Users', columns: ['userid'] },
          onDelete: 'restrict',
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
