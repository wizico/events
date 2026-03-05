import { IsOptional, IsString, IsNumberString, IsIn, MaxLength } from 'class-validator';

export class QueryPublicEventsDto {
    @IsOptional()
    @IsString()
    category?: string;

    @IsOptional()
    @IsString()
    city?: string;

    @IsOptional()
    @IsString()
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
