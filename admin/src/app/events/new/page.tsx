'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import useSWR from 'swr';
import { api, fetcher } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { ImageUploader } from '@/components/features/ImageUploader';
import type { UploadResult } from '@/components/features/ImageUploader';
import styles from './page.module.css';

interface CreateEventResponse {
    id: string;
}

interface VenueOption {
    id: string;
    name: string;
    totalSeats: number;
}

export default function NewEventPage() {
    const router = useRouter();
    const { toast } = useToast();
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState({
        title: '',
        titleKz: '',
        titleEn: '',
        description: '',
        descriptionKz: '',
        descriptionEn: '',
        venue: '',
        venueId: '',
        category: '',
        startAt: '',
        endAt: '',
    });
    const [imageUrls, setImageUrls] = useState<UploadResult | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [showI18n, setShowI18n] = useState(false);

    // Fetch venues for the dropdown
    const { data: venuesRaw } = useSWR<VenueOption[]>('/admin/venues', fetcher);
    const venues: VenueOption[] = Array.isArray(venuesRaw) ? venuesRaw : [];

    const validate = () => {
        const errs: Record<string, string> = {};
        if (!form.title.trim()) errs.title = 'Название обязательно';
        if (!form.venue.trim()) errs.venue = 'Место обязательно';
        if (!form.startAt) errs.startAt = 'Дата начала обязательна';
        if (form.endAt && form.startAt && new Date(form.endAt) <= new Date(form.startAt)) {
            errs.endAt = 'Дата окончания должна быть позже даты начала';
        }
        setErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!validate()) return;

        setCreating(true);
        try {
            const payload: Record<string, unknown> = {
                title: form.title,
                description: form.description || undefined,
                titleKz: form.titleKz.trim() || undefined,
                titleEn: form.titleEn.trim() || undefined,
                descriptionKz: form.descriptionKz.trim() || undefined,
                descriptionEn: form.descriptionEn.trim() || undefined,
                venue: form.venue,
                category: form.category || undefined,
                startAt: form.startAt,
                endAt: form.endAt || undefined,
                network: 'devnet',
            };
            if (form.venueId) payload.venueId = form.venueId;
            if (imageUrls) {
                payload.imageUrl = imageUrls.url;
                payload.thumbnailUrl = imageUrls.thumbnailUrl;
                payload.ogImageUrl = imageUrls.ogImageUrl;
            }

            const result = await api.post<CreateEventResponse>('/events', payload);
            toast('success', 'Мероприятие создано', form.title);
            router.push(`/events/${result.id}`);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка создания';
            toast('error', 'Ошибка', message);
        } finally {
            setCreating(false);
        }
    };

    const updateField = (field: keyof typeof form, value: string) => {
        setForm((prev) => ({ ...prev, [field]: value }));
        if (errors[field]) {
            setErrors((prev) => {
                const next = { ...prev };
                delete next[field];
                return next;
            });
        }
    };

    return (
        <div className={styles.page}>
            <Link href="/" className={styles.backLink}>
                ← Мероприятия
            </Link>

            <div className={styles.header}>
                <h1 className={styles.title}>Новое мероприятие</h1>
                <p className={styles.subtitle}>
                    Заполните информацию о мероприятии. После создания вы сможете добавить типы билетов.
                </p>
            </div>

            <Card>
                <form className={styles.form} onSubmit={handleSubmit}>
                    <Input
                        label="Название (RU)"
                        placeholder="DevConf Almaty 2026"
                        value={form.title}
                        onChange={(e) => updateField('title', e.target.value)}
                        error={errors.title}
                        required
                    />

                    <div>
                        <label className={styles.subtitle} style={{ display: 'block', marginBottom: '0.5rem' }}>
                            Обложка мероприятия
                        </label>
                        <ImageUploader
                            value={imageUrls?.url}
                            onUpload={(result) => setImageUrls(result)}
                            onRemove={() => setImageUrls(null)}
                        />
                    </div>

                    <Input
                        label="Описание (RU)"
                        placeholder="Annual developer conference in Almaty with talks, workshops and networking"
                        textarea
                        rows={4}
                        value={form.description}
                        onChange={(e) => updateField('description', e.target.value)}
                    />

                    {/* Localization toggle */}
                    <button
                        type="button"
                        className={styles.i18nToggle}
                        onClick={() => setShowI18n(!showI18n)}
                    >
                        🌐 Локализация (KZ / EN) {showI18n ? '▲' : '▼'}
                    </button>

                    {showI18n && (
                        <div className={styles.i18nBlock}>
                            <Input
                                label="Название (KZ)"
                                placeholder="Қазақша атауы"
                                value={form.titleKz}
                                onChange={(e) => updateField('titleKz', e.target.value)}
                            />
                            <Input
                                label="Название (EN)"
                                placeholder="English title"
                                value={form.titleEn}
                                onChange={(e) => updateField('titleEn', e.target.value)}
                            />
                            <Input
                                label="Описание (KZ)"
                                placeholder="Қазақша сипаттама"
                                textarea
                                rows={3}
                                value={form.descriptionKz}
                                onChange={(e) => updateField('descriptionKz', e.target.value)}
                            />
                            <Input
                                label="Описание (EN)"
                                placeholder="English description"
                                textarea
                                rows={3}
                                value={form.descriptionEn}
                                onChange={(e) => updateField('descriptionEn', e.target.value)}
                            />
                        </div>
                    )}

                    <div>
                        <label className={styles.subtitle} style={{ display: 'block', marginBottom: '0.5rem' }}>
                            Категория
                        </label>
                        <select
                            className={styles.select}
                            value={form.category}
                            onChange={(e) => updateField('category', e.target.value)}
                        >
                            <option value="">— Без категории —</option>
                            <option value="concert">Концерт</option>
                            <option value="conference">Конференция</option>
                            <option value="meetup">Митап</option>
                            <option value="sport">Спорт</option>
                            <option value="festival">Фестиваль</option>
                            <option value="exhibition">Выставка</option>
                            <option value="theater">Театр</option>
                            <option value="other">Другое</option>
                        </select>
                    </div>

                    <div>
                        <label className={styles.subtitle} style={{ display: 'block', marginBottom: '0.5rem' }}>
                            Место проведения *
                        </label>
                        {venues.length > 0 ? (
                            <select
                                className={styles.select}
                                value={form.venueId}
                                onChange={(e) => {
                                    const selected = venues.find(v => v.id === e.target.value);
                                    updateField('venueId', e.target.value);
                                    updateField('venue', selected?.name ?? '');
                                }}
                                required
                            >
                                <option value="">— Выберите площадку —</option>
                                {venues.map((v) => (
                                    <option key={v.id} value={v.id}>
                                        {v.name} ({v.totalSeats} мест)
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <Input
                                placeholder="Название площадки"
                                value={form.venue}
                                onChange={(e) => updateField('venue', e.target.value)}
                                error={errors.venue}
                                required
                            />
                        )}
                        {errors.venue && <span style={{ color: 'var(--danger)', fontSize: '0.85rem' }}>{errors.venue}</span>}
                    </div>

                    <div className={styles.dateRow}>
                        <Input
                            label="Дата начала"
                            type="datetime-local"
                            value={form.startAt}
                            onChange={(e) => updateField('startAt', e.target.value)}
                            error={errors.startAt}
                            required
                        />
                        <Input
                            label="Дата окончания"
                            type="datetime-local"
                            value={form.endAt}
                            onChange={(e) => updateField('endAt', e.target.value)}
                            error={errors.endAt}
                        />
                    </div>

                    <div className={styles.actions}>
                        <Link href="/">
                            <Button type="button" variant="ghost">
                                Отмена
                            </Button>
                        </Link>
                        <Button
                            type="submit"
                            variant="primary"
                            size="lg"
                            loading={creating}
                        >
                            Создать →
                        </Button>
                    </div>
                </form>
            </Card>
        </div>
    );
}

