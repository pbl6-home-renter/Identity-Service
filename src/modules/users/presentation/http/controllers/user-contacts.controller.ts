import { Controller, Get, HttpCode, HttpStatus, Query } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiExtraModels,
  getSchemaPath,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { AuthenticatedUser } from 'shared/application/auth/authenticated-user';
import { PaginatedResult } from 'shared/application/pagination/paginated-result';
import { UserRole } from 'shared/domain/enums/user-role.enum';
import { Uuid } from 'shared/domain/value-objects/uuid.vo';
import { Roles } from 'shared/presentation/decorators/auth/access-control.decorators';
import { CurrentUser } from 'shared/presentation/decorators/auth/current-user.decorator';
import { OffsetPaginationDto } from 'shared/presentation/pagination/offset-pagination.dto';
import { ResponseCode } from 'shared/presentation/decorators/response-code.decorator';
import { PaginatedResponseDto } from 'shared/presentation/pagination/paginated.response.dto';

import { MediaUserAvatarLookupQuery } from 'modules/media/application/queries/media-user-avatar-lookup/media-user-avatar-lookup.query';
import { UserAvatarUrlMap } from 'modules/media/application/queries/media-user-avatar-lookup/media-user-avatar-lookup.query.handler';

import { UserDirectoryEntryModel } from '../../../application/queries/models/user-directory-entry.model';
import { UserResponseCodeConstant } from '../constants/user-response-code.constant';
import { UserContactsListRequestDto } from '../requests/user-contacts-list.request.dto';
import { UserContactsListResponseDto } from '../responses/user-contacts-list.response.dto';

/**
 * Registered before UserAdminController so `users/contacts` is not matched
 * by the admin-only `users/:userId` route.
 */
@ApiTags('User')
@ApiBearerAuth()
@Controller('users')
@Roles(UserRole.LANDLORD, UserRole.TENANT)
export class UserContactsController {
  constructor(private readonly queryBus: QueryBus) {}

  @Get('contacts')
  @HttpCode(HttpStatus.OK)
  @ResponseCode(UserResponseCodeConstant.USER_CONTACTS_FETCHED)
  @ApiOperation({
    operationId: 'getUsersContacts',
    summary: 'List chat contacts or search active users by name/email',
  })
  @ApiExtraModels(UserContactsListResponseDto, OffsetPaginationDto)
  @ApiResponse({
    status: 200,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['statusCode', 'code', 'data', 'pagination'],
      properties: {
        statusCode: { type: 'integer', enum: [200] },
        code: {
          type: 'string',
          enum: [UserResponseCodeConstant.USER_CONTACTS_FETCHED],
        },
        data: {
          type: 'array',
          items: { $ref: getSchemaPath(UserContactsListResponseDto) },
        },
        pagination: { $ref: getSchemaPath(OffsetPaginationDto) },
      },
    },
  })
  @ApiResponse({ status: 401, description: 'UNAUTHORIZED' })
  @ApiResponse({
    status: 503,
    description: 'SERVICE_UNAVAILABLE or AUTH_UNAVAILABLE',
  })
  @ApiResponse({ status: 403, description: 'FORBIDDEN or ACCOUNT_LOCKED' })
  @ApiResponse({
    status: 422,
    description: 'VALIDATION_FAILED or UNEXPECTED_FIELD',
  })
  async search(
    @Query() query: UserContactsListRequestDto,
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<PaginatedResponseDto<UserContactsListResponseDto>> {
    const result: PaginatedResult<UserDirectoryEntryModel> =
      await this.queryBus.execute(
        UserContactsListRequestDto.toQuery(query, user.id),
      );
    const avatars = await this.lookupAvatars(
      result.data.map((entry) => entry.id),
    );
    return PaginatedResponseDto.create({
      data: result.data.map((entry) =>
        UserContactsListResponseDto.fromModel(
          entry,
          avatars.get(entry.id) ?? null,
        ),
      ),
      pagination: result.pagination,
    });
  }

  private lookupAvatars(userIds: readonly Uuid[]): Promise<UserAvatarUrlMap> {
    return this.queryBus.execute(MediaUserAvatarLookupQuery.create(userIds));
  }
}
