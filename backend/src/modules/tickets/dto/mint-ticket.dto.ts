import {
    IsString,
    IsOptional,
    IsUUID,
    IsNotEmpty,
    MaxLength,
    IsIn,
    IsEmail,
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
     * If omitted, one of the contact fields must be provided
     * and a custodial wallet will be created.
     */
    @ValidateIf((o) => !o.contactType && !o.recipientEmail && !o.recipientPhone)
    @IsNotEmpty({ message: 'Either ownerWallet, recipientEmail, recipientPhone, or contactType + contactValue is required' })
    @IsString()
    @Matches(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/, {
        message: 'ownerWallet must be a valid Solana base58 address',
    })
    ownerWallet?: string;

    // ── Convenience aliases ──────────────────────────────────

    /**
     * Shorthand: recipient email (creates custodial wallet).
     * Equivalent to contactType='email' + contactValue=<email>.
     */
    @IsOptional()
    @IsEmail()
    @MaxLength(255)
    recipientEmail?: string;

    /**
     * Shorthand: recipient phone (creates custodial wallet).
     * Equivalent to contactType='phone' + contactValue=<phone>.
     */
    @IsOptional()
    @IsString()
    @MaxLength(20)
    recipientPhone?: string;

    // ── Original generic fields ──────────────────────────────

    /**
     * Custodial flow: contact type for generating a custodial wallet.
     */
    @ValidateIf((o) => !o.ownerWallet && !o.recipientEmail && !o.recipientPhone)
    @IsNotEmpty({ message: 'Either ownerWallet, recipientEmail, recipientPhone, or contactType + contactValue is required' })
    @IsIn(['email', 'phone'])
    contactType?: 'email' | 'phone';

    /**
     * Custodial flow: email address or phone number.
     */
    @ValidateIf((o) => !o.ownerWallet && !o.recipientEmail && !o.recipientPhone)
    @IsNotEmpty({ message: 'contactValue is required when using custodial flow' })
    @IsString()
    @MaxLength(255)
    contactValue?: string;
}
