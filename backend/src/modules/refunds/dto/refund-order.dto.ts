import { IsString, IsOptional, MaxLength } from 'class-validator';

export class RefundOrderDto {
    @IsString()
    @MaxLength(500)
    @IsOptional()
    reason?: string;
}
