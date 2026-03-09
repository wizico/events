import { Module } from '@nestjs/common';
import { VenuesModule } from '../venues/venues.module';
import { RefundsController } from './refunds.controller';
import { RefundsService } from './refunds.service';
import { SolPayGateway } from '../payments/gateways/sol.gateway';
import { KaspiGateway } from '../payments/gateways/kaspi.gateway';
import { StripeGateway } from '../payments/gateways/stripe.gateway';
import { CloudPaymentsGateway } from '../payments/gateways/cloudpayments.gateway';

@Module({
    imports: [
        VenuesModule,
    ],
    controllers: [RefundsController],
    providers: [
        RefundsService,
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
