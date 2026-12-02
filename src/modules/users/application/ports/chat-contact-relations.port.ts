import { Uuid } from 'shared/domain/value-objects/uuid.vo';

export interface ChatContactRelationsPort {
  findRelatedUserIds(userId: Uuid): Promise<Uuid[]>;
}
