'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { api, fetcher } from '@/lib/api';
import styles from './TicketTypeFormModal.module.css';

interface ZoneMapping {
    ticketTypeId: string;
    ticketTypeName: string;
    zone: { sectionId: string; rowFrom?: string; rowTo?: string; seatFrom?: number; seatTo?: number };
    label: string;
}

interface VenueSection {
    id: string;
    name: string;
    type?: string;
    color?: string;
    capacity?: number;
    mappedTicketTypes: ZoneMapping[];
}

interface VenueSectionsResponse {
    venueId: string | null;
    sections: VenueSection[];
}

interface ZoneSelector {
    sectionId: string;
    rowFrom: string;
    rowTo: string;
    seatFrom: string;
    seatTo: string;
}

interface TicketTypeFormModalProps {
    eventId: string;
    open: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

const EMPTY_ZONE: ZoneSelector = {
    sectionId: '',
    rowFrom: '',
    rowTo: '',
    seatFrom: '',
    seatTo: '',
};

const INITIAL_FORM = {
    name: '',
    priceSol: '',
    priceFiat: '',
    maxSupply: '',
    transferable: true,
    zones: [] as ZoneSelector[],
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

    const addZone = () => {
        setForm(prev => ({
            ...prev,
            zones: [...prev.zones, { ...EMPTY_ZONE }],
        }));
    };

    const removeZone = (idx: number) => {
        setForm(prev => ({
            ...prev,
            zones: prev.zones.filter((_, i) => i !== idx),
        }));
    };

    const updateZone = (idx: number, field: keyof ZoneSelector, value: string) => {
        setForm(prev => ({
            ...prev,
            zones: prev.zones.map((z, i) =>
                i === idx ? { ...z, [field]: value } : z,
            ),
        }));
    };

    const handleSubmit = async () => {
        if (!form.name || !form.priceSol || !form.maxSupply) {
            toast('error', 'Заполните обязательные поля');
            return;
        }

        const zones = form.zones
            .filter(z => z.sectionId)
            .map(z => ({
                sectionId: z.sectionId,
                ...(z.rowFrom && { rowFrom: z.rowFrom }),
                ...(z.rowTo && { rowTo: z.rowTo }),
                ...(z.seatFrom && { seatFrom: parseInt(z.seatFrom, 10) }),
                ...(z.seatTo && { seatTo: parseInt(z.seatTo, 10) }),
            }));

        setLoading(true);
        try {
            await api.post(`/events/${eventId}/ticket-types`, {
                name: form.name,
                priceSol: parseFloat(form.priceSol),
                priceFiat: form.priceFiat ? parseFloat(form.priceFiat) : undefined,
                currency: 'KZT',
                maxSupply: parseInt(form.maxSupply, 10),
                transferable: form.transferable,
                zones: zones.length > 0 ? zones : undefined,
            });
            toast('success', 'Тип билета создан', form.name);
            setForm({ ...INITIAL_FORM, zones: [] });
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
        setForm({ ...INITIAL_FORM, zones: [] });
        onClose();
    };

    const buildZoneLabel = (z: ZoneSelector): string => {
        const sec = sections.find(s => s.id === z.sectionId);
        const name = sec?.name ?? z.sectionId;
        if (!z.sectionId) return '';
        if (z.rowFrom && z.seatFrom) {
            return `${name} ряд ${z.rowFrom} места ${z.seatFrom}-${z.seatTo}`;
        }
        if (z.rowFrom) {
            return z.rowFrom === z.rowTo || !z.rowTo
                ? `${name} ряд ${z.rowFrom}`
                : `${name} ряды ${z.rowFrom}-${z.rowTo}`;
        }
        return `Вся секция «${name}»`;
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
                    placeholder="VIP Партер ряды 1-3, Балкон..."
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
                    placeholder="200"
                    value={form.maxSupply}
                    onChange={(e) => setForm({ ...form, maxSupply: e.target.value })}
                    required
                />

                {/* Price Zone Selectors */}
                {hasVenue && sections.length > 0 && (
                    <div className={styles.zonesBlock}>
                        <div className={styles.zonesHeader}>
                            <label className={styles.sectionLabel}>
                                Ценовые зоны
                            </label>
                            <Button variant="ghost" size="sm" onClick={addZone}>
                                + Добавить зону
                            </Button>
                        </div>

                        {form.zones.length === 0 && (
                            <div className={styles.gaNote}>
                                Добавьте зоны, чтобы привязать ценовую категорию к секциям, рядам или местам
                            </div>
                        )}

                        {form.zones.map((zone, idx) => (
                            <div key={idx} className={styles.zoneRow}>
                                <div className={styles.zoneFields}>
                                    <select
                                        className={styles.select}
                                        value={zone.sectionId}
                                        onChange={(e) => updateZone(idx, 'sectionId', e.target.value)}
                                    >
                                        <option value="">Секция...</option>
                                        {sections.map(s => (
                                            <option key={s.id} value={s.id}>
                                                {s.name} {s.capacity ? `(${s.capacity})` : ''}
                                            </option>
                                        ))}
                                    </select>
                                    <Input
                                        placeholder="Ряд от"
                                        value={zone.rowFrom}
                                        onChange={(e) => updateZone(idx, 'rowFrom', e.target.value)}
                                    />
                                    <Input
                                        placeholder="Ряд до"
                                        value={zone.rowTo}
                                        onChange={(e) => updateZone(idx, 'rowTo', e.target.value)}
                                    />
                                    <Input
                                        type="number"
                                        placeholder="Место от"
                                        value={zone.seatFrom}
                                        onChange={(e) => updateZone(idx, 'seatFrom', e.target.value)}
                                    />
                                    <Input
                                        type="number"
                                        placeholder="Место до"
                                        value={zone.seatTo}
                                        onChange={(e) => updateZone(idx, 'seatTo', e.target.value)}
                                    />
                                    <button
                                        type="button"
                                        className={styles.removeBtn}
                                        onClick={() => removeZone(idx)}
                                        aria-label="Удалить зону"
                                    >
                                        ✕
                                    </button>
                                </div>
                                {zone.sectionId && (
                                    <div className={styles.zonePreview}>
                                        {buildZoneLabel(zone)}
                                    </div>
                                )}

                                {/* Show existing mappings for selected section */}
                                {zone.sectionId && (() => {
                                    const sec = sections.find(s => s.id === zone.sectionId);
                                    const mapped = sec?.mappedTicketTypes ?? [];
                                    if (mapped.length === 0) return null;
                                    return (
                                        <div className={styles.existingMappings}>
                                            Уже привязаны: {mapped.map(m => m.label).join(', ')}
                                        </div>
                                    );
                                })()}
                            </div>
                        ))}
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
