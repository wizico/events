import { IsOptional, IsIn, IsNumberString } from 'class-validator';
import { EventStatus } from '../enums';

export class QueryEventsDto {
    @IsOptional()
    @IsIn(Object.values(EventStatus))
    status?: string;

    @IsOptional()
    @IsNumberString()
    page?: string;

    @IsOptional()
    @IsNumberString()
    limit?: string;
}
