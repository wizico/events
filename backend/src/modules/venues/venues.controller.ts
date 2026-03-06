import {
    Controller,
    Get,
    Post,
    Put,
    Param,
    Body,
    Query,
    UseGuards,
    ParseUUIDPipe,
    Header,
    Inject,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { VenuesService } from './venues.service';
import { CreateVenueDto, UpdateVenueDto, LockSeatDto, UnlockSeatDto } from './dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller()
export class VenuesController {
    constructor(
        @Inject(VenuesService) private readonly venuesService: VenuesService,
    ) { }

    // ──────────────────────────────────────────────────────────
    // ADMIN ROUTES (JWT required)
    // ──────────────────────────────────────────────────────────

    @Get('admin/venues')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    findAll() {
        return this.venuesService.findAll();
    }

    @Get('admin/venues/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    findOne(
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.venuesService.findOne(id);
    }

    @Post('admin/venues')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    create(
        @CurrentUser() user: JwtPayload,
        @Body() dto: CreateVenueDto,
    ) {
        return this.venuesService.create(user.organizerId, dto);
    }

    @Put('admin/venues/:id')
    @UseGuards(JwtAuthGuard, RolesGuard)
    @Roles('admin')
    update(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UpdateVenueDto,
    ) {
        return this.venuesService.update(id, dto);
    }

    // ──────────────────────────────────────────────────────────
    // PUBLIC ROUTES
    // ──────────────────────────────────────────────────────────

    @Get('venues/:id/layout')
    @Header('Cache-Control', 'public, max-age=300')
    getLayout(@Param('id', ParseUUIDPipe) id: string) {
        return this.venuesService.getLayout(id);
    }

    @Get('venues/:id/seats/availability')
    @Header('Cache-Control', 'no-store')
    getAvailability(
        @Param('id', ParseUUIDPipe) id: string,
        @Query('eventId', ParseUUIDPipe) eventId: string,
    ) {
        return this.venuesService.getAvailability(id, eventId);
    }

    @Post('venues/:id/seats/lock')
    @UseGuards(ThrottlerGuard)
    lockSeat(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: LockSeatDto,
    ) {
        return this.venuesService.lockSeat(id, dto.eventId, dto.seatId, dto.sessionId);
    }

    @Post('venues/:id/seats/unlock')
    @UseGuards(ThrottlerGuard)
    unlockSeat(
        @Param('id', ParseUUIDPipe) id: string,
        @Body() dto: UnlockSeatDto,
    ) {
        return this.venuesService.unlockSeat(id, dto.eventId, dto.seatId, dto.sessionId);
    }
}
