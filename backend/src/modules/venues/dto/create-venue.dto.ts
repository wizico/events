import {
    IsString,
    IsNotEmpty,
    IsObject,
    IsOptional,
    IsInt,
    IsBoolean,
    IsUrl,
    IsArray,
    ValidateNested,
    IsNumber,
    Min,
} from 'class-validator';
import { Type } from 'class-transformer';

// ─── Nested Layout Validation ─────────────────────────────────

class LayoutSeatDto {
    @IsString()
    @IsNotEmpty()
    label: string;

    @IsNumber()
    x: number;

    @IsNumber()
    y: number;

    @IsOptional()
    @IsNumber()
    priceOverride?: number;

    @IsOptional()
    @IsBoolean()
    isDisabled?: boolean;
}

class LayoutRowDto {
    @IsString()
    @IsNotEmpty()
    label: string;

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => LayoutSeatDto)
    seats: LayoutSeatDto[];

    @IsOptional()
    @IsNumber()
    curve?: number;

    @IsOptional()
    @IsNumber()
    offsetX?: number;

    @IsOptional()
    @IsNumber()
    offsetY?: number;
}

class LayoutSectionDto {
    @IsString()
    @IsNotEmpty()
    id: string;

    @IsString()
    @IsNotEmpty()
    name: string;

    @IsOptional()
    @IsString()
    type?: string;

    @IsOptional()
    @IsString()
    color?: string;

    @IsOptional()
    @IsInt()
    @Min(0)
    capacity?: number;

    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => LayoutRowDto)
    rows: LayoutRowDto[];
}

class VenueLayoutDto {
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => LayoutSectionDto)
    sections: LayoutSectionDto[];
}

// ─── Main DTO ─────────────────────────────────────────────────

export class CreateVenueDto {
    @IsString()
    @IsNotEmpty()
    name: string;

    @IsNotEmpty()
    @ValidateNested()
    @Type(() => VenueLayoutDto)
    layout: VenueLayoutDto;

    @IsOptional()
    @IsInt()
    @Min(1)
    width?: number;

    @IsOptional()
    @IsInt()
    @Min(1)
    height?: number;

    @IsOptional()
    @IsUrl({}, { message: 'backgroundUrl must be a valid URL' })
    backgroundUrl?: string;

    @IsOptional()
    @IsBoolean()
    isTemplate?: boolean;
}
