import { IsUUID, IsNotEmpty } from 'class-validator';

export class BuyerTokenLoginDto {
    @IsUUID('4', { message: 'Недействительный токен' })
    @IsNotEmpty({ message: 'Токен обязателен' })
    token: string;
}
