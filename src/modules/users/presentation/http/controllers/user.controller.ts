import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Put,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { AuthenticatedUser } from 'shared/application/auth/authenticated-user';
import {
  AllowLocked,
  Roles,
} from 'shared/presentation/decorators/auth/access-control.decorators';
import { CurrentUser } from 'shared/presentation/decorators/auth/current-user.decorator';
import { ResponseCode } from 'shared/presentation/decorators/response-code.decorator';
import { ApiSuccessResponse } from 'shared/presentation/decorators/api-success-response.decorator';
import { UserRole } from 'shared/domain/enums/user-role.enum';

import { UserChangePasswordCommand } from '../../../application/commands/user-change-password/user-change-password.command';
import { UserUpdateMeCommand } from '../../../application/commands/user-update-me/user-update-me.command';
import { UserGetMeQuery } from '../../../application/queries/user-get-me/user-get-me.query';
import { UserResponseCodeConstant } from '../constants/user-response-code.constant';
import { UserChangePasswordRequestDto } from '../requests/user-change-password.request.dto';
import { UserUpdateMeRequestDto } from '../requests/user-update-me.request.dto';
import { UserGetMeResponseDto } from '../responses/user-get-me.response.dto';
import { UserUpdateMeResponseDto } from '../responses/user-update-me.response.dto';

@ApiTags('User')
@ApiBearerAuth()
@Controller()
@Roles(UserRole.LANDLORD, UserRole.TENANT, UserRole.ADMIN)
export class UserController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get('me')
  @AllowLocked()
  @HttpCode(HttpStatus.OK)
  @ResponseCode(UserResponseCodeConstant.CURRENT_USER_PROFILE_FETCHED)
  @ApiOperation({ operationId: 'getCurrentUser', summary: 'Get current user' })
  @ApiSuccessResponse({
    status: 200,
    code: UserResponseCodeConstant.CURRENT_USER_PROFILE_FETCHED,
    dataDto: UserGetMeResponseDto,
  })
  async getMe(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<UserGetMeResponseDto> {
    return UserGetMeResponseDto.fromResult(
      await this.queryBus.execute(UserGetMeQuery.create(user.id)),
    );
  }

  @Patch('me')
  @ApiResponse({ status: 409, description: 'DUPLICATE_PHONE' })
  @ApiResponse({
    status: 422,
    description: 'VALIDATION_FAILED (including removed payoutAccount field)',
  })
  @HttpCode(HttpStatus.OK)
  @ResponseCode(UserResponseCodeConstant.CURRENT_USER_PROFILE_UPDATED)
  @ApiOperation({
    operationId: 'updateCurrentUser',
    summary: 'Update current user',
  })
  @ApiSuccessResponse({
    status: 200,
    code: UserResponseCodeConstant.CURRENT_USER_PROFILE_UPDATED,
    dataDto: UserUpdateMeResponseDto,
  })
  async updateMe(
    @CurrentUser() user: AuthenticatedUser,
    @Body() request: UserUpdateMeRequestDto,
  ): Promise<UserUpdateMeResponseDto> {
    return UserUpdateMeResponseDto.fromResult(
      await this.commandBus.execute(
        UserUpdateMeCommand.create(user.id, request),
      ),
    );
  }

  @Put('me/password')
  @ApiResponse({
    status: 401,
    description: 'UNAUTHORIZED or USER_CHANGE_PASSWORD_INVALID_CURRENT',
  })
  @ApiResponse({
    status: 422,
    description:
      'Invalid password fields, USER_CHANGE_PASSWORD_MISMATCH, or WEAK_PASSWORD',
  })
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'changeCurrentUserPassword',
    summary: 'Change password',
  })
  @ApiResponse({
    status: 204,
    description: 'Password changed; all refresh tokens revoked',
  })
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() request: UserChangePasswordRequestDto,
  ): Promise<void> {
    await this.commandBus.execute(
      UserChangePasswordCommand.create(user.id, request),
    );
  }
}
