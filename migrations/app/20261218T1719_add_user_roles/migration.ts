#!/usr/bin/env -S node
import type { Contract as Start } from '../../snapshots/58a4c675a1c5adab0b80daf7e3440cfe3aaf80df17b3be738910d6a55804625f/contract';
import startContract from '../../snapshots/58a4c675a1c5adab0b80daf7e3440cfe3aaf80df17b3be738910d6a55804625f/contract.json' with { type: 'json' };
import type { Contract as End } from '../../snapshots/7a66b332a88c05445d9e01ed4d82078bd0f476f11a3e0daef3408d780696b0ad/contract';
import endContract from '../../snapshots/7a66b332a88c05445d9e01ed4d82078bd0f476f11a3e0daef3408d780696b0ad/contract.json' with { type: 'json' };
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
      this.dropTable({ schema: 'public', table: 'User' }),
      this.createTable({
        schema: 'public',
        table: 'Users',
        columns: [
          col('email', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('password', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('phoneNumber', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('role', 'text', {
            notNull: true,
            default: lit('CASHIER'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('userid', 'SERIAL', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
          col('username', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['userid']),
          checkExpression(
            'Users_role_check_e42e59ed',
            sql`"role" IN ('CASHIER', 'ADMIN', 'OWNER')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Users',
        constraint: 'Users_email_key',
        columns: ['email'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'Users',
        constraint: 'Users_phoneNumber_key',
        columns: ['phoneNumber'],
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
