import { IsString, Length, Matches } from 'class-validator';

export class GetNonceDto {
    @IsString()
    @Length(32, 44)
    @Matches(/^[1-9A-HJ-NP-Za-km-z]+$/, {
        message: 'wallet must be a valid base58 address',
    })
    wallet!: string;
}
