import { IsString, IsNotEmpty } from 'class-validator';

export class ConfirmSolDto {
    @IsString()
    @IsNotEmpty()
    txSignature: string;
}
