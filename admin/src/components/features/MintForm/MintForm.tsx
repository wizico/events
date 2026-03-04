'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import type { TicketType } from '@/types';
import styles from './MintForm.module.css';

interface MintFormProps {
    eventId: string;
    ticketTypes: TicketType[];
    defaultTypeId?: string;
    onSuccess?: () => void;
}

export function MintForm({
    eventId,
    ticketTypes,
    defaultTypeId,
    onSuccess,
}: MintFormProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [recipientMode, setRecipientMode] = useState<'wallet' | 'email'>('email');
    const [ticketTypeId, setTicketTypeId] = useState(defaultTypeId || ticketTypes[0]?.id || '');
    const [wallet, setWallet] = useState('');
    const [email, setEmail] = useState('');
    const [seat, setSeat] = useState('');

    const selectedType = ticketTypes.find((t) => t.id === ticketTypeId);
    const remaining = selectedType ? selectedType.maxSupply - selectedType.mintedCount : 0;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!ticketTypeId) return;

        setLoading(true);
        try {
            await api.post('/tickets/mint', {
                eventId,
                ticketTypeId,
                recipientWallet: recipientMode === 'wallet' ? wallet : undefined,
                recipientEmail: recipientMode === 'email' ? email : undefined,
                seat: seat || undefined,
            });
            toast('success', 'Билет успешно создан', `Тип: ${selectedType?.name}`);
            setWallet('');
            setEmail('');
            setSeat('');
            onSuccess?.();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка минта';
            toast('error', 'Ошибка минта', message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <Card>
            <form className={styles.form} onSubmit={handleSubmit}>
                <h3>Минт билета</h3>

                {/* Ticket Type */}
                <div>
                    <label className={styles.fieldLabel}>
                        Тип билета
                    </label>
                    <select
                        className={styles.ticketTypeSelect}
                        value={ticketTypeId}
                        onChange={(e) => setTicketTypeId(e.target.value)}
                    >
                        {ticketTypes.map((tt) => (
                            <option key={tt.id} value={tt.id}>
                                {tt.name} — {tt.priceSol} SOL ({tt.mintedCount}/{tt.maxSupply})
                            </option>
                        ))}
                    </select>
                </div>

                {/* Recipient Mode */}
                <div>
                    <label className={styles.fieldLabel}>
                        Получатель
                    </label>
                    <div className={styles.recipientToggle}>
                        <button
                            type="button"
                            className={`${styles.toggleBtn} ${recipientMode === 'wallet' ? styles.active : ''}`}
                            onClick={() => setRecipientMode('wallet')}
                        >
                            Wallet address
                        </button>
                        <button
                            type="button"
                            className={`${styles.toggleBtn} ${recipientMode === 'email' ? styles.active : ''}`}
                            onClick={() => setRecipientMode('email')}
                        >
                            Email/телефон
                        </button>
                    </div>
                </div>

                {recipientMode === 'wallet' ? (
                    <Input
                        label="Wallet Address"
                        placeholder="BvZpFPgREzmYXCFQj3Ag..."
                        value={wallet}
                        onChange={(e) => setWallet(e.target.value)}
                        required
                    />
                ) : (
                    <Input
                        label="Email"
                        type="email"
                        placeholder="user@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                    />
                )}

                <Input
                    label="Место (опционально)"
                    placeholder="A12"
                    value={seat}
                    onChange={(e) => setSeat(e.target.value)}
                />

                {/* Summary */}
                {selectedType && (
                    <div className={styles.summary}>
                        <div className={styles.summaryRow}>
                            <span className={styles.summaryLabel}>Тип</span>
                            <span className={styles.summaryValue}>{selectedType.name}</span>
                        </div>
                        <div className={styles.summaryRow}>
                            <span className={styles.summaryLabel}>Цена</span>
                            <span className={styles.summaryValue}>{selectedType.priceSol} SOL</span>
                        </div>
                        <div className={styles.summaryRow}>
                            <span className={styles.summaryLabel}>Осталось</span>
                            <span className={styles.summaryValue}>{remaining}</span>
                        </div>
                    </div>
                )}

                <Button
                    type="submit"
                    variant="primary"
                    size="lg"
                    fullWidth
                    loading={loading}
                    disabled={remaining <= 0}
                >
                    {remaining <= 0 ? 'Sold Out' : 'Заминтить →'}
                </Button>
            </form>
        </Card>
    );
}
