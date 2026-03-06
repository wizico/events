import {
    IsString,
    IsOptional,
    IsNumber,
    IsBoolean,
    IsInt,
    IsIn,
    IsNotEmpty,
    IsArray,
    MaxLength,
    Min,
    IsUrl,
} from 'class-validator';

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

    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    sectionIds?: string[];
}
