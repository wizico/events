import { IsString, IsNotEmpty, IsUUID } from 'class-validator';

export class UnlockSeatDto {
    @IsUUID()
    @IsNotEmpty()
    eventId: string;

    @IsUUID()
    @IsNotEmpty()
    seatId: string;

    @IsString()
    @IsNotEmpty()
    sessionId: string;
}
