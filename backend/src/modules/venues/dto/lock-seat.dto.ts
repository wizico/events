import { IsString, IsNotEmpty, IsUUID } from 'class-validator';

export class LockSeatDto {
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
