import { Module } from '@nestjs/common';
import { OrdersModule } from '../orders/orders.module';
import { TicketsModule } from '../tickets/tickets.module';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import {
    KaspiStubGateway,
    StripeStubGateway,
    CloudPaymentsStubGateway,
} from './gateways/stub.gateway';

@Module({
    imports: [
        OrdersModule,
        TicketsModule,
    ],
    controllers: [PaymentsController],
    providers: [
        PaymentsService,
        KaspiStubGateway,
        StripeStubGateway,
        CloudPaymentsStubGateway,
        {
            provide: 'PAYMENT_GATEWAYS',
            inject: [KaspiStubGateway, StripeStubGateway, CloudPaymentsStubGateway],
            useFactory: (
                kaspi: KaspiStubGateway,
                stripe: StripeStubGateway,
                cloudpayments: CloudPaymentsStubGateway,
            ) => [kaspi, stripe, cloudpayments],
        },
    ],
    exports: [PaymentsService],
})
export class PaymentsModule { }
