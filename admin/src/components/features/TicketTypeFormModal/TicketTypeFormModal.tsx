'use client';

import React, { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { api } from '@/lib/api';
import styles from './TicketTypeFormModal.module.css';

interface TicketTypeFormModalProps {
    eventId: string;
    open: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

const INITIAL_FORM = {
    name: '',
    priceSol: '',
    priceFiat: '',
    maxSupply: '',
    transferable: true,
};

export function TicketTypeFormModal({
    eventId,
    open,
    onClose,
    onSuccess,
}: Readonly<TicketTypeFormModalProps>) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState(INITIAL_FORM);

    const handleSubmit = async () => {
        if (!form.name || !form.priceSol) {
            toast('error', 'Укажите название и цену');
            return;
        }

        setLoading(true);
        try {
            await api.post(`/events/${eventId}/ticket-types`, {
                name: form.name,
                priceSol: Number.parseFloat(form.priceSol),
                priceFiat: form.priceFiat ? Number.parseFloat(form.priceFiat) : undefined,
                currency: 'KZT',
                maxSupply: form.maxSupply ? Number.parseInt(form.maxSupply, 10) : undefined,
                transferable: form.transferable,
            });
            toast('success', 'Категория создана', form.name);
            setForm({ ...INITIAL_FORM });
            onClose();
            onSuccess();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка';
            toast('error', 'Ошибка создания', message);
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        setForm({ ...INITIAL_FORM });
        onClose();
    };

    return (
        <Modal
            open={open}
            onClose={handleClose}
            title="Новая ценовая категория"
            footer={
                <>
                    <Button variant="ghost" onClick={handleClose}>Отмена</Button>
                    <Button variant="primary" onClick={handleSubmit} loading={loading}>
                        Создать
                    </Button>
                </>
            }
        >
            <div className={styles.formGroup}>
                <Input
                    label="Название"
                    placeholder="VIP, Партер, Балкон..."
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    required
                />
                <div className={styles.formRow}>
                    <Input
                        label="Цена (SOL)"
                        type="number"
                        placeholder="0.5"
                        value={form.priceSol}
                        onChange={(e) => setForm({ ...form, priceSol: e.target.value })}
                        required
                    />
                    <Input
                        label="Цена (₸)"
                        type="number"
                        placeholder="15000"
                        value={form.priceFiat}
                        onChange={(e) => setForm({ ...form, priceFiat: e.target.value })}
                    />
                </div>
                <Input
                    label="Кол-во билетов"
                    type="number"
                    placeholder="Авто из конструктора"
                    value={form.maxSupply}
                    onChange={(e) => setForm({ ...form, maxSupply: e.target.value })}
                />

                <label className={styles.checkboxLabel}>
                    <input
                        type="checkbox"
                        checked={form.transferable}
                        onChange={(e) => setForm({ ...form, transferable: e.target.checked })}
                        className={styles.checkbox}
                    />
                    🔄 Transferable (можно передавать другим)
                </label>

                <div className={styles.gaNote}>
                    💡 Привязка к местам — в конструкторе ценовых зон ниже
                </div>
            </div>
        </Modal>
    );
}
