#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/0d20f122e45c32621db099c6a93856420b9a060dba37ddeb522481761f4f490a/contract';
import startContract from '../../snapshots/0d20f122e45c32621db099c6a93856420b9a060dba37ddeb522481761f4f490a/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/5b9870158cb1437570fd90156f0017da962e554b7f978dab41402db5fb08035c/contract';
import endContract from '../../snapshots/5b9870158cb1437570fd90156f0017da962e554b7f978dab41402db5fb08035c/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.dropColumn({ schema: 'public', table: 'bills', column: 'subtotal_amount' }),
      this.dropColumn({ schema: 'public', table: 'bills', column: 'tax_amount' }),
      this.dropColumn({ schema: 'public', table: 'bills', column: 'tax_percentage' }),
      this.dropTable({ schema: 'public', table: 'tax_settings' }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
