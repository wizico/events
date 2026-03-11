import {
    IsString,
    IsOptional,
    IsDateString,
    IsIn,
    IsNotEmpty,
    MaxLength,
    IsUrl,
    IsBoolean,
    IsUUID,
    ValidateIf,
} from 'class-validator';

export class CreateEventDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(255)
    title: string;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    titleKz?: string;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    titleEn?: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsOptional()
    @IsString()
    @MaxLength(10000)
    descriptionKz?: string;

    @IsOptional()
    @IsString()
    @MaxLength(10000)
    descriptionEn?: string;

    @IsOptional()
    @IsString()
    @MaxLength(255)
    venue?: string;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    category?: string;

    @IsOptional()
    @IsString()
    @MaxLength(100)
    city?: string;

    @IsOptional()
    @IsString()
    @MaxLength(500)
    address?: string;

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

    @IsOptional()
    @IsBoolean()
    isFeatured?: boolean;

    @IsOptional()
    @IsUUID()
    venueId?: string;
}
