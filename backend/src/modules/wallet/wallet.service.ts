import {
    Injectable,
    Inject,
    Logger,
    NotFoundException,
    ConflictException,
    InternalServerErrorException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { randomBytes } from 'crypto';

/** QR payload TTL in seconds */
const QR_TTL_SECONDS = 300; // 5 minutes

@Injectable()
export class WalletService {
    private readonly logger = new Logger(WalletService.name);
    private gateKeypair?: nacl.SignKeyPair;

    constructor(
        @Inject(PrismaService) private readonly prisma: PrismaService,
        @Inject(ConfigService) private readonly configService: ConfigService,
    ) {
        const gateKey = this.configService.get<string>('GATE_AUTHORITY_PRIVATE_KEY', '');
        if (gateKey) {
            this.gateKeypair = nacl.sign.keyPair.fromSecretKey(bs58.decode(gateKey));
        }
    }

    /**
     * Get full ticket details for an attendee.
     * No organizer check — scoped to ticketId from JWT.
     */
    async getTicket(ticketId: string) {
        const ticket = await this.prisma.ticket.findUnique({
            where: { id: ticketId },
            include: {
                event: {
                    select: {
                        id: true,
                        title: true,
                        venue: true,
                        startAt: true,
                        endAt: true,
                        status: true,
                        imageUrl: true,
                    },
                },
                ticketType: {
                    select: {
                        id: true,
                        name: true,
                        description: true,
                        maxEntries: true,
                        transferable: true,
                        priceSol: true,
                        priceFiat: true,
                        currency: true,
                    },
                },
            },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        return ticket;
    }

    /**
     * Generate a signed QR payload for an attendee's ticket.
     * Same logic as TicketsService.generateQr but without organizer check.
     */
    async generateQr(ticketId: string) {
        const ticket = await this.prisma.ticket.findUnique({
            where: { id: ticketId },
            include: { event: true },
        });

        if (!ticket) {
            throw new NotFoundException('Ticket not found');
        }

        if (ticket.status !== 'active') {
            throw new ConflictException(
                `Cannot generate QR for ticket with status "${ticket.status}"`,
            );
        }

        if (!this.gateKeypair) {
            throw new InternalServerErrorException(
                'GATE_AUTHORITY_PRIVATE_KEY is not configured',
            );
        }

        // Build payload
        const now = Math.floor(Date.now() / 1000);
        const payload = {
            v: 1 as const,
            eid: ticket.eventId,
            tid: ticket.id,
            mint: ticket.mintAddress,
            wal: ticket.ownerWallet,
            exp: now + QR_TTL_SECONDS,
            non: randomBytes(12).toString('hex'),
        };

        // Sign with gate authority
        const message = Buffer.from(JSON.stringify(payload));
        const signature = nacl.sign.detached(message, this.gateKeypair.secretKey);

        const signedPayload = {
            ...payload,
            sig: bs58.encode(signature),
        };

        const qrPayload = Buffer.from(JSON.stringify(signedPayload)).toString('base64');

        return {
            qrPayload,
            expiresAt: new Date((now + QR_TTL_SECONDS) * 1000).toISOString(),
            refreshAfter: new Date((now + QR_TTL_SECONDS - 60) * 1000).toISOString(),
        };
    }
}
