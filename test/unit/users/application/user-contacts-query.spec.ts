import {
  DataSource,
  EntitySchema,
  Repository,
  SelectQueryBuilder,
} from 'typeorm';
import { UserContactsQueryService } from 'modules/users/infrastructure/services/user-contacts-query.service';
import { UserQueryService } from 'modules/users/infrastructure/services/user-query.service';
import { UserEntity } from 'modules/users/infrastructure/persistence/user.typeorm-entity';
import { generateUuid } from 'shared/domain/value-objects/uuid.vo';

jest.mock('@nestjs/typeorm', () => ({
  InjectRepository: () => () => undefined,
}));

const caller = generateUuid(),
  related = generateUuid();
let source: DataSource,
  qb: SelectQueryBuilder<UserEntity>,
  users: Repository<UserEntity>;
beforeAll(async () => {
  source = new DataSource({
    type: 'postgres',
    entities: [
      new EntitySchema({
        name: 'ContactUser',
        columns: {
          id: { type: 'uuid', primary: true },
          name: { type: String },
          email: { type: String },
          role: { type: String },
          status: { type: String },
          isDeleted: { type: Boolean, name: 'is_deleted' },
        },
      }),
    ],
  });
  await (
    source as unknown as { buildMetadatas(): Promise<void> }
  ).buildMetadatas();
});
beforeEach(() => {
  qb = source
    .getRepository('ContactUser')
    .createQueryBuilder('user') as SelectQueryBuilder<UserEntity>;
  jest
    .spyOn(qb, 'getManyAndCount')
    .mockResolvedValue([[{ id: related, name: 'Related' } as UserEntity], 3]);
  users = { createQueryBuilder: () => qb } as unknown as Repository<UserEntity>;
});

describe('Contacts SQL and pagination', () => {
  it('restricts default contacts, excludes caller/inactive/deleted/admin before stable pagination', async () => {
    const result = await new UserContactsQueryService(users).findPage({
      callerUserId: caller,
      relatedUserIds: [related],
      searchKeyword: null,
      pageNo: 2,
      pageSize: 1,
    });
    const [sql, params] = qb.getQueryAndParameters();
    expect(sql).toContain('"user"."is_deleted" = false');
    expect(sql).toContain('"user"."status" =');
    expect(params).toContain('active');
    expect(params).toEqual(
      expect.arrayContaining(['landlord', 'tenant', caller, [related]]),
    );
    expect(params).not.toContain('admin');
    expect(sql).toContain('"user"."id" <>');
    expect(sql).toContain('AND "user"."id" = ANY(CAST(');
    expect(sql).toMatch(
      /ORDER BY CASE WHEN .* THEN 0 ELSE 1 END ASC, "user_name" ASC, "user_id" ASC LIMIT 1 OFFSET 1/,
    );
    expect(result).toEqual({
      data: [{ id: related, name: 'Related' }],
      pagination: {
        type: 'offset',
        pageNo: 2,
        pageSize: 1,
        totalItems: 3,
        totalPages: 3,
        hasNextPage: true,
        hasPreviousPage: true,
      },
    });
  });
  it('allows unrelated name/email matches and sorts related users first', async () => {
    await new UserContactsQueryService(users).findPage({
      callerUserId: caller,
      relatedUserIds: [],
      searchKeyword: 'Other%_',
      pageNo: 1,
      pageSize: 20,
    });
    const [sql, params] = qb.getQueryAndParameters();
    expect(sql).toContain('TRANSLATE("user"."name"');
    expect(sql).toContain('TRANSLATE("user"."email"');
    expect(sql).toContain(' OR ');
    expect(sql).not.toContain('AND "user"."id" = ANY');
    expect(params).toContain('%Other\\%\\_%');
  });
  it('keeps directory global and name-only with its original order', async () => {
    await new UserQueryService(users).findDirectoryUsers({
      callerUserId: caller,
      searchKeyword: 'Other',
      pageNo: 1,
      pageSize: 20,
    });
    const sql = qb.getQuery();
    expect(sql).not.toContain('ANY(');
    expect(sql).not.toContain('"user"."email"');
    expect(sql).toContain('ORDER BY "user_name" ASC, "user_id" ASC');
  });
});
