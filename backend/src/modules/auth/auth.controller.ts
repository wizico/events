import { Controller, Get, Post, Query, Body, HttpCode, HttpStatus, Inject } from '@nestjs/common';
import { AuthService } from './auth.service';
import { GetNonceDto } from './dto/get-nonce.dto';
import { LoginDto } from './dto/login.dto';
import { EmailLoginDto } from './dto/email-login.dto';
import { RegisterDto } from './dto/register.dto';

@Controller('auth')
export class AuthController {
    constructor(@Inject(AuthService) private readonly authService: AuthService) { }

    // ─── Email/Password Auth ──────────────────────────────────────

    @Post('email-login')
    @HttpCode(HttpStatus.OK)
    emailLogin(@Body() body: EmailLoginDto) {
        return this.authService.emailLogin(body.email, body.password);
    }

    @Post('register')
    register(@Body() body: RegisterDto) {
        return this.authService.register(
            body.email,
            body.password,
            body.displayName,
            body.role,
        );
    }

    // ─── Wallet Auth (legacy) ─────────────────────────────────────

    @Get('nonce')
    getNonce(@Query() query: GetNonceDto) {
        return this.authService.generateNonce(query.wallet);
    }

    @Post('login')
    @HttpCode(HttpStatus.OK)
    login(@Body() body: LoginDto) {
        return this.authService.login(body.wallet, body.signature, body.nonce);
    }

    /**
     * POST /auth/token-login — Authenticate via custodial wallet authToken.
     * Used by Attendee Wallet (PWA) for SMS/email link auto-login.
     */
    @Post('token-login')
    @HttpCode(HttpStatus.OK)
    tokenLogin(@Body() body: { token: string }) {
        return this.authService.tokenLogin(body.token);
    }
}
