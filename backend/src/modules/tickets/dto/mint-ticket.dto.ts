import {
    IsString,
    IsOptional,
    IsUUID,
    IsNotEmpty,
    MaxLength,
    IsIn,
    ValidateIf,
    Matches,
} from 'class-validator';

export class MintTicketDto {
    @IsUUID()
    eventId: string;

    @IsUUID()
    ticketTypeId: string;

    @IsOptional()
    @IsString()
    @MaxLength(50)
    seat?: string;

    /**
     * Self-custody: Solana wallet address of the recipient.
     * If omitted, contactType + contactValue must be provided
     * and a custodial wallet will be created.
     */
    @ValidateIf((o) => !o.contactType)
    @IsNotEmpty({ message: 'Either ownerWallet or contactType + contactValue is required' })
    @IsString()
    @Matches(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, {
        message: 'ownerWallet must be a valid Solana base58 address',
    })
    ownerWallet?: string;

    /**
     * Custodial flow: contact type for generating a custodial wallet.
     */
    @ValidateIf((o) => !o.ownerWallet)
    @IsNotEmpty({ message: 'Either ownerWallet or contactType + contactValue is required' })
    @IsIn(['email', 'phone'])
    contactType?: 'email' | 'phone';

    /**
     * Custodial flow: email address or phone number.
     */
    @ValidateIf((o) => !o.ownerWallet)
    @IsNotEmpty({ message: 'contactValue is required when using custodial flow' })
    @IsString()
    @MaxLength(255)
    contactValue?: string;
}
