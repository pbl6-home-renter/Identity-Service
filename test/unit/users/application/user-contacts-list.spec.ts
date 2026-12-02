import { ChatContactRelationsAdapter } from 'modules/users/infrastructure/services/chat-contact-relations.adapter';
import { UserContactsListQueryHandler } from 'modules/users/application/queries/user-contacts-list/user-contacts-list.query.handler';
import { UserContactsListQuery } from 'modules/users/application/queries/user-contacts-list/user-contacts-list.query';
import { PeerService } from 'shared/application/http/peer-service.enum';
import { generateUuid } from 'shared/domain/value-objects/uuid.vo';

const caller = generateUuid(),
  chat = generateUuid(),
  rental = generateUuid(),
  match = generateUuid();

describe('Chat contacts orchestration', () => {
  it('reads both peers in bulk, combines chat/rental/matching IDs and removes duplicates and caller', async () => {
    const get = jest
      .fn()
      .mockResolvedValueOnce([chat, caller, chat.toUpperCase()])
      .mockResolvedValueOnce([rental, match, chat]);
    const relations = new ChatContactRelationsAdapter({ get } as never);
    const findPage = jest.fn().mockResolvedValue({ data: [], pagination: {} });
    const handler = new UserContactsListQueryHandler(relations, { findPage });
    await handler.execute(new UserContactsListQuery(caller, null, 1, 20));
    expect(get.mock.calls).toEqual([
      [PeerService.COMMUNITY, `/internal/chat-contacts/users/${caller}`],
      [PeerService.TENANCY, `/internal/chat-contacts/users/${caller}`],
    ]);
    expect(findPage).toHaveBeenCalledWith({
      callerUserId: caller,
      relatedUserIds: [chat, rental, match],
      searchKeyword: null,
      pageNo: 1,
      pageSize: 20,
    });
  });

  it.each([PeerService.COMMUNITY, PeerService.TENANCY])(
    'propagates %s failure even during global search',
    async (failedPeer) => {
      const failure = new Error('peer unavailable');
      const get = jest.fn(async (service: PeerService) => {
        if (service === failedPeer) throw failure;
        return [];
      });
      const findPage = jest.fn();
      const handler = new UserContactsListQueryHandler(
        new ChatContactRelationsAdapter({ get } as never),
        { findPage },
      );
      await expect(
        handler.execute(
          new UserContactsListQuery(caller, 'someone@example.test', 2, 10),
        ),
      ).rejects.toBe(failure);
      expect(findPage).not.toHaveBeenCalled();
    },
  );

  it('does not truncate a large relationship set at a directory page boundary', async () => {
    const ids = Array.from({ length: 1200 }, () => generateUuid());
    const adapter = new ChatContactRelationsAdapter({
      get: jest.fn().mockResolvedValue(ids),
    });
    expect(await adapter.findRelatedUserIds(caller)).toEqual(ids);
  });
});
