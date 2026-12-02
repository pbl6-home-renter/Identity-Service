import { Uuid } from 'shared/domain/value-objects/uuid.vo';

export class UserContactsListQuery {
  constructor(
    readonly callerUserId: Uuid,
    readonly searchKeyword: string | null,
    readonly pageNo: number,
    readonly pageSize: number,
  ) {}
}
