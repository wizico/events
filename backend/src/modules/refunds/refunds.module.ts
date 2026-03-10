import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AuthModule } from '../auth/auth.module';
import { VenuesModule } from '../venues/venues.module';
import { RefundsController } from './refunds.controller';
import { RefundsService } from './refunds.service';
import { RefundQueueService } from './refund-queue.service';
import { RefundProcessor } from './refund.processor';
import { SolPayGateway } from '../payments/gateways/sol.gateway';
import { KaspiGateway } from '../payments/gateways/kaspi.gateway';
import { StripeGateway } from '../payments/gateways/stripe.gateway';
import { CloudPaymentsGateway } from '../payments/gateways/cloudpayments.gateway';

@Module({
    imports: [
        AuthModule,
        VenuesModule,
        BullModule.registerQueue({ name: 'refund' }),
    ],
    controllers: [RefundsController],
    providers: [
        RefundsService,
        RefundQueueService,
        RefundProcessor,
        SolPayGateway,
        KaspiGateway,
        StripeGateway,
        CloudPaymentsGateway,
        {
            provide: 'PAYMENT_GATEWAYS',
            inject: [SolPayGateway, KaspiGateway, StripeGateway, CloudPaymentsGateway],
            useFactory: (
                sol: SolPayGateway,
                kaspi: KaspiGateway,
                stripe: StripeGateway,
                cloudpayments: CloudPaymentsGateway,
            ) => [sol, kaspi, stripe, cloudpayments],
        },
    ],
    exports: [RefundsService],
})
export class RefundsModule { }
