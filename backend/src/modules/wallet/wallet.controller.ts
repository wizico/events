import { Controller, Get, Inject, UseGuards } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
    constructor(@Inject(WalletService) private readonly walletService: WalletService) { }

    /**
     * GET /wallet/ticket — Get attendee's ticket details.
     * Requires JWT with ticketId (attendee role).
     */
    @Get('ticket')
    getTicket(@CurrentUser() user: JwtPayload) {
        if (!user.ticketId) {
            throw new Error('Access denied: no ticket associated with this token');
        }
        return this.walletService.getTicket(user.ticketId);
    }

    /**
     * GET /wallet/ticket/qr — Generate QR for attendee's ticket.
     * Requires JWT with ticketId (attendee role).
     */
    @Get('ticket/qr')
    getQr(@CurrentUser() user: JwtPayload) {
        if (!user.ticketId) {
            throw new Error('Access denied: no ticket associated with this token');
        }
        return this.walletService.generateQr(user.ticketId);
    }
}
