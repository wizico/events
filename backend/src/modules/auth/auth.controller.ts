import { Controller, Get, Post, Query, Body, HttpCode, HttpStatus, Inject, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { GetNonceDto } from './dto/get-nonce.dto';
import { LoginDto } from './dto/login.dto';
import { EmailLoginDto } from './dto/email-login.dto';
import { RegisterDto } from './dto/register.dto';
import { RegisterOrganizerDto } from './dto/register-organizer.dto';
import { BuyerLoginDto } from './dto/buyer-login.dto';
import { BuyerTokenLoginDto } from './dto/buyer-token-login.dto';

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

    @Post('register-organizer')
    @UseGuards(ThrottlerGuard)
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    registerOrganizer(@Body() body: RegisterOrganizerDto) {
        return this.authService.registerOrganizer(body);
    }

    @Post('verify-email')
    @HttpCode(HttpStatus.OK)
    @UseGuards(ThrottlerGuard)
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    verifyEmail(@Query('token') token: string) {
        return this.authService.verifyEmail(token);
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

    // ─── Buyer Magic Link Auth ──────────────────────────────────

    /**
     * POST /auth/buyer-login — Send magic link to buyer's email.
     */
    @Post('buyer-login')
    @HttpCode(HttpStatus.OK)
    @UseGuards(ThrottlerGuard)
    @Throttle({ default: { limit: 5, ttl: 60000 } })
    buyerLogin(@Body() body: BuyerLoginDto) {
        return this.authService.sendBuyerMagicLink(body.email);
    }

    /**
     * POST /auth/buyer-token-login — Exchange buyer magic link token for JWT.
     */
    @Post('buyer-token-login')
    @HttpCode(HttpStatus.OK)
    @UseGuards(ThrottlerGuard)
    @Throttle({ default: { limit: 10, ttl: 60000 } })
    buyerTokenLogin(@Body() body: BuyerTokenLoginDto) {
        return this.authService.buyerTokenLogin(body.token);
    }
}
