#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/5b9870158cb1437570fd90156f0017da962e554b7f978dab41402db5fb08035c/contract';
import endContract from '../../snapshots/5b9870158cb1437570fd90156f0017da962e554b7f978dab41402db5fb08035c/contract.json' with { type: 'json' };
import type { Contract as Start } from '../../snapshots/7ca4aafbc267f00aa3cd0abec8a75e0ebbe9ed852183224c280617eb0043a2a6/contract';
import startContract from '../../snapshots/7ca4aafbc267f00aa3cd0abec8a75e0ebbe9ed852183224c280617eb0043a2a6/contract.json' with { type: 'json' };
import { Migration, MigrationCLI } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [this.dropNotNull({ schema: 'public', table: 'bills', column: 'cashier_id' })];
  }
}

MigrationCLI.run(import.meta.url, M);
