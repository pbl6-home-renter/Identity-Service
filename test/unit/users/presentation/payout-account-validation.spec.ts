import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UserUpdateMeRequestDto } from 'modules/users/presentation/http/requests/user-update-me.request.dto';

jest.mock('@nestjs/swagger', () => ({ ApiProperty: () => () => undefined }));

describe('Profile validation after payout removal', () => {
  const profile = { name: 'Tenant One', phone: '0901234567' };
  const errors = (input: object) =>
    validate(plainToInstance(UserUpdateMeRequestDto, input), {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
  it('accepts name and phone without account data', async () => {
    expect(await errors(profile)).toEqual([]);
  });
  it.each([
    null,
    {},
    { bankCode: 'MB', accountNumber: '0123456789', accountName: 'TENANT ONE' },
    'legacy',
  ])('rejects the removed field with value %j', async (payoutAccount) => {
    expect(await errors({ ...profile, payoutAccount })).toEqual([
      expect.objectContaining({
        property: 'payoutAccount',
        constraints: { whitelistValidation: expect.any(String) },
      }),
    ]);
  });
  it.each([
    { phone: profile.phone },
    { name: profile.name },
    { ...profile, name: '' },
    { ...profile, phone: 'invalid' },
  ])('preserves name and phone validation for %j', async (payload) => {
    expect((await errors(payload)).length).toBeGreaterThan(0);
  });
});
