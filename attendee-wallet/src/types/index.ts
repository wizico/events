export interface TicketData {
    id: string;
    eventId: string;
    mintAddress: string;
    ownerWallet: string;
    txSignature: string | null;
    status: string;
    seat: string | null;
    entryCount: number;
    createdAt: string;
    event: {
        id: string;
        title: string;
        venue: string | null;
        startAt: string;
        endAt: string | null;
        status: string;
        imageUrl: string | null;
    };
    ticketType: {
        id: string;
        name: string;
        description: string | null;
        maxEntries: number;
        transferable: boolean;
        priceSol: string | null;
        priceFiat: string | null;
        currency: string;
    };
}

export interface QrData {
    qrPayload: string;
    expiresAt: string;
    refreshAfter: string;
}

export interface AuthResponse {
    accessToken: string;
    expiresIn: number;
    ticketId: string;
    wallet: string;
}
