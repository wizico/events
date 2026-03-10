import { IsOptional, IsIn, IsUUID, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class SettlementQueryDto {
    @IsOptional()
    @IsIn(['pending', 'approved', 'paid', 'failed'])
    status?: string;

    @IsOptional()
    @IsUUID()
    organizerId?: string;

    @IsOptional()
    @IsUUID()
    eventId?: string;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number;

    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number;
}
