import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserRole } from 'shared/domain/enums/user-role.enum';
import { UserStatus } from 'shared/domain/enums/user-status.enum';
import { TypeOrmPaginator } from 'shared/infrastructure/database/pagination/typeorm.paginator';
import {
  UserContactsQueryPort,
  UserContactsSearch,
} from '../../application/ports/user-contacts-query.port';
import { UserEntity } from '../persistence/user.typeorm-entity';
import {
  containsLikePattern,
  foldVietnameseSql,
} from '../persistence/vietnamese-search.sql';

@Injectable()
export class UserContactsQueryService implements UserContactsQueryPort {
  constructor(
    @InjectRepository(UserEntity)
    private readonly users: Repository<UserEntity>,
  ) {}

  async findPage(search: UserContactsSearch) {
    const qb = this.users
      .createQueryBuilder('user')
      .select(['user.id', 'user.name'])
      .where('user.isDeleted = false')
      .andWhere('user.status = :status', { status: UserStatus.ACTIVE })
      .andWhere('user.role IN (:...roles)', {
        roles: [UserRole.LANDLORD, UserRole.TENANT],
      })
      .andWhere('user.id <> :callerUserId', {
        callerUserId: search.callerUserId,
      })
      .setParameter('relatedIds', search.relatedUserIds);
    if (search.searchKeyword === null) {
      qb.andWhere('user.id = ANY(CAST(:relatedIds AS uuid[]))');
    } else {
      qb.andWhere(
        `(${foldVietnameseSql('user.name')} LIKE ${foldVietnameseSql(':pattern')} OR ${foldVietnameseSql('user.email')} LIKE ${foldVietnameseSql(':pattern')})`,
        { pattern: containsLikePattern(search.searchKeyword) },
      );
    }
    qb.orderBy(
      'CASE WHEN user.id = ANY(CAST(:relatedIds AS uuid[])) THEN 0 ELSE 1 END',
      'ASC',
    )
      .addOrderBy('user.name', 'ASC')
      .addOrderBy('user.id', 'ASC');
    return TypeOrmPaginator.offset(qb, search).paginate((raw) => ({
      id: raw.id,
      name: raw.name,
    }));
  }
}
