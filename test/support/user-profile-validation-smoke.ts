import 'reflect-metadata';
import assert from 'node:assert/strict';
import { HttpException } from '@nestjs/common';
import { UserUpdateMeRequestDto } from 'modules/users/presentation/http/requests/user-update-me.request.dto';
import { AppValidationPipe } from 'shared/presentation/http/pipes/app-validation.pipe';

async function main() {
  const pipe = new AppValidationPipe();
  const profile = { name: 'Updated', phone: '0901234567' };
  const metadata = { type: 'body' as const, metatype: UserUpdateMeRequestDto };
  const result = await pipe.transform(profile, metadata);
  assert.equal(result.name, profile.name);
  assert.equal(result.phone, profile.phone);
  assert.equal('payoutAccount' in result, false);
  for (const payoutAccount of [
    null,
    {},
    { bankCode: 'MB', accountNumber: '0123456789', accountName: 'NAME' },
    'legacy',
  ]) {
    await assert.rejects(
      () => pipe.transform({ ...profile, payoutAccount }, metadata),
      (error: unknown) => {
        assert.ok(error instanceof HttpException);
        assert.equal(error.getStatus(), 422);
        assert.deepEqual(error.getResponse(), {
          statusCode: 422,
          code: 'VALIDATION_FAILED',
        });
        return true;
      },
    );
  }
  console.log(
    'Profile validation smoke passed: profile accepted; removed payoutAccount rejected with 422 VALIDATION_FAILED.',
  );
}
void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
