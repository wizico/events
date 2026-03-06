import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { MintQueueModule } from '../mint-queue/mint-queue.module';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { SolPayGateway } from './gateways/sol.gateway';
import { KaspiGateway } from './gateways/kaspi.gateway';
import { StripeGateway } from './gateways/stripe.gateway';
import { CloudPaymentsGateway } from './gateways/cloudpayments.gateway';

@Module({
    imports: [
        OrdersModule,
        MintQueueModule,
    ],
    controllers: [PaymentsController],
    providers: [
        PaymentsService,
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
    exports: [PaymentsService],
})
export class PaymentsModule { }
