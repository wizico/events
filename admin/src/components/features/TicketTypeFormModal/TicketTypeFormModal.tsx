'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { api, fetcher } from '@/lib/api';
import styles from './TicketTypeFormModal.module.css';

interface VenueSection {
    id: string;
    name: string;
    type?: string;
    color?: string;
    capacity?: number;
    mappedTicketTypes: { id: string; name: string }[];
}

interface VenueSectionsResponse {
    venueId: string | null;
    sections: VenueSection[];
}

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
    sectionIds: [] as string[],
};

export function TicketTypeFormModal({
    eventId,
    open,
    onClose,
    onSuccess,
}: TicketTypeFormModalProps) {
    const { toast } = useToast();
    const [loading, setLoading] = useState(false);
    const [form, setForm] = useState(INITIAL_FORM);

    const { data: sectionsData } = useSWR<VenueSectionsResponse>(
        open ? `/events/${eventId}/ticket-types/venue-sections` : null,
        fetcher,
    );

    const sections = sectionsData?.sections ?? [];
    const hasVenue = !!sectionsData?.venueId;

    const toggleSection = (sectionId: string) => {
        setForm(prev => ({
            ...prev,
            sectionIds: prev.sectionIds.includes(sectionId)
                ? prev.sectionIds.filter(id => id !== sectionId)
                : [...prev.sectionIds, sectionId],
        }));
    };

    const handleSubmit = async () => {
        if (!form.name || !form.priceSol || !form.maxSupply) {
            toast('error', 'Заполните обязательные поля');
            return;
        }

        setLoading(true);
        try {
            await api.post(`/events/${eventId}/ticket-types`, {
                name: form.name,
                priceSol: parseFloat(form.priceSol),
                priceFiat: form.priceFiat ? parseFloat(form.priceFiat) : undefined,
                currency: 'KZT',
                maxSupply: parseInt(form.maxSupply, 10),
                transferable: form.transferable,
                sectionIds: form.sectionIds.length > 0 ? form.sectionIds : undefined,
            });
            toast('success', 'Тип билета создан', form.name);
            setForm(INITIAL_FORM);
            onClose();
            onSuccess();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка';
            toast('error', 'Ошибка создания типа', message);
        } finally {
            setLoading(false);
        }
    };

    const handleClose = () => {
        setForm(INITIAL_FORM);
        onClose();
    };

    return (
        <Modal
            open={open}
            onClose={handleClose}
            title="Новый тип билета"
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
                    placeholder="Standard, VIP, Backstage..."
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
                        placeholder="5000"
                        value={form.priceFiat}
                        onChange={(e) => setForm({ ...form, priceFiat: e.target.value })}
                    />
                </div>
                <Input
                    label="Кол-во билетов"
                    type="number"
                    placeholder="200"
                    value={form.maxSupply}
                    onChange={(e) => setForm({ ...form, maxSupply: e.target.value })}
                    required
                />

                {/* Section mapping (only if venue linked) */}
                {hasVenue && sections.length > 0 && (
                    <div className={styles.sectionsBlock}>
                        <label className={styles.sectionLabel}>Секции зала</label>
                        <div className={styles.sectionsList}>
                            {sections.map(sec => {
                                const isChecked = form.sectionIds.includes(sec.id);
                                const isMapped = sec.mappedTicketTypes.length > 0;
                                return (
                                    <label
                                        key={sec.id}
                                        className={`${styles.sectionItem} ${isChecked ? styles.sectionChecked : ''}`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={isChecked}
                                            onChange={() => toggleSection(sec.id)}
                                            className={styles.checkbox}
                                        />
                                        <span
                                            className={styles.sectionDot}
                                            style={{ backgroundColor: sec.color || 'var(--color-primary)' }}
                                        />
                                        <span className={styles.sectionName}>{sec.name}</span>
                                        {sec.capacity != null && (
                                            <span className={styles.sectionCapacity}>
                                                {sec.capacity} мест
                                            </span>
                                        )}
                                        {isMapped && (
                                            <span className={styles.sectionMapped}>
                                                → {sec.mappedTicketTypes.map(t => t.name).join(', ')}
                                            </span>
                                        )}
                                    </label>
                                );
                            })}
                        </div>
                    </div>
                )}

                {!hasVenue && (
                    <div className={styles.gaNote}>
                        🎫 GA (General Admission) — без привязки к местам
                    </div>
                )}

                <label className={styles.checkboxLabel}>
                    <input
                        type="checkbox"
                        checked={form.transferable}
                        onChange={(e) => setForm({ ...form, transferable: e.target.checked })}
                        className={styles.checkbox}
                    />
                    🔄 Transferable (можно передавать другим)
                </label>
            </div>
        </Modal>
    );
}
