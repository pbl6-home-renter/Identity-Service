import { ApiProperty } from '@nestjs/swagger';

import { Uuid } from 'shared/domain/value-objects/uuid.vo';

import { CurrentUserProfileResult } from '../../../application/results/current-user-profile.result';

export class UserUpdateMeResponseDto {
  @ApiProperty({
    format: 'uuid',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  id: Uuid;
  @ApiProperty() name: string;
  @ApiProperty({ minLength: 10, maxLength: 10, pattern: '^0[0-9]{9}$' })
  phone: string;
  static fromResult(result: CurrentUserProfileResult): UserUpdateMeResponseDto {
    return {
      id: result.user.id,
      name: result.user.name,
      phone: result.user.phone.value,
    };
  }
}
