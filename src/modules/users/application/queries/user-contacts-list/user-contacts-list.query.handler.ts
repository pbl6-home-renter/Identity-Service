import { Inject } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { USERS_DI_TOKEN } from '../../../users.di-token';
import { ChatContactRelationsPort } from '../../ports/chat-contact-relations.port';
import { UserContactsQueryPort } from '../../ports/user-contacts-query.port';
import { UserContactsListQuery } from './user-contacts-list.query';

@QueryHandler(UserContactsListQuery)
export class UserContactsListQueryHandler implements IQueryHandler<UserContactsListQuery> {
  constructor(
    @Inject(USERS_DI_TOKEN.CONTACT_RELATIONS)
    private readonly relations: ChatContactRelationsPort,
    @Inject(USERS_DI_TOKEN.CONTACTS_QUERY)
    private readonly contacts: UserContactsQueryPort,
  ) {}

  async execute(query: UserContactsListQuery) {
    const relatedUserIds = await this.relations.findRelatedUserIds(
      query.callerUserId,
    );
    return this.contacts.findPage({ ...query, relatedUserIds });
  }
}
