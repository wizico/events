import { IsOptional, IsString, IsNumberString, IsISO8601, IsIn } from 'class-validator';

const VALID_RESULTS = ['valid', 'used', 'invalid', 'expired', 'revoked'] as const;

export class QueryScanLogsDto {
    @IsOptional()
    @IsIn(VALID_RESULTS)
    result?: string;

    @IsOptional()
    @IsString()
    gateId?: string;

    @IsOptional()
    @IsISO8601()
    from?: string;

    @IsOptional()
    @IsISO8601()
    to?: string;

    @IsOptional()
    @IsNumberString()
    page?: string;

    @IsOptional()
    @IsNumberString()
    limit?: string;
}
