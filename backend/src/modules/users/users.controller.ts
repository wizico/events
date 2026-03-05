import {
    Controller,
    Get,
    Post,
    Delete,
    Body,
    Param,
    Inject,
    UseGuards,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';
import { CreateUserDto } from './dto/create-user.dto';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('organizer', 'admin')
export class UsersController {
    constructor(@Inject(UsersService) private readonly usersService: UsersService) { }

    /**
     * POST /users — Create a new user (scanner, etc.)
     * organizerId is auto-set from JWT context.
     */
    @Post()
    create(
        @CurrentUser() user: JwtPayload,
        @Body() dto: CreateUserDto,
    ) {
        return this.usersService.create(user.organizerId, dto);
    }

    /**
     * GET /users — List users for the organizer.
     * Admin sees all users; organizer sees their own.
     */
    @Get()
    findAll(@CurrentUser() user: JwtPayload) {
        return this.usersService.findAll(user.organizerId, user.role);
    }

    /**
     * DELETE /users/:id — Soft-deactivate a user (isActive: false).
     */
    @Delete(':id')
    @HttpCode(HttpStatus.OK)
    deactivate(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.usersService.deactivate(id, user.organizerId, user.role);
    }
}
