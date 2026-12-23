#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/15381341d29d32f17086f82030d376d08c70b71f11158b59c1f9b01e97e39791/contract';
import endContract from '../../snapshots/15381341d29d32f17086f82030d376d08c70b71f11158b59c1f9b01e97e39791/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/5b9870158cb1437570fd90156f0017da962e554b7f978dab41402db5fb08035c/contract';
import startContract from '../../snapshots/5b9870158cb1437570fd90156f0017da962e554b7f978dab41402db5fb08035c/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col, lit } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'bill_items',
        column: col('line_cost', 'numeric(10,2)', {
          notNull: true,
          default: lit('0.00'),
          codecRef: { codecId: 'pg/numeric-bignumber@1', typeParams: { precision: 10, scale: 2 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'bill_items',
        column: col('unit_cost', 'numeric(10,2)', {
          notNull: true,
          default: lit('0.00'),
          codecRef: { codecId: 'pg/numeric-bignumber@1', typeParams: { precision: 10, scale: 2 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'bills',
        column: col('total_cost', 'numeric(10,2)', {
          notNull: true,
          default: lit('0.00'),
          codecRef: { codecId: 'pg/numeric-bignumber@1', typeParams: { precision: 10, scale: 2 } },
        }),
      }),
      this.addColumn({
        schema: 'public',
        table: 'inventory',
        column: col('cost_price', 'numeric(10,2)', {
          notNull: true,
          default: lit('0.00'),
          codecRef: { codecId: 'pg/numeric-bignumber@1', typeParams: { precision: 10, scale: 2 } },
        }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
