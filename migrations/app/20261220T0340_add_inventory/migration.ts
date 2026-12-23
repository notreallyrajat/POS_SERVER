#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/7a66b332a88c05445d9e01ed4d82078bd0f476f11a3e0daef3408d780696b0ad/contract';
import startContract from '../../snapshots/7a66b332a88c05445d9e01ed4d82078bd0f476f11a3e0daef3408d780696b0ad/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/e2f5ef218b5baeb3e4b2379e30fcdea7b7c3f09fce9edab26572acee043d90f4/contract';
import endContract from '../../snapshots/e2f5ef218b5baeb3e4b2379e30fcdea7b7c3f09fce9edab26572acee043d90f4/contract.json' with { type: 'json' };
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
        table: 'inventory',
        columns: [
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('item_name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('qty', 'numeric(10,3)', {
            notNull: true,
            default: lit('0.000'),
            codecRef: {
              codecId: 'pg/numeric-bignumber@1',
              typeParams: { precision: 10, scale: 3 },
            },
          }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('unit', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'inventory_type_check_8a7961c5',
            sql`"type" IN ('RAW_MATERIAL', 'PACKAGED_GOOD')`,
          ),
          checkExpression(
            'inventory_unit_check_ed9a432f',
            sql`"unit" IN ('KG', 'GRAM', 'LITRE', 'ML', 'PIECE')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'inventory',
        constraint: 'inventory_item_name_key',
        columns: ['item_name'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
