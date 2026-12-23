#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/0d20f122e45c32621db099c6a93856420b9a060dba37ddeb522481761f4f490a/contract';
import endContract from '../../snapshots/0d20f122e45c32621db099c6a93856420b9a060dba37ddeb522481761f4f490a/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/5b9870158cb1437570fd90156f0017da962e554b7f978dab41402db5fb08035c/contract';
import startContract from '../../snapshots/5b9870158cb1437570fd90156f0017da962e554b7f978dab41402db5fb08035c/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit, primaryKey } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createTable({
        schema: 'public',
        table: 'tax_settings',
        columns: [
          col('id', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('tax_percentage', 'numeric(5,2)', {
            notNull: true,
            default: lit('0.00'),
            codecRef: { codecId: 'pg/numeric-bignumber@1', typeParams: { precision: 5, scale: 2 } },
          }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [primaryKey(['id'])],
      }),
      this.addColumn({
        schema: 'public',
        table: 'bills',
        column: col('subtotal_amount', 'numeric(10,2)', {
          notNull: true,
          default: lit('0.00'),
          codecRef: { codecId: 'pg/numeric-bignumber@1', typeParams: { precision: 10, scale: 2 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'bills',
        column: col('tax_amount', 'numeric(10,2)', {
          notNull: true,
          default: lit('0.00'),
          codecRef: { codecId: 'pg/numeric-bignumber@1', typeParams: { precision: 10, scale: 2 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'bills',
        column: col('tax_percentage', 'numeric(5,2)', {
          notNull: true,
          default: lit('0.00'),
          codecRef: { codecId: 'pg/numeric-bignumber@1', typeParams: { precision: 5, scale: 2 } },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
