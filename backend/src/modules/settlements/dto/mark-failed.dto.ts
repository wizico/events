import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class MarkFailedDto {
    @IsString()
    @IsNotEmpty()
    @MaxLength(1000)
    reason: string;
}
