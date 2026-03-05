import {
    IsString,
    IsOptional,
    IsDateString,
    IsIn,
    IsNotEmpty,
    MaxLength,
    IsUrl,
    ValidateIf,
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
    @ValidateIf((_, value) => value !== null)
    @IsUrl()
    imageUrl?: string | null;

    @IsOptional()
    @ValidateIf((_, value) => value !== null)
    @IsUrl()
    thumbnailUrl?: string | null;

    @IsOptional()
    @ValidateIf((_, value) => value !== null)
    @IsUrl()
    ogImageUrl?: string | null;

    @IsOptional()
    @IsIn(['devnet', 'mainnet-beta'])
    network?: string;
}
