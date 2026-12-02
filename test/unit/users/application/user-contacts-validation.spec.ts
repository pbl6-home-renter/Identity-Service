import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { UserContactsListRequestDto } from 'modules/users/presentation/http/requests/user-contacts-list.request.dto';
import { generateUuid } from 'shared/domain/value-objects/uuid.vo';

jest.mock('@nestjs/swagger', () => ({
  ApiPropertyOptional: () => () => undefined,
}));

describe('Contacts query validation', () => {
  it.each([{}, { q: '' }, { q: '   ' }])(
    'normalizes absent/empty q with defaults: %j',
    async (input) => {
      const dto = plainToInstance(UserContactsListRequestDto, input);
      expect(await validate(dto)).toEqual([]);
      expect(UserContactsListRequestDto.toQuery(dto, generateUuid())).toEqual(
        expect.objectContaining({
          searchKeyword: null,
          pageNo: 1,
          pageSize: 20,
        }),
      );
    },
  );
  it('trims and normalizes Unicode without losing an email query', async () => {
    const dto = plainToInstance(UserContactsListRequestDto, {
      q: '  na\u0301m@example.test  ',
      pageNo: '2',
      pageSize: '100',
    });
    expect(await validate(dto)).toEqual([]);
    expect(dto.q).toBe('nám@example.test');
    expect(dto.pageNo).toBe(2);
    expect(dto.pageSize).toBe(100);
  });
  it.each([
    { pageSize: 101 },
    { pageSize: 0 },
    { pageNo: 0 },
    { pageNo: 1.5 },
    { q: 'x'.repeat(101) },
    { q: ['bad'] },
    { sort: 'name' },
  ])('rejects invalid or unknown queries %j', async (input) => {
    const errors = await validate(
      plainToInstance(UserContactsListRequestDto, input),
      { whitelist: true, forbidNonWhitelisted: true },
    );
    expect(errors.length).toBeGreaterThan(0);
  });
});
