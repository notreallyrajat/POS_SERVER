#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/20f81b5c32441a1964f9d5f662d014f0dc4287e8e075232bda78f76838f89509/contract';
import startContract from '../../snapshots/20f81b5c32441a1964f9d5f662d014f0dc4287e8e075232bda78f76838f89509/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/58a4c675a1c5adab0b80daf7e3440cfe3aaf80df17b3be738910d6a55804625f/contract';
import endContract from '../../snapshots/58a4c675a1c5adab0b80daf7e3440cfe3aaf80df17b3be738910d6a55804625f/contract.json' with { type: 'json' };
import { Migration, MigrationCLI, col } from '@prisma/orm-postgres/migration';

export default class M extends Migration<Start, End> {
  override readonly startContractJson = startContract;
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.addColumn({
        schema: 'public',
        table: 'User',
        column: col('phone', 'text', { codecRef: { codecId: 'pg/text@1' } }),
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
