import { User } from '../../domain/entities/user';

export class CurrentUserProfileResult {
  private constructor(
    readonly user: User,
    readonly avatarUrl: string | null,
  ) {}

  static create(
    user: User,
    avatarUrl: string | null = null,
  ): CurrentUserProfileResult {
    return new CurrentUserProfileResult(user, avatarUrl);
  }
}
