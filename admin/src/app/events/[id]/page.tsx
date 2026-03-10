'use client';

import React, { useState, use } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { fetcher, api } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { SkeletonDetail } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { TicketTypeCard } from '@/components/features/TicketTypeCard';
import { TicketTypeFormModal } from '@/components/features/TicketTypeFormModal';
import { PriceZoneDesigner } from '@/components/features/PriceZoneDesigner';
import { ImageUploader } from '@/components/features/ImageUploader';
import type { UploadResult } from '@/components/features/ImageUploader';
import type { EventDetail, TicketType, TicketTypesResponse } from '@/types';
import styles from './page.module.css';

function getErrorMessage(err: unknown): string {
    if (err instanceof Error) return err.message;
    if (err && typeof err === 'object' && 'message' in err) {
        return String((err as { message: unknown }).message);
    }
    return 'Неизвестная ошибка';
}

export default function EventDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const { data: event, error: eventError, mutate } = useSWR<EventDetail>(`/events/${id}`, fetcher);
    const { data: ticketTypesData, error: ttError, mutate: mutateTT } = useSWR<TicketTypesResponse>(
        `/events/${id}/ticket-types`,
        fetcher,
    );
    const { toast } = useToast();
    const [showActivate, setShowActivate] = useState(false);
    const [showComplete, setShowComplete] = useState(false);
    const [showCancel, setShowCancel] = useState(false);
    const [showAddType, setShowAddType] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    const ticketTypes: TicketType[] = Array.isArray(ticketTypesData) ? ticketTypesData : [];
    const totalTickets = ticketTypes.reduce((sum, tt) => sum + tt.maxSupply, 0);
    const totalMinted = ticketTypes.reduce((sum, tt) => sum + tt.mintedCount, 0);

    const handleAction = async (action: 'activate' | 'complete' | 'cancel') => {
        setActionLoading(true);
        try {
            await api.post(`/events/${id}/${action}`);
            toast('success', `Мероприятие — ${action}`);
            mutate();
            setShowActivate(false);
            setShowComplete(false);
            setShowCancel(false);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка';
            toast('error', 'Ошибка', message);
        } finally {
            setActionLoading(false);
        }
    };

    /* Loading */
    if (!event && !eventError) {
        return (
            <div className={styles.page}>
                <SkeletonDetail />
            </div>
        );
    }



    /* Error */
    if (eventError) {
        return (
            <div className={styles.page}>
                <Link href="/" className={styles.backLink}>← Мероприятия</Link>
                <ErrorState
                    message={`Ошибка загрузки: ${getErrorMessage(eventError)}`}
                    onRetry={() => mutate()}
                />
            </div>
        );
    }

    if (!event) return null;

    const date = new Date(event.startAt).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    const handleImageUpload = async (result: UploadResult) => {
        try {
            await api.patch(`/events/${id}`, {
                imageUrl: result.url,
                thumbnailUrl: result.thumbnailUrl,
                ogImageUrl: result.ogImageUrl,
            });
            mutate();
            toast('success', 'Обложка обновлена');
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка';
            toast('error', 'Ошибка загрузки', message);
        }
    };

    const handleImageRemove = async () => {
        try {
            await api.patch(`/events/${id}`, {
                imageUrl: null,
                thumbnailUrl: null,
                ogImageUrl: null,
            });
            mutate();
            toast('success', 'Обложка удалена');
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка';
            toast('error', 'Ошибка', message);
        }
    };

    const isEditable = event.status === 'draft' || event.status === 'active';

    return (
        <div className={styles.page}>
            {/* Back */}
            <Link href="/" className={styles.backLink}>
                ← Мероприятия
            </Link>

            {/* Event Banner Image */}
            {isEditable ? (
                <ImageUploader
                    value={event.imageUrl}
                    onUpload={handleImageUpload}
                    onRemove={handleImageRemove}
                />
            ) : event.imageUrl ? (
                <img
                    src={event.imageUrl}
                    alt={event.title}
                    style={{ width: '100%', height: 200, objectFit: 'cover', borderRadius: 12 }}
                />
            ) : null}

            {/* Header */}
            <div className={styles.header}>
                <div className={styles.headerInfo}>
                    <h1 className={styles.title}>
                        {event.title}
                        <Badge variant={event.status} />
                    </h1>
                    <div className={styles.meta}>
                        <span>{date}</span>
                        <span>{event.venue}</span>
                    </div>
                    {event.description && (
                        <p className={styles.description}>{event.description}</p>
                    )}
                </div>
                <div className={styles.actions}>
                    {event.status === 'draft' && (
                        <Button variant="primary" onClick={() => setShowActivate(true)}>
                            Активировать →
                        </Button>
                    )}
                    {event.status === 'active' && (
                        <>
                            <Link href={`/events/${id}/live`}>
                                <Button variant="secondary">Live</Button>
                            </Link>
                            <Button variant="ghost" onClick={() => setShowComplete(true)}>
                                Завершить
                            </Button>
                        </>
                    )}
                    {isEditable && (
                        <Button variant="danger" size="sm" onClick={() => setShowCancel(true)}>
                            Отмена
                        </Button>
                    )}
                </div>
            </div>

            {/* Stats */}
            <div className={styles.statsGrid}>
                <Card noPadding>
                    <div className={styles.statCard}>
                        <span className={styles.statEmoji}></span>
                        <span className={styles.statValue}>{totalMinted}</span>
                        <span className={styles.statLabel}>Продано</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={styles.statCard}>
                        <span className={styles.statEmoji}></span>
                        <span className={styles.statValue}>{totalTickets - totalMinted}</span>
                        <span className={styles.statLabel}>Осталось</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={styles.statCard}>
                        <span className={styles.statEmoji}></span>
                        <span className={styles.statValue}>{event.ticketsUsed}</span>
                        <span className={styles.statLabel}>Прошли</span>
                    </div>
                </Card>
            </div>

            {/* Ticket Types */}
            <div className={styles.section}>
                <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>Типы билетов</h2>
                    {(event.status === 'draft' || event.status === 'active') && (
                        <Button variant="secondary" size="sm" onClick={() => setShowAddType(true)}>
                            + Добавить тип
                        </Button>
                    )}
                </div>

                {ttError && (
                    <ErrorState
                        message="Ошибка загрузки типов билетов"
                        onRetry={() => mutateTT()}
                    />
                )}

                {!ttError && ticketTypes.length > 0 && (
                    <div className={styles.ticketTypesGrid}>
                        {ticketTypes.map((tt) => (
                            <TicketTypeCard
                                key={tt.id}
                                {...tt}
                                eventStatus={event.status}
                            />
                        ))}
                    </div>
                )}

                {!ttError && ticketTypes.length === 0 && ticketTypesData && (
                    <EmptyState
                        icon=""
                        title="Нет типов билетов"
                        description="Добавьте первый тип билета, чтобы начать продажи"
                        action={
                            event.status === 'draft' || event.status === 'active' ? (
                                <Button variant="primary" size="sm" onClick={() => setShowAddType(true)}>
                                    + Добавить тип
                                </Button>
                            ) : undefined
                        }
                    />
                )}
            </div>

            {/* Price Zone Designer */}
            {event.venueId && ticketTypes.length > 0 && (
                <div className={styles.section}>
                    <h2 className={styles.sectionTitle}>Конструктор ценовых зон</h2>
                    <PriceZoneDesigner
                        eventId={id}
                        venueId={event.venueId}
                        ticketTypes={ticketTypes}
                        onSave={() => mutateTT()}
                    />
                </div>
            )}

            {/* Footer Actions */}
            <div className={styles.footerActions}>
                <Link href={`/events/${id}/analytics`}>
                    <Button variant="secondary">Аналитика</Button>
                </Link>
                <Link href={`/events/${id}/live`}>
                    <Button variant="secondary">Scan Logs</Button>
                </Link>
                <Button variant="ghost">Export CSV</Button>
                <Button variant="ghost">Настройки</Button>
            </div>

            {/* Activate Modal */}
            <Modal
                open={showActivate}
                onClose={() => setShowActivate(false)}
                title="Активировать мероприятие?"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setShowActivate(false)}>Отмена</Button>
                        <Button variant="primary" onClick={() => handleAction('activate')} loading={actionLoading}>
                            Активировать
                        </Button>
                    </>
                }
            >
                После активации участники смогут использовать билеты для входа.
            </Modal>

            {/* Complete Modal */}
            <Modal
                open={showComplete}
                onClose={() => setShowComplete(false)}
                title="Завершить мероприятие?"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setShowComplete(false)}>Отмена</Button>
                        <Button variant="primary" onClick={() => handleAction('complete')} loading={actionLoading}>
                            Завершить
                        </Button>
                    </>
                }
            >
                После завершения вход по билетам будет невозможен.
            </Modal>

            {/* Cancel Modal */}
            <Modal
                open={showCancel}
                onClose={() => setShowCancel(false)}
                title="Отменить мероприятие?"
                footer={
                    <>
                        <Button variant="ghost" onClick={() => setShowCancel(false)}>Нет</Button>
                        <Button variant="danger" onClick={() => handleAction('cancel')} loading={actionLoading}>
                            Да, отменить
                        </Button>
                    </>
                }
            >
                Все активные билеты будут отозваны. Это действие необратимо.
            </Modal>

            {/* Add Ticket Type */}
            <TicketTypeFormModal
                eventId={id}
                open={showAddType}
                onClose={() => setShowAddType(false)}
                onSuccess={() => mutateTT()}
            />
        </div>
    );
}
