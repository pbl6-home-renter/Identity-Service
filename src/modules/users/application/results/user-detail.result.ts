import { User } from '../../domain/entities/user';

export class UserDetailResult {
  constructor(
    readonly user: User,
    readonly buildingCount: number | null,
    readonly activeContractCount: number | null,
  ) {}

  static create(
    user: User,
    buildingCount: number | null,
    activeContractCount: number | null,
  ): UserDetailResult {
    return new UserDetailResult(user, buildingCount, activeContractCount);
  }
}
