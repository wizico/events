'use client';

import React, { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { api } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import type { VenueLayout } from '@/types';
import styles from './page.module.css';

// Dynamic import — SeatmapBuilder uses SVG/DOM heavily
const SeatmapBuilder = dynamic(
    () => import('@/components/features/SeatmapBuilder'),
    { ssr: false },
);

interface CreateVenueResponse {
    id: string;
}

export default function NewVenuePage() {
    const router = useRouter();
    const { toast } = useToast();
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState('');
    const [venueWidth, setVenueWidth] = useState(1200);
    const [venueHeight, setVenueHeight] = useState(800);
    const [layout, setLayout] = useState<VenueLayout>({ sections: [] });
    const [errors, setErrors] = useState<Record<string, string>>({});

    const handleLayoutChange = useCallback((newLayout: VenueLayout) => {
        setLayout(newLayout);
    }, []);

    const validate = () => {
        const errs: Record<string, string> = {};
        if (!name.trim()) errs.name = 'Название обязательно';
        if (layout.sections.length === 0) errs.layout = 'Добавьте хотя бы одну секцию';
        setErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!validate()) return;

        setCreating(true);
        try {
            const result = await api.post<CreateVenueResponse>('/admin/venues', {
                name: name.trim(),
                layout,
                width: venueWidth,
                height: venueHeight,
            });
            toast('success', 'Зал создан', name);
            router.push(`/venues/${result.id}/edit`);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка создания';
            toast('error', 'Ошибка', message);
        } finally {
            setCreating(false);
        }
    };

    return (
        <div className={styles.page}>
            <Link href="/venues" className={styles.backLink}>
                ← Залы
            </Link>

            <div className={styles.header}>
                <h1 className={styles.title}>Новый зал</h1>
                <p className={styles.subtitle}>
                    Создайте план зала с секциями и местами. После сохранения его можно привязать к мероприятию.
                </p>
            </div>

            <form onSubmit={handleSubmit}>
                <Card>
                    <div className={styles.formRow}>
                        <div className={styles.nameField}>
                            <Input
                                label="Название зала"
                                placeholder="Almaty Arena"
                                value={name}
                                onChange={(e) => {
                                    setName(e.target.value);
                                    if (errors.name) setErrors((prev) => { const n = { ...prev }; delete n.name; return n; });
                                }}
                                error={errors.name}
                                required
                            />
                        </div>
                        <div className={styles.sizeFields}>
                            <Input
                                label="Ширина"
                                type="number"
                                value={String(venueWidth)}
                                onChange={(e) => setVenueWidth(Number.parseInt(e.target.value) || 1200)}
                            />
                            <Input
                                label="Высота"
                                type="number"
                                value={String(venueHeight)}
                                onChange={(e) => setVenueHeight(Number.parseInt(e.target.value) || 800)}
                            />
                        </div>
                    </div>
                </Card>

                {errors.layout && (
                    <p className={styles.error}>{errors.layout}</p>
                )}

                <SeatmapBuilder
                    width={venueWidth}
                    height={venueHeight}
                    onLayoutChange={handleLayoutChange}
                />

                <div className={styles.actions}>
                    <Link href="/venues">
                        <Button type="button" variant="ghost">Отмена</Button>
                    </Link>
                    <Button type="submit" variant="primary" size="lg" loading={creating}>
                        Сохранить зал →
                    </Button>
                </div>
            </form>
        </div>
    );
}
