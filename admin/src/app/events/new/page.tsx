'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/lib/api';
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

export default function NewEventPage() {
    const router = useRouter();
    const { toast } = useToast();
    const [creating, setCreating] = useState(false);
    const [form, setForm] = useState({
        title: '',
        description: '',
        venue: '',
        startAt: '',
        endAt: '',
    });
    const [imageUrls, setImageUrls] = useState<UploadResult | null>(null);
    const [errors, setErrors] = useState<Record<string, string>>({});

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
            const result = await api.post<CreateEventResponse>('/events', {
                ...form,
                network: 'devnet',
                ...(imageUrls && {
                    imageUrl: imageUrls.url,
                    thumbnailUrl: imageUrls.thumbnailUrl,
                    ogImageUrl: imageUrls.ogImageUrl,
                }),
            });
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
                        label="Название"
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
                        label="Описание"
                        placeholder="Annual developer conference in Almaty with talks, workshops and networking"
                        textarea
                        rows={4}
                        value={form.description}
                        onChange={(e) => updateField('description', e.target.value)}
                    />

                    <Input
                        label="Место проведения"
                        placeholder="Almaty Arena"
                        value={form.venue}
                        onChange={(e) => updateField('venue', e.target.value)}
                        error={errors.venue}
                        required
                    />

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

