import { IsOptional, IsDateString } from 'class-validator';

export class SalesQueryDto {
    @IsOptional()
    @IsDateString()
    from?: string;

    @IsOptional()
    @IsDateString()
    to?: string;
}
