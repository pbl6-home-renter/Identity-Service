import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

it('enforces real JWT/role/status guards, validation, contacts envelope and peer failure over HTTP', () => {
  const output = execFileSync(
    process.execPath,
    [
      '--require',
      'ts-node/register/transpile-only',
      '--require',
      'tsconfig-paths/register',
      resolve('test/support/user-contacts-route-smoke.ts'),
    ],
    { encoding: 'utf8', timeout: 30000 },
  );
  expect(output).toContain('Contacts HTTP passed');
}, 35000);
