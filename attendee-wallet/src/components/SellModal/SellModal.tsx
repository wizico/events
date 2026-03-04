import { useState } from 'react';
import styles from './SellModal.module.css';

interface SellModalProps {
    ticketId: string;
    ticketType: string;
    onClose: () => void;
    onSubmit: (price: number, currency: string) => Promise<void>;
}

export function SellModal({ ticketType, onClose, onSubmit }: SellModalProps) {
    const [price, setPrice] = useState('');
    const [currency, setCurrency] = useState<'KZT' | 'SOL'>('KZT');
    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async () => {
        const numPrice = parseFloat(price);
        if (isNaN(numPrice) || numPrice <= 0) return;

        setSubmitting(true);
        try {
            await onSubmit(numPrice, currency);
            onClose();
        } catch (err) {
            console.error('Failed to create listing:', err);
        } finally {
            setSubmitting(false);
        }
    };

    const handleOverlayClick = (e: React.MouseEvent) => {
        if (e.target === e.currentTarget) onClose();
    };

    return (
        <div className={styles.overlay} onClick={handleOverlayClick} role="dialog" aria-modal="true" aria-label="Продать билет">
            <div className={styles.modal}>
                <div className={styles.handle} />
                <h2 className={styles.title}>🔄 Продать билет</h2>

                <div className={styles.fieldGroup}>
                    <label className={styles.label}>Тип билета</label>
                    <div style={{ color: 'var(--color-text)', fontWeight: 500 }}>
                        🎫 {ticketType}
                    </div>
                </div>

                <div className={styles.fieldGroup}>
                    <label className={styles.label}>Валюта</label>
                    <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                        {(['KZT', 'SOL'] as const).map((c) => (
                            <button
                                key={c}
                                className={styles.btnCancel}
                                style={{
                                    background: currency === c ? 'var(--color-primary)' : undefined,
                                    color: currency === c ? '#fff' : undefined,
                                }}
                                onClick={() => setCurrency(c)}
                                type="button"
                            >
                                {c === 'KZT' ? '₸ Тенге' : '◎ SOL'}
                            </button>
                        ))}
                    </div>
                </div>

                <div className={styles.fieldGroup}>
                    <label className={styles.label} htmlFor="sell-price">
                        Цена
                    </label>
                    <div className={styles.inputWrapper}>
                        <span className={styles.prefix}>
                            {currency === 'KZT' ? '₸' : '◎'}
                        </span>
                        <input
                            id="sell-price"
                            className={styles.input}
                            type="number"
                            min="0"
                            step={currency === 'KZT' ? '100' : '0.01'}
                            placeholder={currency === 'KZT' ? '5000' : '0.5'}
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            autoFocus
                        />
                    </div>
                </div>

                <div className={styles.actions}>
                    <button className={styles.btnCancel} onClick={onClose} type="button">
                        Отмена
                    </button>
                    <button
                        className={styles.btnSubmit}
                        onClick={handleSubmit}
                        disabled={!price || parseFloat(price) <= 0 || submitting}
                        type="button"
                    >
                        {submitting ? '...' : 'Выставить'}
                    </button>
                </div>

                <p className={styles.note}>
                    Билет будет доступен на вторичном рынке до момента продажи или отмены
                </p>
            </div>
        </div>
    );
}
