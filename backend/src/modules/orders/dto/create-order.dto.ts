import {
    IsString,
    IsOptional,
    IsInt,
    Min,
    Max,
    IsEmail,
    IsUUID,
    IsIn,
} from 'class-validator';

export class CreateOrderDto {
    @IsUUID()
    ticketTypeId: string;

    @IsInt()
    @Min(1)
    @Max(10)
    quantity: number;

    @IsString()
    @IsIn(['sol', 'kaspi', 'stripe', 'cloudpayments'])
    paymentMethod: string;

    @IsOptional()
    @IsString()
    seat?: string;

    @IsOptional()
    @IsUUID()
    seatId?: string;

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
