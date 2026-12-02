import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LandlordProfilesModule } from 'modules/landlord-profiles/landlord-profiles.module';
import { OutboxModule } from 'modules/outbox/outbox.module';
import { UserContactsController } from './presentation/http/controllers/user-contacts.controller';
import { UserContactsListQueryHandler } from './application/queries/user-contacts-list/user-contacts-list.query.handler';
import { UserContactsQueryService } from './infrastructure/services/user-contacts-query.service';
import { ChatContactRelationsAdapter } from './infrastructure/services/chat-contact-relations.adapter';
import { UserEntity } from './infrastructure/persistence/user.typeorm-entity';
import { UserRepository } from './infrastructure/persistence/user.repository';
import { UserQueryService } from './infrastructure/services/user-query.service';
import { BcryptPasswordHasher } from './infrastructure/services/bcrypt-password-hasher';
import { USERS_DI_TOKEN } from './users.di-token';
import { UserController } from './presentation/http/controllers/user.controller';
import { UserAdminController } from './presentation/http/controllers/user-admin.controller';
import { UserDirectoryController } from './presentation/http/controllers/user-directory.controller';
import { UserGetMeQueryHandler } from './application/queries/user-get-me/user-get-me.query.handler';
import { UserUpdateMeCommandHandler } from './application/commands/user-update-me/user-update-me.command.handler';
import { UserChangePasswordCommandHandler } from './application/commands/user-change-password/user-change-password.command.handler';
import { UserListAdminQueryHandler } from './application/queries/user-list-admin/user-list-admin.query.handler';
import { UserStatsQueryHandler } from './application/queries/user-stats/user-stats.query.handler';
import { UserGetDetailAdminQueryHandler } from './application/queries/user-get-detail-admin/user-get-detail-admin.query.handler';
import { UserUpdateAdminCommandHandler } from './application/commands/user-update-admin/user-update-admin.command.handler';
import { UserLockCommandHandler } from './application/commands/user-lock/user-lock.command.handler';
import { UserUnlockCommandHandler } from './application/commands/user-unlock/user-unlock.command.handler';
import { UserDeleteCommandHandler } from './application/commands/user-delete/user-delete.command.handler';
import { UserLookupInternalQueryHandler } from './application/queries/user-lookup-internal/user-lookup-internal.query.handler';
import { UserDirectoryListQueryHandler } from './application/queries/user-directory-list/user-directory-list.query.handler';
import { UserInternalController } from './presentation/http/controllers/user-internal.controller';
import { TenancyUserStatsService } from './infrastructure/services/tenancy-user-stats.service';
import { UserLockPeriodTypeormEntity } from './infrastructure/persistence/user-lock-period.typeorm-entity';
import { UserLockPeriodGetInternalQueryHandler } from './application/queries/user-lock-period-get-internal/user-lock-period-get-internal.query.handler';
import { UserActiveAdminIdsInternalQueryHandler } from './application/queries/user-active-admin-ids-internal/user-active-admin-ids-internal.query.handler';

const commandHandlers = [
  UserUpdateMeCommandHandler,
  UserChangePasswordCommandHandler,
  UserUpdateAdminCommandHandler,
  UserLockCommandHandler,
  UserUnlockCommandHandler,
  UserDeleteCommandHandler,
];

const queryHandlers = [
  UserContactsListQueryHandler,
  UserActiveAdminIdsInternalQueryHandler,
  UserLockPeriodGetInternalQueryHandler,
  UserGetMeQueryHandler,
  UserListAdminQueryHandler,
  UserStatsQueryHandler,
  UserGetDetailAdminQueryHandler,
  UserLookupInternalQueryHandler,
  UserDirectoryListQueryHandler,
];

@Module({
  imports: [
    CqrsModule,
    TypeOrmModule.forFeature([UserEntity, UserLockPeriodTypeormEntity]),
    LandlordProfilesModule,
    OutboxModule,
  ],
  controllers: [
    UserController,
    // Must precede UserAdminController: `users/directory` vs `users/:userId`.
    UserDirectoryController,
    UserContactsController,
    UserAdminController,
    UserInternalController,
  ],
  providers: [
    {
      provide: USERS_DI_TOKEN.CONTACT_RELATIONS,
      useClass: ChatContactRelationsAdapter,
    },
    {
      provide: USERS_DI_TOKEN.CONTACTS_QUERY,
      useClass: UserContactsQueryService,
    },
    {
      provide: USERS_DI_TOKEN.LOCK_PERIOD_QUERY,
      useExisting: USERS_DI_TOKEN.REPOSITORY,
    },
    {
      provide: USERS_DI_TOKEN.REPOSITORY,
      useClass: UserRepository,
    },
    {
      provide: USERS_DI_TOKEN.QUERY_SERVICE,
      useClass: UserQueryService,
    },
    {
      provide: USERS_DI_TOKEN.PASSWORD_HASHER,
      useClass: BcryptPasswordHasher,
    },
    {
      provide: USERS_DI_TOKEN.TENANCY_USER_STATS,
      useClass: TenancyUserStatsService,
    },
    ...commandHandlers,
    ...queryHandlers,
  ],
  exports: [
    USERS_DI_TOKEN.REPOSITORY,
    USERS_DI_TOKEN.QUERY_SERVICE,
    USERS_DI_TOKEN.PASSWORD_HASHER,
    TypeOrmModule,
  ],
})
export class UsersModule {}
