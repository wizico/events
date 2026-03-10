'use client';

import React, { useState, useCallback, use } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import dynamic from 'next/dynamic';
import { api, fetcher } from '@/lib/api';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import type { VenueDetail, VenueLayout } from '@/types';
import styles from './page.module.css';

const SeatmapBuilder = dynamic(
    () => import('@/components/features/SeatmapBuilder'),
    { ssr: false },
);

export default function EditVenuePage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const { data: venue, error, mutate } = useSWR<VenueDetail>(`/admin/venues/${id}`, fetcher);
    const { toast } = useToast();
    const [saving, setSaving] = useState(false);
    const [name, setName] = useState<string | null>(null);
    const [venueWidth, setVenueWidth] = useState<number | null>(null);
    const [venueHeight, setVenueHeight] = useState<number | null>(null);
    const [layout, setLayout] = useState<VenueLayout | null>(null);

    const handleLayoutChange = useCallback((newLayout: VenueLayout) => {
        setLayout(newLayout);
    }, []);

    // Use local state if modified, otherwise venue defaults
    const currentName = name ?? venue?.name ?? '';
    const currentWidth = venueWidth ?? venue?.width ?? 1200;
    const currentHeight = venueHeight ?? venue?.height ?? 800;

    const handleSave = async () => {
        setSaving(true);
        try {
            await api.put(`/admin/venues/${id}`, {
                name: currentName.trim(),
                layout: layout ?? venue?.layout,
                width: currentWidth,
                height: currentHeight,
            });
            toast('success', 'Зал обновлён');
            mutate();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка сохранения';
            toast('error', 'Ошибка', message);
        } finally {
            setSaving(false);
        }
    };

    if (!venue && !error) {
        return (
            <div className={styles.page}>
                <SkeletonDetail />
            </div>
        );
    }

    if (error) {
        return (
            <div className={styles.page}>
                <Link href="/venues" className={styles.backLink}>← Залы</Link>
                <ErrorState message="Ошибка загрузки зала" onRetry={() => mutate()} />
            </div>
        );
    }

    if (!venue) return null;

    return (
        <div className={styles.page}>
            <Link href="/venues" className={styles.backLink}>
                ← Залы
            </Link>

            <div className={styles.header}>
                <h1 className={styles.title}>✏️ {currentName || 'Без названия'}</h1>
            </div>

            <Card>
                <div className={styles.formRow}>
                    <div className={styles.nameField}>
                        <Input
                            label="Название зала"
                            value={currentName}
                            onChange={(e) => setName(e.target.value)}
                        />
                    </div>
                    <div className={styles.sizeFields}>
                        <Input
                            label="Ширина"
                            type="number"
                            value={String(currentWidth)}
                            onChange={(e) => setVenueWidth(Number.parseInt(e.target.value) || 1200)}
                        />
                        <Input
                            label="Высота"
                            type="number"
                            value={String(currentHeight)}
                            onChange={(e) => setVenueHeight(Number.parseInt(e.target.value) || 800)}
                        />
                    </div>
                </div>
            </Card>

            <SeatmapBuilder
                key={venue.id}
                initialLayout={venue.layout}
                width={currentWidth}
                height={currentHeight}
                onLayoutChange={handleLayoutChange}
            />

            <div className={styles.actions}>
                <Link href="/venues">
                    <Button type="button" variant="ghost">Назад</Button>
                </Link>
                <Button variant="primary" size="lg" loading={saving} onClick={handleSave}>
                    Сохранить →
                </Button>
            </div>
        </div>
    );
}
