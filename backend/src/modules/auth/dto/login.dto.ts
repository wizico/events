import { IsString, Length, IsNotEmpty, Matches } from 'class-validator';

export class LoginDto {
    @IsString()
    @Length(32, 44)
    @Matches(/^[1-9A-HJ-NP-Za-km-z]+$/, {
        message: 'wallet must be a valid base58 address',
    })
    wallet!: string;

    @IsString()
    @IsNotEmpty()
    @Length(1, 120)
    signature!: string;

    @IsString()
    @IsNotEmpty()
    @Length(1, 128)
    nonce!: string;
}
