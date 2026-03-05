import { IsEmail, IsString, MinLength, IsOptional, IsIn } from 'class-validator';

export class CreateUserDto {
    @IsEmail()
    email: string;

    @IsString()
    @MinLength(8)
    password: string;

    @IsOptional()
    @IsString()
    displayName?: string;

    @IsOptional()
    @IsIn(['scanner', 'organizer'])
    role?: string;
}
