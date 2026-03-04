import styles from './VerificationBadge.module.css';

interface VerificationBadgeProps {
    mintAddress: string;
}

function truncateAddress(addr: string): string {
    if (addr.length <= 12) return addr;
    return `${addr.slice(0, 6)}...${addr.slice(-5)}`;
}

export function VerificationBadge({ mintAddress }: VerificationBadgeProps) {
    return (
        <div className={styles.badge} aria-label="On-chain verification">
            <span className={styles.icon}>✅</span>
            <div>
                <div className={styles.label}>On-chain verified</div>
                <div className={styles.mint}>Mint: {truncateAddress(mintAddress)}</div>
            </div>
        </div>
    );
}
