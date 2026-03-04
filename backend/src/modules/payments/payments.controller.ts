import { Controller, Get, Post, Param, Body, Inject } from '@nestjs/common';
import { PaymentsService } from './payments.service';

@Controller()
export class PaymentsController {
    constructor(@Inject(PaymentsService) private readonly paymentsService: PaymentsService) { }

    @Post('orders/:orderId/confirm-sol')
    confirmSol(
        @Param('orderId') orderId: string,
        @Body() body: { txSignature: string },
    ) {
        return { orderId, ...body };
    }

    @Get('orders/:orderId')
    getOrder(@Param('orderId') orderId: string) {
        return { id: orderId };
    }

    @Post('orders/:orderId/cancel')
    cancelOrder(@Param('orderId') orderId: string) {
        return { id: orderId, status: 'cancelled' };
    }

    @Post('webhooks/kaspi')
    kaspiWebhook(@Body() body: Record<string, unknown>) {
        return { received: true };
    }

    @Post('webhooks/stripe')
    stripeWebhook(@Body() body: Record<string, unknown>) {
        return { received: true };
    }

    @Post('webhooks/cloudpayments')
    cloudpaymentsWebhook(@Body() body: Record<string, unknown>) {
        return { received: true };
    }
}
