import nacl from 'tweetnacl';
import bs58 from 'bs58';
import { Buffer } from 'buffer';

/**
 * QR Payload as defined in docs/05-qr-and-anti-fraud.md
 */
export interface TicketQRPayload {
    v: number;
    eid: string;
    tid: string;
    mint: string;
    wal: string;
    exp: number;
    non: string;
    sig: string;
}

/**
 * Decode a QR code's raw base64 content into a TicketQRPayload.
 * Returns null if the content is not a valid ticket QR.
 */
export function decodeQR(raw: string): TicketQRPayload | null {
    try {
        const json = Buffer.from(raw, 'base64').toString('utf-8');
        const payload = JSON.parse(json) as TicketQRPayload;

        // Basic structural validation
        if (
            typeof payload.v !== 'number' ||
            typeof payload.eid !== 'string' ||
            typeof payload.tid !== 'string' ||
            typeof payload.sig !== 'string' ||
            typeof payload.exp !== 'number'
        ) {
            return null;
        }

        return payload;
    } catch {
        return null;
    }
}

/**
 * Verify the Ed25519 signature of a QR payload against a known public key.
 */
export function verifySignature(
    payload: TicketQRPayload,
    gatePubkeyBase58: string,
): boolean {
    try {
        const { sig, ...message } = payload;
        const messageBytes = Buffer.from(JSON.stringify(message));
        const signatureBytes = bs58.decode(sig);
        const pubkeyBytes = bs58.decode(gatePubkeyBase58);

        return nacl.sign.detached.verify(
            new Uint8Array(messageBytes),
            new Uint8Array(signatureBytes),
            new Uint8Array(pubkeyBytes),
        );
    } catch {
        return false;
    }
}

/**
 * Check if a QR payload has expired.
 */
export function isExpired(payload: TicketQRPayload): boolean {
    return payload.exp < Math.floor(Date.now() / 1000);
}
