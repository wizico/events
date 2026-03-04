import { Injectable, Inject, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class PaymentsService {
    private readonly logger = new Logger(PaymentsService.name);

    constructor(@Inject(PrismaService) private readonly prisma: PrismaService) { }

    // TODO: Implement payment orchestration
    // POST /orders/:orderId/confirm-sol — verify SOL TX on-chain
    // GET /orders/:orderId — order status
    // POST /orders/:orderId/cancel — cancel order
    // POST /webhooks/kaspi — Kaspi payment callback
    // POST /webhooks/stripe — Stripe webhook
    // POST /webhooks/cloudpayments — CloudPayments callback
}
