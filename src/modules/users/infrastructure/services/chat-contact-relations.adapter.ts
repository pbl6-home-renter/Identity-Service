import { Inject, Injectable } from '@nestjs/common';
import { INTERNAL_HTTP_DI_TOKEN } from 'shared/application/di-tokens';
import { PeerService } from 'shared/application/http/peer-service.enum';
import { IInternalHttpClient } from 'shared/application/ports/internal-http-client.port';
import { Uuid } from 'shared/domain/value-objects/uuid.vo';
import { ChatContactRelationsPort } from '../../application/ports/chat-contact-relations.port';
import { CHAT_CONTACT_ROUTES } from '../constants/chat-contact-routes.constant';

@Injectable()
export class ChatContactRelationsAdapter implements ChatContactRelationsPort {
  constructor(
    @Inject(INTERNAL_HTTP_DI_TOKEN.CLIENT)
    private readonly client: IInternalHttpClient,
  ) {}

  async findRelatedUserIds(userId: Uuid): Promise<Uuid[]> {
    const sources = await Promise.all([
      this.client.get<Uuid[]>(
        PeerService.COMMUNITY,
        CHAT_CONTACT_ROUTES.USER_RELATIONS(userId),
      ),
      this.client.get<Uuid[]>(
        PeerService.TENANCY,
        CHAT_CONTACT_ROUTES.USER_RELATIONS(userId),
      ),
    ]);
    return [
      ...new Set(sources.flat().map((id) => id.toLowerCase() as Uuid)),
    ].filter((id) => id !== userId.toLowerCase());
  }
}
