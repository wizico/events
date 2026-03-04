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
import { TicketTypeCard } from '@/components/features/TicketTypeCard';
import type { EventDetail, TicketType, TicketTypesResponse } from '@/types';
import styles from './page.module.css';

export default function EventDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const { id } = use(params);
    const { data: event, mutate } = useSWR<EventDetail>(`/events/${id}`, fetcher);
    const { data: ticketTypesData } = useSWR<TicketTypesResponse>(
        `/events/${id}/ticket-types`,
        fetcher,
    );
    const { toast } = useToast();
    const [showActivate, setShowActivate] = useState(false);
    const [showCancel, setShowCancel] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    const ticketTypes: TicketType[] = ticketTypesData?.data || [];
    const totalTickets = ticketTypes.reduce((sum, tt) => sum + tt.maxSupply, 0);
    const totalMinted = ticketTypes.reduce((sum, tt) => sum + tt.mintedCount, 0);

    const handleAction = async (action: 'activate' | 'complete' | 'cancel') => {
        setActionLoading(true);
        try {
            await api.post(`/events/${id}/${action}`);
            toast('success', `Мероприятие — ${action}`);
            mutate();
            setShowActivate(false);
            setShowCancel(false);
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Ошибка';
            toast('error', 'Ошибка', message);
        } finally {
            setActionLoading(false);
        }
    };

    if (!event) {
        return <div className={styles.loading}>Загрузка...</div>;
    }

    const date = new Date(event.startAt).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    return (
        <div className={styles.page}>
            {/* Back */}
            <Link href="/" className={styles.backLink}>
                ← Мероприятия
            </Link>

            {/* Header */}
            <div className={styles.header}>
                <div className={styles.headerInfo}>
                    <h1 className={styles.title}>
                        🎯 {event.title}
                        <Badge variant={event.status} />
                    </h1>
                    <div className={styles.meta}>
                        <span>📅 {date}</span>
                        <span>📍 {event.venue}</span>
                    </div>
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
                                <Button variant="secondary">📊 Live</Button>
                            </Link>
                            <Button variant="ghost" onClick={() => handleAction('complete')}>
                                Завершить
                            </Button>
                        </>
                    )}
                    {(event.status === 'draft' || event.status === 'active') && (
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
                        <span className={styles.statValue}>{totalMinted}</span>
                        <span className={styles.statLabel}>Продано</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={styles.statCard}>
                        <span className={styles.statValue}>{totalTickets - totalMinted}</span>
                        <span className={styles.statLabel}>Осталось</span>
                    </div>
                </Card>
                <Card noPadding>
                    <div className={styles.statCard}>
                        <span className={styles.statValue}>{event.ticketsUsed}</span>
                        <span className={styles.statLabel}>Прошли</span>
                    </div>
                </Card>
            </div>

            {/* Ticket Types */}
            <div className={styles.section}>
                <div className={styles.sectionHeader}>
                    <h2 className={styles.sectionTitle}>Типы билетов</h2>
                    {/* TODO: Add ticket type creation modal */}
                </div>
                <div className={styles.ticketTypesGrid}>
                    {ticketTypes.map((tt) => (
                        <TicketTypeCard
                            key={tt.id}
                            {...tt}
                            eventStatus={event.status}
                        />
                    ))}
                    {ticketTypes.length === 0 && (
                        <Card>
                            <div className={styles.emptyTicketTypes}>
                                Нет типов билетов. Создайте первый.
                            </div>
                        </Card>
                    )}
                </div>
            </div>

            {/* Footer Actions */}
            <div className={styles.footerActions}>
                <Link href={`/events/${id}/live`}>
                    <Button variant="secondary">📊 Scan Logs</Button>
                </Link>
                <Button variant="ghost">📥 Export CSV</Button>
                <Button variant="ghost">⚙ Настройки</Button>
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

            {/* Cancel Modal */}
            <Modal
                open={showCancel}
                onClose={() => setShowCancel(false)}
                title="⚠️ Отменить мероприятие?"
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
        </div>
    );
}
