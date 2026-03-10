import { IsOptional, IsIn, IsNumberString, IsString, IsUUID } from 'class-validator';

export class AdminOrderQueryDto {
    @IsOptional()
    @IsNumberString()
    page?: string;

    @IsOptional()
    @IsNumberString()
    limit?: string;

    @IsOptional()
    @IsIn(['pending', 'completed', 'cancelled', 'expired'])
    status?: string;

    @IsOptional()
    @IsIn(['pending', 'paid', 'refunded', 'failed'])
    paymentStatus?: string;

    @IsOptional()
    @IsUUID()
    eventId?: string;

    @IsOptional()
    @IsIn(['sol', 'kaspi', 'stripe', 'cloudpayments'])
    paymentMethod?: string;

    @IsOptional()
    @IsString()
    search?: string;
}
