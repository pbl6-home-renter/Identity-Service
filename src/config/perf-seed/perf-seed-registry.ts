import { BcryptPasswordHasher } from 'modules/users/infrastructure/services/bcrypt-password-hasher';
import { existsSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcrypt';
import { invariant, type SeedPlan } from './perf-seed-specification';
import type { PerfConfig } from './perf-seed-runtime';
import type { DataSource } from 'typeorm';
import { UserCreatePerfSeeder } from 'modules/users/infrastructure/seeds/user-create-perf.seeder';
import { LandlordProfileCreatePerfSeeder } from 'modules/landlord-profiles/infrastructure/seeds/landlord-profile-create-perf.seeder';

export const serviceName: string = 'identity';
export const ownedTables = ['users', 'landlord_profiles'];
export const perfSeeders: { run(source: DataSource): Promise<void> }[] = [
  new UserCreatePerfSeeder(),
  new LandlordProfileCreatePerfSeeder(),
];

export async function passwordPrepare(
  plan: SeedPlan,
  config: PerfConfig,
  source: DataSource,
): Promise<void> {
  const raw: unknown = await source.query(
    'SELECT password FROM users WHERE id=ANY($1::uuid[])',
    [plan.users.map((u) => u.id)],
  );
  invariant(Array.isArray(raw), 'Unexpected account lookup result');
  const existing = raw as { password: string }[];
  invariant(
    !existing.length || existsSync(config.passwordFile),
    'Common password file lost for existing perf accounts; recover it or explicitly authorize password reset',
  );
  if (existing.length && !existsSync(config.passwordHashFile)) {
    const plain = readFileSync(config.passwordFile, 'utf8').trim();
    const hashes = [...new Set(existing.map((u) => u.password))];
    invariant(
      hashes.length === 1 && (await bcrypt.compare(plain, hashes[0])),
      'Provided password does not match existing perf accounts',
    );
    writeFileSync(config.passwordHashFile, hashes[0] + '\n', {
      mode: 0o600,
      flag: 'wx',
    });
  }
  if (!existsSync(config.passwordFile))
    writeFileSync(
      config.passwordFile,
      'Perf!' + randomBytes(20).toString('base64url') + 'aA7\n',
      { mode: 0o600, flag: 'wx' },
    );
  invariant(
    (statSync(config.passwordFile).mode & 0o077) === 0,
    'Password file must be private',
  );
  const plain = readFileSync(config.passwordFile, 'utf8').trim();
  invariant(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(plain),
    'Password violates system rule',
  );
  if (!existsSync(config.passwordHashFile))
    writeFileSync(
      config.passwordHashFile,
      (await new BcryptPasswordHasher().hash(plain)) + '\n',
      { mode: 0o600, flag: 'wx' },
    );
  invariant(
    (statSync(config.passwordHashFile).mode & 0o077) === 0,
    'Hash file must be private',
  );
  const hash = readFileSync(config.passwordHashFile, 'utf8').trim();
  invariant(
    /^\$2[ab]\$10\$/.test(hash) && (await bcrypt.compare(plain, hash)),
    'Invalid password/hash pair',
  );
  for (const user of plan.users) user.password = hash;
}
