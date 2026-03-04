import {
    IsString,
    IsOptional,
    IsDateString,
    IsIn,
    IsNotEmpty,
    MaxLength,
    IsUrl,
} from 'class-validator';

export class CreateEventDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    title: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    venue?: string;

    @IsDateString()
    startAt: string;

    @IsOptional()
    @IsDateString()
    endAt?: string;

    @IsOptional()
    @IsUrl()
    imageUrl?: string;

    @IsOptional()
    @IsIn(['devnet', 'mainnet-beta'])
    network?: string;
}
