import 'reflect-metadata';
import assert from 'node:assert/strict';
import { Test } from '@nestjs/testing';
import { CqrsModule, QueryBus } from '@nestjs/cqrs';
import { Reflector } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { UserContactsController } from 'modules/users/presentation/http/controllers/user-contacts.controller';
import { UserDirectoryController } from 'modules/users/presentation/http/controllers/user-directory.controller';
import { UserContactsListQueryHandler } from 'modules/users/application/queries/user-contacts-list/user-contacts-list.query.handler';
import { UserDirectoryListQueryHandler } from 'modules/users/application/queries/user-directory-list/user-directory-list.query.handler';
import { USERS_DI_TOKEN } from 'modules/users/users.di-token';
import { MediaUserAvatarLookupQuery } from 'modules/media/application/queries/media-user-avatar-lookup/media-user-avatar-lookup.query';
import { PeerServiceUnavailableException } from 'shared/application/http/peer-service.exception';
import { PeerService } from 'shared/application/http/peer-service.enum';
import { JwtAuthGuard } from 'shared/presentation/guards/jwt-auth.guard';
import { RolesGuard } from 'shared/presentation/guards/roles.guard';
import { ActiveUserGuard } from 'shared/presentation/guards/active-user.guard';
import { AccessTokenVerifier } from 'shared/infrastructure/security/access-token-verifier.service';
import { ResponseTransformInterceptor } from 'shared/presentation/http/interceptors/response-transform.interceptor';
import { LoggingExceptionFilter } from 'shared/presentation/http/filters/error-handling-exception.filter';
import { AppValidationPipe } from 'shared/presentation/http/pipes/app-validation.pipe';
import { UserRole } from 'shared/domain/enums/user-role.enum';
import { UserStatus } from 'shared/domain/enums/user-status.enum';
import { generateUuid } from 'shared/domain/value-objects/uuid.vo';

async function main() {
  const caller = generateUuid(),
    contact = generateUuid();
  let peerFails = false,
    contactReads = 0;
  const pagination = {
    type: 'offset',
    pageNo: 1,
    pageSize: 20,
    totalItems: 1,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  };
  const page = { data: [{ id: contact, name: 'Contact' }], pagination };
  const mod = await Test.createTestingModule({
    imports: [CqrsModule.forRoot()],
    controllers: [UserContactsController, UserDirectoryController],
    providers: [
      UserContactsListQueryHandler,
      UserDirectoryListQueryHandler,
      {
        provide: USERS_DI_TOKEN.CONTACT_RELATIONS,
        useValue: {
          findRelatedUserIds: async () => {
            if (peerFails)
              throw new PeerServiceUnavailableException(
                PeerService.COMMUNITY,
                'test',
              );
            return [contact];
          },
        },
      },
      {
        provide: USERS_DI_TOKEN.CONTACTS_QUERY,
        useValue: {
          findPage: async (search: { searchKeyword: string | null }) => {
            contactReads++;
            assert.equal(search.searchKeyword, null);
            return page;
          },
        },
      },
      {
        provide: USERS_DI_TOKEN.QUERY_SERVICE,
        useValue: { findDirectoryUsers: async () => page },
      },
    ],
  }).compile();
  const app = mod.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  const bus = mod.get(QueryBus),
    originalExecute = bus.execute.bind(bus);
  bus.execute = (query) =>
    query instanceof MediaUserAvatarLookupQuery
      ? Promise.resolve(new Map())
      : originalExecute(query);
  const reflector = new Reflector();
  const verifier = {
    verify: async (token: string) => ({
      id: caller,
      role:
        token === 'admin'
          ? UserRole.ADMIN
          : token === 'landlord'
            ? UserRole.LANDLORD
            : UserRole.TENANT,
      status: token === 'locked' ? UserStatus.LOCKED : UserStatus.ACTIVE,
    }),
  };
  app.useGlobalGuards(
    new JwtAuthGuard(reflector, verifier as AccessTokenVerifier),
    new RolesGuard(reflector),
    new ActiveUserGuard(reflector),
  );
  app.useGlobalPipes(new AppValidationPipe());
  app.useGlobalInterceptors(new ResponseTransformInterceptor(reflector));
  app.useGlobalFilters(new LoggingExceptionFilter());
  app.set('query parser', 'extended');
  app.setGlobalPrefix('api/v1');
  try {
    await app.listen(0, '127.0.0.1');
    const base = `${await app.getUrl()}/api/v1/users`;
    for (const [token, status, code] of [
      [null, 401, 'UNAUTHORIZED'],
      ['admin', 403, 'FORBIDDEN'],
      ['locked', 403, 'ACCOUNT_LOCKED'],
    ] as const) {
      const response = await fetch(`${base}/contacts`, {
        headers: token ? { authorization: `Bearer ${token}` } : {},
      });
      assert.equal(response.status, status);
      assert.deepEqual(await response.json(), { statusCode: status, code });
    }
    assert.equal(contactReads, 0);
    const headers = { authorization: 'Bearer tenant' };
    for (const query of [
      'pageSize=101',
      'pageNo=0',
      'pageSize=1.2',
      'q=' + 'x'.repeat(101),
      'sort=name',
      'q[a]=x',
    ]) {
      assert.equal(
        (await fetch(`${base}/contacts?${query}`, { headers })).status,
        422,
        query,
      );
    }
    assert.equal(contactReads, 0);
    for (const token of ['tenant', 'landlord']) {
      const response = await fetch(`${base}/contacts?q=%20%20`, {
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), {
        statusCode: 200,
        code: 'USER_CONTACTS_FETCHED',
        data: [{ id: contact, name: 'Contact', avatarUrl: null }],
        pagination,
      });
    }
    peerFails = true;
    const failed = await fetch(`${base}/contacts?q=outside`, { headers });
    assert.equal(failed.status, 503);
    assert.deepEqual(await failed.json(), {
      statusCode: 503,
      code: 'SERVICE_UNAVAILABLE',
    });
    const directory = await fetch(`${base}/directory`, { headers });
    assert.equal(directory.status, 200);
    assert.equal((await directory.json()).code, 'USER_DIRECTORY_FETCHED');
    process.stdout.write(
      'Contacts HTTP passed: guards, validation, envelope, peer failure, unchanged directory\n',
    );
  } finally {
    await app.close();
  }
}
void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
