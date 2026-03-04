import { Controller, Get, Post, Query, Body, HttpCode, HttpStatus, Inject } from '@nestjs/common';
import { AuthService } from './auth.service';
import { GetNonceDto } from './dto/get-nonce.dto';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
    constructor(@Inject(AuthService) private readonly authService: AuthService) { }

    @Get('nonce')
    getNonce(@Query() query: GetNonceDto) {
        return this.authService.generateNonce(query.wallet);
    }

    @Post('login')
    @HttpCode(HttpStatus.OK)
    login(@Body() body: LoginDto) {
        return this.authService.login(body.wallet, body.signature, body.nonce);
    }
}
