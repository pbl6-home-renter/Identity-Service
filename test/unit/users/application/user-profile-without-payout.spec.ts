import { QueryBus } from '@nestjs/cqrs';
import { UserUpdateMeCommand } from 'modules/users/application/commands/user-update-me/user-update-me.command';
import { UserUpdateMeCommandHandler } from 'modules/users/application/commands/user-update-me/user-update-me.command.handler';
import { UserGetMeQuery } from 'modules/users/application/queries/user-get-me/user-get-me.query';
import { UserGetMeQueryHandler } from 'modules/users/application/queries/user-get-me/user-get-me.query.handler';
import { UserGetDetailAdminQuery } from 'modules/users/application/queries/user-get-detail-admin/user-get-detail-admin.query';
import { UserGetDetailAdminQueryHandler } from 'modules/users/application/queries/user-get-detail-admin/user-get-detail-admin.query.handler';
import { IUserQueryService } from 'modules/users/application/ports/user-query-service.port';
import { User } from 'modules/users/domain/entities/user';
import { IUserRepository } from 'modules/users/domain/repositories/user.repository.interface';
import { Email } from 'modules/users/domain/value-objects/email.vo';
import { Phone } from 'modules/users/domain/value-objects/phone.vo';
import { UserNotFoundException } from 'modules/users/domain/exceptions/user-not-found.exception';
import { PhoneAlreadyExistsException } from 'modules/users/domain/exceptions/phone-already-exists.exception';
import { UserGetMeResponseDto } from 'modules/users/presentation/http/responses/user-get-me.response.dto';
import { UserUpdateMeResponseDto } from 'modules/users/presentation/http/responses/user-update-me.response.dto';
import { UserGetDetailAdminResponseDto } from 'modules/users/presentation/http/responses/user-get-detail-admin.response.dto';
import { OutboxRepository } from 'modules/outbox/domain/repositories/outbox.repository';
import { OutboxMessage } from 'modules/outbox/domain/entities/outbox-message.entity';
import { IUnitOfWork } from 'shared/application/ports/unit-of-work.port';
import { UserRole } from 'shared/domain/enums/user-role.enum';
import { UserStatus } from 'shared/domain/enums/user-status.enum';

jest.mock('@nestjs/swagger', () => ({ ApiProperty: () => () => undefined }));

function setup(role = UserRole.LANDLORD) {
  const user = User.create({
    name: 'Original',
    phone: Phone.create('0901234567'),
    email: Email.create('user@example.com'),
    password: 'hash',
    role,
    status: UserStatus.ACTIVE,
  });
  user.pullDomainEvents();
  const repository = {
    findById: jest.fn().mockResolvedValue(user),
    findByPhone: jest.fn().mockResolvedValue(null),
    save: jest.fn(),
  };
  const context = { kind: 'transaction' as const };
  const unitOfWork: IUnitOfWork = { run: async (work) => work(context) };
  const outbox = {
    append: jest
      .fn<Promise<void>, [OutboxMessage[], unknown]>()
      .mockResolvedValue(undefined),
  };
  const handler = new UserUpdateMeCommandHandler(
    repository as unknown as IUserRepository,
    unitOfWork,
    outbox as unknown as OutboxRepository,
  );
  const queryService = { findByUserId: jest.fn().mockResolvedValue({ user }) };
  const queryBus = {
    execute: jest
      .fn()
      .mockResolvedValue([
        { purpose: 'avatar', url: 'https://example.com/avatar.jpg' },
      ]),
  };
  const stats = {
    getUserStats: jest
      .fn()
      .mockResolvedValue({ buildingCount: 2, activeContractCount: 3 }),
  };
  const getMe = new UserGetMeQueryHandler(
    queryService as unknown as IUserQueryService,
    queryBus as unknown as QueryBus,
  );
  const getDetail = new UserGetDetailAdminQueryHandler(
    queryService as unknown as IUserQueryService,
    stats,
  );
  return {
    user,
    repository,
    context,
    outbox,
    handler,
    queryService,
    stats,
    getMe,
    getDetail,
  };
}

describe('Profile use cases without payout ownership', () => {
  it.each([UserRole.LANDLORD, UserRole.TENANT, UserRole.ADMIN])(
    'updates %s and only publishes user events',
    async (role) => {
      const { user, handler, repository, context, outbox } = setup(role);
      const result = await handler.execute(
        UserUpdateMeCommand.create(user.id, {
          name: 'Updated',
          phone: '0912345678',
        }),
      );
      expect(UserUpdateMeResponseDto.fromResult(result)).toEqual({
        id: user.id,
        name: 'Updated',
        phone: '0912345678',
      });
      expect(result).not.toHaveProperty('payoutAccount');
      expect(repository.save).toHaveBeenCalledWith(result.user, context);
      const [events, transaction] = outbox.append.mock.calls[0];
      expect(transaction).toBe(context);
      expect(events.map((event) => event.routingKey)).toEqual(['user.updated']);
    },
  );

  it('preserves phone uniqueness and does not write on conflict', async () => {
    const { user, handler, repository, outbox } = setup();
    repository.findByPhone.mockResolvedValue({ id: 'another-user' });
    await expect(
      handler.execute(
        UserUpdateMeCommand.create(user.id, { phone: '0912345678' }),
      ),
    ).rejects.toBeInstanceOf(PhoneAlreadyExistsException);
    expect(repository.save).not.toHaveBeenCalled();
    expect(outbox.append).not.toHaveBeenCalled();
  });

  it('does not emit events for an unchanged profile', async () => {
    const { user, handler, outbox } = setup();
    await handler.execute(
      UserUpdateMeCommand.create(user.id, {
        name: user.name,
        phone: user.phone.value,
      }),
    );
    expect(outbox.append).toHaveBeenCalledWith([], expect.anything());
  });

  it.each([UserRole.LANDLORD, UserRole.TENANT, UserRole.ADMIN])(
    'reads %s profiles without account fields while preserving avatar and stats',
    async (role) => {
      const { user, getMe, getDetail } = setup(role);
      const me = await getMe.execute(UserGetMeQuery.create(user.id));
      const detail = await getDetail.execute(
        UserGetDetailAdminQuery.create(user.id),
      );
      expect(me).not.toHaveProperty('payoutAccount');
      expect(detail).not.toHaveProperty('payoutAccount');
      const meResponse = UserGetMeResponseDto.fromResult(me);
      const adminResponse = UserGetDetailAdminResponseDto.fromResult(
        detail,
        me.avatarUrl,
      );
      expect(meResponse).not.toHaveProperty('payoutAccount');
      expect(adminResponse).not.toHaveProperty('payoutAccount');
      expect(meResponse).toMatchObject({
        id: user.id,
        role,
        email: user.email.value,
        avatarUrl: 'https://example.com/avatar.jpg',
      });
      expect(adminResponse).toMatchObject({
        buildingCount: 2,
        activeContractCount: 3,
        avatarUrl: me.avatarUrl,
      });
    },
  );

  it('preserves missing-user errors on all profile use cases', async () => {
    const { user, handler, repository, queryService, getMe, getDetail } =
      setup();
    repository.findById.mockResolvedValue(null);
    queryService.findByUserId.mockResolvedValue(null);
    await expect(
      handler.execute(UserUpdateMeCommand.create(user.id, { name: 'Updated' })),
    ).rejects.toBeInstanceOf(UserNotFoundException);
    await expect(
      getMe.execute(UserGetMeQuery.create(user.id)),
    ).rejects.toBeInstanceOf(UserNotFoundException);
    await expect(
      getDetail.execute(UserGetDetailAdminQuery.create(user.id)),
    ).rejects.toBeInstanceOf(UserNotFoundException);
  });
});
