import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { UserUpdateMeRequestDto } from 'modules/users/presentation/http/requests/user-update-me.request.dto';

jest.mock('@nestjs/swagger', () => ({
  ApiProperty: () => () => undefined,
}));

describe('Current user payout account validation', () => {
  const payload = (bankCode: string) => ({
    name: 'Tenant One',
    phone: '0901234567',
    payoutAccount: {
      bankCode,
      accountNumber: '0123456789',
      accountName: 'TENANT ONE',
    },
  });

  it.each(['MB', 'VCB', '970422', 'B'.repeat(20)])(
    'accepts %s through nested request validation and domain conversion',
    async (bankCode) => {
      const dto = plainToInstance(
        UserUpdateMeRequestDto,
        payload(` ${bankCode} `),
      );

      expect(await validate(dto)).toHaveLength(0);

      expect(dto.payoutAccount?.bankCode).toBe(bankCode);
      expect(dto.payoutAccount?.toDomain().bankCode).toBe(bankCode);
    },
  );

  it.each(['A', ' A ', 'B'.repeat(21)])(
    'preserves BANK_CODE_INVALID_LENGTH for %j',
    async (bankCode) => {
      const dto = plainToInstance(UserUpdateMeRequestDto, payload(bankCode));
      const errors = await validate(dto);
      const payoutError = errors.find(
        (error) => error.property === 'payoutAccount',
      );
      const bankCodeError = payoutError?.children?.find(
        (error) => error.property === 'bankCode',
      );

      expect(bankCodeError?.constraints).toEqual({
        isLength: 'BANK_CODE_INVALID_LENGTH',
      });
    },
  );
});
