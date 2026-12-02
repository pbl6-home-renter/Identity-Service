import { Uuid } from 'shared/domain/value-objects/uuid.vo';
import { PaginatedResult } from 'shared/application/pagination/paginated-result';
import { UserDirectoryEntryModel } from '../queries/models/user-directory-entry.model';

export interface UserContactsSearch {
  callerUserId: Uuid;
  relatedUserIds: readonly Uuid[];
  searchKeyword: string | null;
  pageNo: number;
  pageSize: number;
}

export interface UserContactsQueryPort {
  findPage(
    search: UserContactsSearch,
  ): Promise<PaginatedResult<UserDirectoryEntryModel>>;
}
