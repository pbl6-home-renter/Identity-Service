import { ICommand } from '@nestjs/cqrs';

import { Uuid } from 'shared/domain/value-objects/uuid.vo';

/** Fields the caller supplies; the request DTO implements this. */
export interface UserUpdateMeInput {
  name?: string;
  phone?: string;
}

export class UserUpdateMeCommand implements ICommand {
  private constructor(
    readonly userId: Uuid,
    readonly name?: string,
    readonly phone?: string,
  ) {}

  static create(userId: Uuid, request: UserUpdateMeInput): UserUpdateMeCommand {
    return new UserUpdateMeCommand(userId, request.name, request.phone);
  }
}
