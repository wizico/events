import { Controller, Post, Body } from '@nestjs/common';
import { VerifyService } from './verify.service';

@Controller('verify')
export class VerifyController {
    constructor(private readonly verifyService: VerifyService) { }

    @Post()
    verify(@Body() body: { payload: string; gateId: string }) {
        // TODO: Atomic verify + mark-used
        return { result: 'placeholder', payload: body.payload };
    }

    @Post('dry-run')
    dryRun(@Body() body: { payload: string; gateId: string }) {
        // TODO: Verify without state change
        return { result: 'placeholder', dryRun: true };
    }
}
