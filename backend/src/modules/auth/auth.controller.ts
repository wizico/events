import { Controller, Get, Post, Query, Body } from '@nestjs/common';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Get('nonce')
    getNonce(@Query('wallet') wallet: string) {
        // TODO: Generate and return nonce for wallet signature
        return { nonce: `Sign this message to authenticate: placeholder`, wallet };
    }

    @Post('login')
    login(
        @Body() body: { wallet: string; signature: string; nonce: string },
    ) {
        // TODO: Verify signature, upsert organizer, return JWT
        return { accessToken: 'placeholder', wallet: body.wallet };
    }
}
