import 'reflect-metadata';
import assert from 'node:assert/strict';
import { DataSource } from 'typeorm';
import { EventBus } from '@nestjs/cqrs';
import { UserRepository } from 'modules/users/infrastructure/persistence/user.repository';
import { UserDeleteCommand } from 'modules/users/application/commands/user-delete/user-delete.command';
import { UserDeleteCommandHandler } from 'modules/users/application/commands/user-delete/user-delete.command.handler';
import { OutboxTypeormEntity } from 'modules/outbox/infrastructure/persistence/outbox.typeorm-entity';
import { TypeOrmOutboxRepository } from 'modules/outbox/infrastructure/persistence/outbox.repository';
import { TypeOrmUnitOfWork } from 'shared/infrastructure/database/transaction/typeorm-unit-of-work';
import { RemoveIdentityPayoutStorage1796308941000 } from '../../src/database/migrations/1796308941000-RemoveIdentityPayoutStorage';
import { typeOrmBaseOptions } from 'shared/infrastructure/database/typeorm-base-options';
import { UserEntity } from 'modules/users/infrastructure/persistence/user.typeorm-entity';

// Never read .env: this test accepts only a fresh, explicitly named local test DB.
async function main() {
  const url = process.env.PAYOUT_STORAGE_TEST_DATABASE_URL;
  assert.ok(
    url,
    'Set PAYOUT_STORAGE_TEST_DATABASE_URL to a fresh local p14_04e_verify database',
  );
  const parsed = new URL(url);
  assert.ok(['localhost', '127.0.0.1'].includes(parsed.hostname));
  assert.equal(parsed.pathname, '/p14_04e_verify');
  const source = new DataSource({
    ...typeOrmBaseOptions,
    type: 'postgres',
    url,
    ssl: false,
    synchronize: false,
    logging: false,
  });
  await source.initialize();
  try {
    assert.deepEqual(
      await source.query(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public'",
      ),
      [],
      'Use a fresh test database',
    );
    const migrations = [...source.migrations];
    source.migrations.splice(
      0,
      source.migrations.length,
      ...migrations.filter(
        (migration) =>
          !(migration instanceof RemoveIdentityPayoutStorage1796308941000),
      ),
    );
    await source.runMigrations();
    source.migrations.splice(0, source.migrations.length, ...migrations);
    const users = await source.query(
      `INSERT INTO users (name, phone, email, password, role) VALUES ('Landlord','0900000001','landlord@example.test','test-hash','landlord'), ('Tenant','0900000002','tenant@example.test','test-hash','tenant'), ('Admin','0900000003','admin@example.test','test-hash','admin') RETURNING *`,
    );
    const landlord = users.find(
      (user: { role: string }) => user.role === 'landlord',
    );
    await source.query(
      `INSERT INTO landlord_profiles (user_id, bank_code, account_number, account_name) VALUES ($1,'MB','0123456789','TEST LANDLORD')`,
      [landlord.id],
    );
    const runner = source.createQueryRunner();
    const legacyTable = await runner.getTable('landlord_profiles');
    assert.ok(legacyTable);
    const otherTables = (
      await source.query(
        "SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename NOT IN ('migrations', 'landlord_profiles') ORDER BY tablename",
      )
    ).map((row: { tablename: string }) => row.tablename);
    const before = await runner.getTables(otherTables);
    await source.runMigrations();
    assert.equal(await runner.hasTable('landlord_profiles'), false);
    assert.deepEqual(
      await runner.getTables(otherTables),
      before,
      'Other tables and constraints must be unchanged',
    );
    assert.deepEqual(
      await source.query('SELECT * FROM users ORDER BY phone'),
      [...users].sort((a, b) => a.phone.localeCompare(b.phone)),
    );
    assert.equal(
      source.entityMetadatas.some(
        (metadata) => metadata.tableName === 'landlord_profiles',
      ),
      false,
    );
    const repository = source.getRepository(UserEntity);
    const user = await repository.findOneByOrFail({ id: landlord.id });
    user.name = 'Updated landlord';
    await repository.save(user);
    const handler = new UserDeleteCommandHandler(
      new UserRepository(repository),
      new TypeOrmUnitOfWork(source),
      new TypeOrmOutboxRepository(source.getRepository(OutboxTypeormEntity)),
      {
        getUserStats: async () => ({
          buildingCount: 0,
          activeContractCount: 0,
        }),
      },
      { publishAll: () => undefined } as unknown as EventBus,
    );
    const admin = users.find((row: { role: string }) => row.role === 'admin');
    await handler.execute(UserDeleteCommand.create(admin.id, landlord.id));
    assert.deepEqual(
      await source.query('SELECT routing_key FROM outbox_messages'),
      [{ routing_key: 'user.deleted' }],
    );
    assert.equal(
      (await repository.findOneByOrFail({ id: landlord.id })).isDeleted,
      true,
    );
    await source.undoLastMigration();
    assert.equal(await runner.hasTable('landlord_profiles'), true);
    assert.deepEqual(
      await source.query('SELECT * FROM landlord_profiles'),
      [],
      'Rollback restores schema, never deleted account data',
    );
    const restoredTable = await runner.getTable('landlord_profiles');
    assert.ok(restoredTable);
    assert.deepEqual(restoredTable.columns, legacyTable.columns);
    assert.deepEqual(restoredTable.foreignKeys, legacyTable.foreignKeys);
    assert.deepEqual(restoredTable.uniques, legacyTable.uniques);
    await source.runMigrations();
    assert.equal(await runner.hasTable('landlord_profiles'), false);
    assert.deepEqual(await runner.getTables(otherTables), before);
    assert.equal(
      (await repository.findOneByOrFail({ id: landlord.id })).name,
      'Updated landlord',
    );
    await runner.release();
    console.log(
      'P14-04e PostgreSQL integration passed: legacy data -> up/down/up; unrelated schema and users preserved; profile read/update/delete work; rollback restores empty schema.',
    );
  } finally {
    await source.destroy();
  }
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
