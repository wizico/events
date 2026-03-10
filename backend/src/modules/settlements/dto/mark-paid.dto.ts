import { IsString, IsNotEmpty, MaxLength, IsOptional, IsDateString } from 'class-validator';

export class MarkPaidDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    payoutReference: string;

    @IsOptional()
    @IsDateString()
    paidAt?: string;
}
