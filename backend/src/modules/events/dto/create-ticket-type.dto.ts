import {
    IsString,
    IsOptional,
    IsNumber,
    IsBoolean,
    IsInt,
    IsIn,
    IsNotEmpty,
    IsArray,
    ValidateNested,
    MaxLength,
    Min,
    IsUrl,
    ArrayMaxSize,
} from 'class-validator';
import { Type } from 'class-transformer';

/**
 * A price zone selector: defines which seats a TicketType covers.
 * Granularity: section → row range → seat block.
 */
export class PriceZoneSelectorDto {
    @IsString()
    @IsNotEmpty()
    sectionId: string;

    @IsOptional()
    @IsString()
    rowFrom?: string;

    @IsOptional()
    @IsString()
    rowTo?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    seatFrom?: number;

    @IsOptional()
    @IsInt()
    @Min(1)
    seatTo?: number;
}

export class CreateTicketTypeDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(100)
    name: string;

    @IsOptional()
    @IsString()
    description?: string;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 9 })
    @Min(0)
    priceSol?: number;

    @IsOptional()
    @IsNumber({ maxDecimalPlaces: 2 })
    @Min(0)
    priceFiat?: number;

    @IsOptional()
    @IsIn(['KZT', 'USD', 'EUR', 'RUB'])
    currency?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    maxSupply?: number;

    @IsOptional()
    @IsInt()
    @Min(1)
    maxEntries?: number;

    @IsOptional()
    @IsBoolean()
    transferable?: boolean;

    @IsOptional()
    @IsUrl()
    metadataUri?: string;

    /** Backward compat: simple section IDs (whole section) */
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    sectionIds?: string[];

    /** Granular price zone selectors (Ticketmaster-style) */
    @IsOptional()
    @IsArray()
    @ArrayMaxSize(100)
    @ValidateNested({ each: true })
    @Type(() => PriceZoneSelectorDto)
    zones?: PriceZoneSelectorDto[];
}
