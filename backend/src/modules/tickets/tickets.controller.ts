import {
    Controller,
    Get,
    Post,
    Param,
    Body,
    Inject,
    UseGuards,
    ParseUUIDPipe,
    HttpCode,
    HttpStatus,
} from '@nestjs/common';
import { TicketsService } from './tickets.service';
import { MintTicketDto } from './dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller('tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TicketsController {
    constructor(@Inject(TicketsService) private readonly ticketsService: TicketsService) { }

    /**
     * POST /tickets/mint — Mint an NFT ticket.
     * Creates a Metaplex NFT with metadata.
     * If recipient has no wallet → creates custodial wallet.
     */
    @Post('mint')
    @Roles('organizer', 'admin')
    mint(
        @CurrentUser() user: JwtPayload,
        @Body() dto: MintTicketDto,
    ) {
        return this.ticketsService.mint(user.organizerId, dto);
    }

    /**
     * GET /tickets/:id — Get ticket details.
     * Verifies organizer ownership (IDOR-safe).
     */
    @Get(':id')
    findOne(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.ticketsService.findOne(id, user.organizerId);
    }

    /**
     * GET /tickets/:id/qr — Generate signed QR payload.
     * Ed25519 signature, nonce + 5min expiration.
     */
    @Get(':id/qr')
    getQr(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.ticketsService.generateQr(id, user.organizerId);
    }

    /**
     * POST /tickets/:id/revoke — Revoke a ticket (organizer only).
     */
    @Post(':id/revoke')
    @HttpCode(HttpStatus.OK)
    @Roles('organizer', 'admin')
    revoke(
        @CurrentUser() user: JwtPayload,
        @Param('id', ParseUUIDPipe) id: string,
    ) {
        return this.ticketsService.revoke(id, user.organizerId);
    }
}
