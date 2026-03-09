import {
    IsString,
    IsOptional,
    IsInt,
    Min,
    Max,
    IsEmail,
    IsUUID,
    IsIn,
    IsArray,
    ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

// ─── Nested DTO for multi-seat items ─────────────────────────

export class OrderItemDto {
    @IsUUID()
    ticketTypeId: string;

    @IsOptional()
    @IsString()
    seatId?: string; // venueSeatId from frontend
}

// ─── Main DTO ────────────────────────────────────────────────

export class CreateOrderDto {
    // --- Legacy fields (backward compat for non-seatmap) ---
    @IsOptional()
    @IsUUID()
    ticketTypeId?: string;

    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(10)
    quantity?: number;

    @IsOptional()
    @IsString()
    seat?: string;

    @IsOptional()
    @IsUUID()
    seatId?: string;

    // --- New: multi-seat items ---
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => OrderItemDto)
    items?: OrderItemDto[];

    // --- Payment + buyer info (unchanged) ---
    @IsString()
    @IsIn(['sol', 'kaspi', 'stripe', 'cloudpayments'])
    paymentMethod: string;

    @IsOptional()
    @IsString()
    buyerWallet?: string;

    @IsOptional()
    @IsEmail()
    buyerEmail?: string;

    @IsOptional()
    @IsString()
    buyerPhone?: string;
}
