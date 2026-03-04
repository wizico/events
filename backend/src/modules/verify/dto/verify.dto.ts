import { IsString, IsNotEmpty, IsOptional } from 'class-validator';

export class VerifyDto {
    @IsString()
    @IsNotEmpty()
    payload: string;

    @IsString()
    @IsOptional()
    gateId?: string;
}
