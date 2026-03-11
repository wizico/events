import { IsOptional, IsString, IsNumberString, IsIn, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class QueryPublicEventsDto {
    @IsOptional()
    @IsString()
    category?: string;

    @IsOptional()
    @IsString()
    city?: string;

    @IsOptional()
    @IsString()
    @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
    @MinLength(2)
    @MaxLength(200)
    search?: string;

    @IsOptional()
    @IsNumberString()
    page?: string;

    @IsOptional()
    @IsNumberString()
    limit?: string;

    @IsOptional()
    @IsIn(['date', 'title'])
    sort?: string;
}
