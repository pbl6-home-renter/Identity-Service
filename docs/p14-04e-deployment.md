# P14-04e — Remove Identity payout storage

This change implements P14-D112 after P14-04d. Identity no longer loads the landlord-profile module, its domain/event/repository, or the User ORM relation. User deletion keeps the active-contract check, user soft-delete, transactional outbox, auth event publication and audit declaration.

## Deployment and data loss

1. Merge P14-04d before P14-04e. This branch is based on `main` with P14-04d already merged; review against `main`.
2. Stop/drain older Identity instances that still load the removed entity or delete landlord profiles. P14-04d alone still includes the old User ORM relation and delete dependency, so those instances must not run against the new schema.
3. Deploy the P14-04e build and run `npm run migration:run:prod` using the normal deployment process. The startup script runs migrations before starting the application.
4. Verify profile reads/updates, admin user deletion and user-deleted event delivery. P14-04f separately updates the external OpenAPI contract.

Migration `RemoveIdentityPayoutStorage1796308941000` drops the foreign key and the entire `landlord_profiles` table, permanently deleting existing bank codes, account numbers and account names. No data is copied to Payment. Other tables and user records are retained. Historical migrations remain unchanged.

`down` restores the table, columns, unique constraints and foreign key, but leaves the table empty. It cannot recover deleted account data. Before rolling back application code that still needs the table, stop the new application and revert this migration while it is the latest migration. A database backup is required if recovery of the deleted data is necessary.

## Migration generation

SQL was generated with `npm run migration:generate -- src/database/migrations/RemoveIdentityPayoutStorage` from the pre-removal entity metadata against a disposable PostgreSQL database missing only the legacy table. The generated create/drop operations for that table were reversed for removal, and unrelated schema drift was discarded. No historical migration was edited.

## Verification

- `npm run build` and `npm run lint`: passed.
- `npm test -- --runInBand`: 37 suites, 219 tests passed, including user deletion success, self-delete/missing-user/active-contract/peer-failure guards and no auth event publication on transaction failure.
- PostgreSQL 18 integration: all 13 historical migrations applied to an empty test database; landlord/tenant/admin users and a legacy bank account inserted; new migration run up/down/up successfully. Other table definitions and constraints remained identical. Users survived the migration; profile ORM reads/updates and the real user-delete handler with transactional outbox worked without the removed table. Rollback recreated the exact legacy columns, unique constraints and foreign key with no recovered rows.
- Runtime source has no remaining landlord-profile domain/entity/repository/event references. Remaining legacy names occur in migration SQL and negative regression checks/documentation.

To repeat the database integration check, create a fresh local PostgreSQL database named `p14_04e_verify`, set `PAYOUT_STORAGE_TEST_DATABASE_URL` explicitly, then run:

```powershell
node -r ts-node/register -r tsconfig-paths/register test/integration/remove-identity-payout-storage.integration.ts
```

The test never loads `.env`, refuses remote hosts and refuses a nonempty database. Use a disposable database; the test leaves its fixtures for inspection.
