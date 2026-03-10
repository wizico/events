import { Controller, Get, Param, Inject, UseGuards, ForbiddenException, ParseUUIDPipe } from '@nestjs/common';
import { WalletService } from './wallet.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/interfaces/jwt-payload.interface';

@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
    constructor(@Inject(WalletService) private readonly walletService: WalletService) { }

    /**
     * GET /wallet/ticket — Legacy: Get attendee's ticket via ticketId in JWT.
     * @deprecated Use GET /wallet/tickets/:id instead.
     */
    @Get('ticket')
    getTicket(@CurrentUser() user: JwtPayload) {
        if (!user.ticketId) {
            throw new ForbiddenException('Access denied: no ticket associated with this token');
        }
        return this.walletService.getTicket(user.ticketId);
    }

    /**
     * GET /wallet/ticket/qr — Legacy: Generate QR via ticketId in JWT.
     * @deprecated Use GET /wallet/tickets/:id/qr instead.
     */
    @Get('ticket/qr')
    getQr(@CurrentUser() user: JwtPayload) {
        if (!user.ticketId) {
            throw new ForbiddenException('Access denied: no ticket associated with this token');
        }
        return this.walletService.generateQr(user.ticketId);
    }

    // ─── Buyer Personal Cabinet ──────────────────────────────────

    /**
     * GET /wallet/tickets — Get all buyer's tickets.
     * Requires JWT with role=buyer and email.
     */
    @Get('tickets')
    getTickets(@CurrentUser() user: JwtPayload) {
        if (user.role !== 'buyer' || !user.email) {
            throw new ForbiddenException('Access denied: buyer session required');
        }
        return this.walletService.getTicketsByEmail(user.email);
    }

    /**
     * GET /wallet/tickets/:id — Get a specific ticket detail.
     * Verifies buyer owns the ticket via email.
     */
    @Get('tickets/:id')
    async getTicketById(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser() user: JwtPayload,
    ) {
        if (user.role !== 'buyer' || !user.email) {
            throw new ForbiddenException('Access denied: buyer session required');
        }
        return this.walletService.getTicketByIdForBuyer(id, user.email);
    }

    /**
     * GET /wallet/tickets/:id/qr — Generate QR for a specific ticket.
     * Verifies buyer owns the ticket via email.
     */
    @Get('tickets/:id/qr')
    async getQrById(
        @Param('id', ParseUUIDPipe) id: string,
        @CurrentUser() user: JwtPayload,
    ) {
        if (user.role !== 'buyer' || !user.email) {
            throw new ForbiddenException('Access denied: buyer session required');
        }
        // Lightweight ownership check (no full ticket data)
        await this.walletService.verifyTicketOwnership(id, user.email);
        return this.walletService.generateQr(id);
    }

    /**
     * GET /wallet/orders — Get all buyer's orders.
     * Requires JWT with role=buyer and email.
     */
    @Get('orders')
    getOrders(@CurrentUser() user: JwtPayload) {
        if (user.role !== 'buyer' || !user.email) {
            throw new ForbiddenException('Access denied: buyer session required');
        }
        return this.walletService.getOrdersByEmail(user.email);
    }
}
