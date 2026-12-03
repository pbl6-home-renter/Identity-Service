import { EventBus } from '@nestjs/cqrs';
import { UserDeleteCommand } from 'modules/users/application/commands/user-delete/user-delete.command';
import { UserDeleteCommandHandler } from 'modules/users/application/commands/user-delete/user-delete.command.handler';
import { User } from 'modules/users/domain/entities/user';
import { IUserRepository } from 'modules/users/domain/repositories/user.repository.interface';
import { Email } from 'modules/users/domain/value-objects/email.vo';
import { Phone } from 'modules/users/domain/value-objects/phone.vo';
import { OutboxRepository } from 'modules/outbox/domain/repositories/outbox.repository';
import { IUnitOfWork } from 'shared/application/ports/unit-of-work.port';
import { UserRole } from 'shared/domain/enums/user-role.enum';
import { UserStatus } from 'shared/domain/enums/user-status.enum';
import { generateUuid } from 'shared/domain/value-objects/uuid.vo';

function setup() {
  const user = User.create({
    name: 'Landlord',
    phone: Phone.create('0901234567'),
    email: Email.create('landlord@example.test'),
    password: 'hash',
    role: UserRole.LANDLORD,
    status: UserStatus.ACTIVE,
  });
  user.pullDomainEvents();
  const repository = {
    findByIdIncludingDeleted: jest.fn().mockResolvedValue(user),
    save: jest.fn(),
  };
  const context = { kind: 'transaction' as const };
  const unitOfWork: IUnitOfWork = { run: async (work) => work(context) };
  const outbox = { append: jest.fn() };
  const stats = {
    getUserStats: jest
      .fn()
      .mockResolvedValue({ buildingCount: 0, activeContractCount: 0 }),
  };
  const eventBus = { publishAll: jest.fn() };
  const handler = new UserDeleteCommandHandler(
    repository as unknown as IUserRepository,
    unitOfWork,
    outbox as unknown as OutboxRepository,
    stats,
    eventBus as unknown as EventBus,
  );
  const command = UserDeleteCommand.create(generateUuid(), user.id);
  return {
    user,
    repository,
    context,
    outbox,
    stats,
    eventBus,
    handler,
    command,
  };
}

describe('User deletion after landlord profile removal', () => {
  it('soft-deletes the user, persists the outbox and publishes auth revocation events', async () => {
    const { handler, command, user, repository, context, outbox, eventBus } =
      setup();
    await handler.execute(command);
    expect(user.isDeleted).toBe(true);
    expect(repository.save).toHaveBeenCalledWith(user, context);
    expect(outbox.append).toHaveBeenCalledWith(
      [expect.objectContaining({ routingKey: 'user.deleted' })],
      context,
    );
    expect(eventBus.publishAll).toHaveBeenCalledWith([
      expect.objectContaining({ routingKey: 'user.deleted' }),
    ]);
  });
  it.each(['self', 'missing', 'active-contract', 'peer-unavailable'] as const)(
    'preserves the %s guard without persisting a deletion',
    async (scenario) => {
      const { handler, command, repository, stats, outbox, eventBus } = setup();
      let request = command;
      if (scenario === 'self')
        request = UserDeleteCommand.create(command.userId, command.userId);
      if (scenario === 'missing')
        repository.findByIdIncludingDeleted.mockResolvedValue(null);
      if (scenario === 'active-contract')
        stats.getUserStats.mockResolvedValue({
          buildingCount: 0,
          activeContractCount: 1,
        });
      if (scenario === 'peer-unavailable')
        stats.getUserStats.mockRejectedValue(new Error('Tenancy unavailable'));
      if (scenario === 'peer-unavailable') {
        await expect(handler.execute(request)).rejects.toThrow(
          'Tenancy unavailable',
        );
      } else {
        const codes = {
          self: 'USER_DELETE_CANNOT_SELF',
          missing: 'USER_NOT_FOUND',
          'active-contract': 'USER_DELETE_HAS_ACTIVE_CONTRACT',
        };
        await expect(handler.execute(request)).rejects.toMatchObject({
          code: codes[scenario],
        });
      }
      expect(repository.save).not.toHaveBeenCalled();
      expect(outbox.append).not.toHaveBeenCalled();
      expect(eventBus.publishAll).not.toHaveBeenCalled();
    },
  );
  it('does not publish auth events before the transaction succeeds', async () => {
    const { handler, command, outbox, eventBus } = setup();
    outbox.append.mockRejectedValue(new Error('Database unavailable'));
    await expect(handler.execute(command)).rejects.toThrow(
      'Database unavailable',
    );
    expect(eventBus.publishAll).not.toHaveBeenCalled();
  });
});
