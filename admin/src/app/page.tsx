'use client';

import React, { useState } from 'react';
import useSWR from 'swr';
import { fetcher, api } from '@/lib/api';
import { EventCard } from '@/components/features/EventCard';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/Toast';
import type { EventsResponse } from '@/types';
import styles from './page.module.css';

export default function EventsPage() {
  const { data, error, isLoading, mutate } = useSWR<EventsResponse>('/events', fetcher);
  const { toast } = useToast();
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    venue: '',
    startAt: '',
    endAt: '',
  });

  const handleCreate = async () => {
    if (!form.title || !form.venue || !form.startAt) return;
    setCreating(true);
    try {
      await api.post('/events', {
        ...form,
        network: 'devnet',
      });
      toast('success', 'Мероприятие создано');
      setShowCreate(false);
      setForm({ title: '', description: '', venue: '', startAt: '', endAt: '' });
      mutate();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Ошибка создания';
      toast('error', 'Ошибка', message);
    } finally {
      setCreating(false);
    }
  };

  const events = data?.data || [];

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>Мои мероприятия</h1>
        <Button variant="primary" onClick={() => setShowCreate(true)}>
          + Создать
        </Button>
      </div>

      {error && (
        <div className={styles.errorText}>
          Ошибка загрузки: {error.message}
        </div>
      )}

      {isLoading && (
        <div className={styles.empty}>Загрузка...</div>
      )}

      {!isLoading && events.length === 0 && !error ? (
        <div className={styles.empty}>
          <div className={styles.emptyIcon}>🎫</div>
          <h2 className={styles.emptyTitle}>Нет мероприятий</h2>
          <p className={styles.emptyText}>Создайте первое мероприятие, чтобы начать</p>
          <Button variant="primary" onClick={() => setShowCreate(true)}>
            + Создать мероприятие
          </Button>
        </div>
      ) : (
        <div className={styles.eventsGrid}>
          {events.map((event) => (
            <EventCard key={event.id} {...event} />
          ))}
        </div>
      )}

      {/* Create Event Modal */}
      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Новое мероприятие"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowCreate(false)}>
              Отмена
            </Button>
            <Button variant="primary" onClick={handleCreate} loading={creating}>
              Создать →
            </Button>
          </>
        }
      >
        <div className={styles.formGroup}>
          <Input
            label="Название"
            placeholder="DevConf Almaty 2026"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
          />
          <Input
            label="Описание"
            placeholder="Annual developer conference"
            textarea
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
          <Input
            label="Место"
            placeholder="Almaty Arena"
            value={form.venue}
            onChange={(e) => setForm({ ...form, venue: e.target.value })}
            required
          />
          <Input
            label="Дата начала"
            type="datetime-local"
            value={form.startAt}
            onChange={(e) => setForm({ ...form, startAt: e.target.value })}
            required
          />
          <Input
            label="Дата окончания"
            type="datetime-local"
            value={form.endAt}
            onChange={(e) => setForm({ ...form, endAt: e.target.value })}
          />
        </div>
      </Modal>
    </div>
  );
}
