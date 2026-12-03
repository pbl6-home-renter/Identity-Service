import { Inject } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';

import { UNIT_OF_WORK_DI_TOKEN } from 'shared/application/di-tokens';
import { IUnitOfWork } from 'shared/application/ports/unit-of-work.port';
import { TransactionContext } from 'shared/domain/repositories/transaction-context';
import { DomainEvent } from 'shared/domain/base/domain-event';

import { OUTBOX_DI_TOKEN } from 'modules/outbox/outbox.di-token';
import { OutboxRepository } from 'modules/outbox/domain/repositories/outbox.repository';
import { OutboxMessage } from 'modules/outbox/domain/entities/outbox-message.entity';

import { PhoneAlreadyExistsException } from '../../../domain/exceptions/phone-already-exists.exception';
import { IUserRepository } from '../../../domain/repositories/user.repository.interface';
import { User } from '../../../domain/entities/user';
import { UserNotFoundException } from '../../../domain/exceptions/user-not-found.exception';
import { USERS_DI_TOKEN } from '../../../users.di-token';
import { CurrentUserProfileResult } from '../../results/current-user-profile.result';
import { UserUpdateMeCommand } from './user-update-me.command';
import { Phone } from '../../../domain/value-objects/phone.vo';

@CommandHandler(UserUpdateMeCommand)
export class UserUpdateMeCommandHandler implements ICommandHandler<
  UserUpdateMeCommand,
  CurrentUserProfileResult
> {
  constructor(
    @Inject(USERS_DI_TOKEN.REPOSITORY)
    private readonly userRepository: IUserRepository,
    @Inject(UNIT_OF_WORK_DI_TOKEN)
    private readonly unitOfWork: IUnitOfWork,
    @Inject(OUTBOX_DI_TOKEN.REPOSITORY)
    private readonly outboxRepository: OutboxRepository,
  ) {}

  async execute(
    command: UserUpdateMeCommand,
  ): Promise<CurrentUserProfileResult> {
    const phone = command.phone ? Phone.create(command.phone) : undefined;
    const user = await this.findAndValidateUser(command, phone);
    const updatedUser = user.updateProfile({ name: command.name, phone });

    await this.unitOfWork.run(async (context) => {
      await this.userRepository.save(updatedUser, context);

      await this.appendEvents(updatedUser.pullDomainEvents(), context);
    });

    return CurrentUserProfileResult.create(updatedUser);
  }

  private async findAndValidateUser(
    command: UserUpdateMeCommand,
    phone: Phone | undefined,
  ): Promise<User> {
    const user = await this.userRepository.findById(command.userId);
    if (!user) {
      throw new UserNotFoundException();
    }

    if (phone && !phone.equals(user.phone)) {
      const existing = await this.userRepository.findByPhone(phone);
      if (existing && existing.id !== user.id) {
        throw new PhoneAlreadyExistsException(phone.value);
      }
    }

    return user;
  }

  private async appendEvents(
    events: DomainEvent[],
    context: TransactionContext,
  ): Promise<void> {
    await this.outboxRepository.append(
      events.map((event) => OutboxMessage.fromDomainEvent(event)),
      context,
    );
  }
}
