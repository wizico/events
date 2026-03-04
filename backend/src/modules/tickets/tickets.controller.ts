import { Controller, Get, Post, Param, Body } from '@nestjs/common';
import { TicketsService } from './tickets.service';

@Controller('tickets')
export class TicketsController {
    constructor(private readonly ticketsService: TicketsService) { }

    @Post('mint')
    mint(@Body() body: Record<string, unknown>) {
        // TODO: Mint NFT ticket
        return { id: 'placeholder', ...body };
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return { id };
    }

    @Get('by-mint/:mintAddress')
    findByMint(@Param('mintAddress') mintAddress: string) {
        return { mintAddress };
    }

    @Get('my')
    findMy() {
        // TODO: Get tickets for current user (by JWT)
        return { data: [] };
    }

    @Post(':id/revoke')
    revoke(@Param('id') id: string) {
        return { id, status: 'revoked' };
    }

    @Get(':id/qr')
    getQr(@Param('id') id: string) {
        // TODO: Generate signed QR payload
        return { id, qrPayload: 'placeholder' };
    }
}
