'use client';

import React, { useState, useMemo, useCallback } from 'react';
import useSWR from 'swr';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/components/ui/Toast';
import { api, fetcher } from '@/lib/api';
import type { TicketType } from '@/types';
import styles from './PriceZoneDesigner.module.css';

// ─── Types ────────────────────────────────────────────────────

interface LayoutSeat {
    id: string;
    label: string;
    x: number;
    y: number;
}

interface LayoutRow {
    label: string;
    seats: LayoutSeat[];
}

interface LayoutSection {
    id: string;
    name: string;
    type: string;
    color: string;
    capacity?: number;
    rows: LayoutRow[];
}

interface VenueLayout {
    id: string;
    name: string;
    width: number;
    height: number;
    sections: LayoutSection[];
}

interface PriceZoneDesignerProps {
    eventId: string;
    venueId: string;
    ticketTypes: TicketType[];
    onSave?: () => void;
}

// ─── Constants ────────────────────────────────────────────────

const SEAT_RADIUS = 6;
const CATEGORY_COLORS = [
    '#6366f1', '#ec4899', '#f59e0b', '#10b981', '#ef4444',
    '#8b5cf6', '#06b6d4', '#f97316', '#14b8a6', '#e11d48',
];

// ─── Component ────────────────────────────────────────────────

export function PriceZoneDesigner({
    eventId,
    venueId,
    ticketTypes,
    onSave,
}: Readonly<PriceZoneDesignerProps>) {
    const { toast } = useToast();

    // Fetch venue layout
    const { data: layout } = useSWR<VenueLayout>(
        `/venues/${venueId}/layout`,
        fetcher,
    );

    // Active ticket type for painting
    const [activeTypeId, setActiveTypeId] = useState<string | null>(null);

    // Map: seatId → ticketTypeId
    const [seatAssignments, setSeatAssignments] = useState<Map<string, string>>(new Map());

    // Saving state
    const [saving, setSaving] = useState(false);

    // Selection mode
    const [mode, setMode] = useState<'row' | 'seat'>('row');

    // Color map for ticket types
    const typeColorMap = useMemo(() => {
        const map = new Map<string, string>();
        ticketTypes.forEach((tt, i) => {
            map.set(tt.id, CATEGORY_COLORS[i % CATEGORY_COLORS.length]);
        });
        return map;
    }, [ticketTypes]);

    // Build flat seat info for tooltip
    const seatInfoMap = useMemo(() => {
        if (!layout) return new Map<string, { section: string; row: string; seat: string }>();
        const map = new Map<string, { section: string; row: string; seat: string }>();
        for (const sec of layout.sections) {
            if (sec.type === 'standing') continue; // standing sections don't have individual seats
            for (const row of sec.rows) {
                for (const seat of row.seats) {
                    map.set(seat.id, {
                        section: sec.name,
                        row: row.label,
                        seat: seat.label,
                    });
                }
            }
        }
        return map;
    }, [layout]);

    // Initialize assignments from existing ticket type zones
    // (runs once when layout is loaded)
    useMemo(() => {
        if (!layout) return;
        const newMap = new Map<string, string>();

        for (const tt of ticketTypes) {
            if (!tt.zones?.length) continue;

            for (const zone of tt.zones) {
                for (const sec of layout.sections) {
                    if (sec.id !== zone.sectionId) continue;

                    for (const row of sec.rows) {
                        // Row range filter
                        if (zone.rowFrom !== null && zone.rowFrom !== undefined) {
                            const rn = Number.parseInt(row.label, 10);
                            const from = Number.parseInt(zone.rowFrom, 10);
                            const to = Number.parseInt(zone.rowTo ?? zone.rowFrom, 10);
                            if (!isNaN(rn) && !isNaN(from) && !isNaN(to)) {
                                if (rn < from || rn > to) continue;
                            } else {
                                // String comparison for non-numeric row labels
                                if (row.label < zone.rowFrom) continue;
                                if (zone.rowTo && row.label > zone.rowTo) continue;
                            }
                        }

                        for (const seat of row.seats) {
                            // Seat range filter
                            if (zone.seatFrom !== null && zone.seatFrom !== undefined && zone.seatTo !== null && zone.seatTo !== undefined) {
                                const sIdx = Number.parseInt(seat.label, 10);
                                if (!isNaN(sIdx) && (sIdx < zone.seatFrom || sIdx > zone.seatTo)) continue;
                            }
                            newMap.set(seat.id, tt.id);
                        }
                    }
                }
            }
        }

        if (newMap.size > 0) {
            setSeatAssignments(newMap);
        }
    }, [layout, ticketTypes]);

    // ─── Click handlers ────────────────────────────────

    const handleRowClick = useCallback((sectionId: string, rowLabel: string) => {
        if (!activeTypeId || !layout) return;

        setSeatAssignments(prev => {
            const next = new Map(prev);
            const section = layout.sections.find(s => s.id === sectionId);
            if (!section) return prev;

            const row = section.rows.find(r => r.label === rowLabel);
            if (!row) return prev;

            // Toggle: if ALL seats in row already assigned to this type, unassign them
            const allAssigned = row.seats.every(s => next.get(s.id) === activeTypeId);

            for (const seat of row.seats) {
                if (allAssigned) {
                    next.delete(seat.id);
                } else {
                    next.set(seat.id, activeTypeId);
                }
            }
            return next;
        });
    }, [activeTypeId, layout]);

    const handleSeatClick = useCallback((seatId: string) => {
        if (!activeTypeId) return;

        setSeatAssignments(prev => {
            const next = new Map(prev);
            if (next.get(seatId) === activeTypeId) {
                next.delete(seatId);
            } else {
                next.set(seatId, activeTypeId);
            }
            return next;
        });
    }, [activeTypeId]);

    // Standing section assignment: sectionId → ticketTypeId
    const [standingAssignments, setStandingAssignments] = useState<Map<string, string>>(new Map());

    // Initialize standing assignments from existing zones
    useMemo(() => {
        if (!layout) return;
        const newMap = new Map<string, string>();
        for (const tt of ticketTypes) {
            if (!tt.zones?.length) continue;
            for (const zone of tt.zones) {
                const sec = layout.sections.find(s => s.id === zone.sectionId && s.type === 'standing');
                if (sec && !zone.rowFrom) {
                    newMap.set(sec.id, tt.id);
                }
            }
        }
        if (newMap.size > 0) setStandingAssignments(newMap);
    }, [layout, ticketTypes]);

    const handleStandingSectionClick = useCallback((sectionId: string) => {
        if (!activeTypeId) return;
        setStandingAssignments(prev => {
            const next = new Map(prev);
            if (next.get(sectionId) === activeTypeId) {
                next.delete(sectionId);
            } else {
                next.set(sectionId, activeTypeId);
            }
            return next;
        });
    }, [activeTypeId]);

    // ─── Save ──────────────────────────────────────────

    const handleSave = useCallback(async () => {
        if (!layout) return;
        setSaving(true);

        try {
            // Group assignments by ticketTypeId → build zone selectors
            const typeToSeats = new Map<string, Set<string>>();
            for (const [seatId, typeId] of seatAssignments) {
                if (!typeToSeats.has(typeId)) typeToSeats.set(typeId, new Set());
                typeToSeats.get(typeId)!.add(seatId);
            }

            // For each ticket type, build optimized zone selectors + auto-set maxSupply
            for (const tt of ticketTypes) {
                const assignedSeats = typeToSeats.get(tt.id);
                const seatCount = assignedSeats?.size ?? 0;
                const zones = buildZoneSelectors(layout, tt.id, assignedSeats ?? new Set());

                // Add standing section capacity to seatCount
                let standingCount = 0;
                if (layout) {
                    for (const sec of layout.sections) {
                        if (sec.type === 'standing' && standingAssignments.get(sec.id) === tt.id) {
                            zones.push({ sectionId: sec.id });
                            standingCount += sec.capacity ?? 0;
                        }
                    }
                }
                const totalCount = seatCount + standingCount;

                await api.patch(`/events/${eventId}/ticket-types/${tt.id}`, {
                    zones: zones.length > 0 ? zones : [],
                    maxSupply: totalCount > 0 ? totalCount : undefined,
                });
            }

            toast('success', 'Ценовые зоны сохранены');
            onSave?.();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Ошибка';
            toast('error', 'Ошибка сохранения', msg);
        } finally {
            setSaving(false);
        }
    }, [layout, seatAssignments, standingAssignments, ticketTypes, eventId, toast, onSave]);

    // ─── Stats ─────────────────────────────────────────

    const stats = useMemo(() => {
        // Standing capacity
        let standingTotal = 0;
        let standingAssigned = 0;
        if (layout) {
            for (const sec of layout.sections) {
                if (sec.type === 'standing') {
                    const cap = sec.capacity ?? 0;
                    standingTotal += cap;
                    if (standingAssignments.has(sec.id)) {
                        standingAssigned += cap;
                    }
                }
            }
        }
        const total = seatInfoMap.size + standingTotal;
        const assigned = seatAssignments.size + standingAssigned;
        const unassigned = total - assigned;
        const byType = new Map<string, number>();
        for (const typeId of seatAssignments.values()) {
            byType.set(typeId, (byType.get(typeId) ?? 0) + 1);
        }
        // Add standing to byType
        if (layout) {
            for (const sec of layout.sections) {
                if (sec.type === 'standing' && standingAssignments.has(sec.id)) {
                    const typeId = standingAssignments.get(sec.id)!;
                    byType.set(typeId, (byType.get(typeId) ?? 0) + (sec.capacity ?? 0));
                }
            }
        }
        return { total, assigned, unassigned, byType };
    }, [seatInfoMap, seatAssignments, standingAssignments, layout]);

    // ─── Render ────────────────────────────────────────

    if (!layout) {
        return <div className={styles.loading}>Загрузка ситмапы...</div>;
    }

    const viewBox = `0 0 ${layout.width} ${layout.height}`;

    return (
        <div className={styles.designer}>
            {/* Sidebar */}
            <div className={styles.sidebar}>
                <div className={styles.sidebarHeader}>
                    <h3 className={styles.sidebarTitle}>Ценовые категории</h3>
                </div>

                <div className={styles.modeToggle}>
                    <button
                        className={`${styles.modeBtn} ${mode === 'row' ? styles.active : ''}`}
                        onClick={() => setMode('row')}
                    >
                        Ряд
                    </button>
                    <button
                        className={`${styles.modeBtn} ${mode === 'seat' ? styles.active : ''}`}
                        onClick={() => setMode('seat')}
                    >
                        Место
                    </button>
                </div>

                <div className={styles.typeList}>
                    {ticketTypes.map(tt => {
                        const color = typeColorMap.get(tt.id) ?? '#888';
                        const isActive = activeTypeId === tt.id;
                        const count = stats.byType.get(tt.id) ?? 0;

                        return (
                            <button
                                key={tt.id}
                                className={`${styles.typeItem} ${isActive ? styles.typeActive : ''}`}
                                onClick={() => setActiveTypeId(isActive ? null : tt.id)}
                                style={{ borderColor: isActive ? color : 'transparent' }}
                            >
                                <span className={styles.typeDot} style={{ backgroundColor: color }} />
                                <div className={styles.typeInfo}>
                                    <span className={styles.typeName}>{tt.name}</span>
                                    <span className={styles.typePrice}>
                                        {tt.priceFiat?.toLocaleString()} ₸
                                    </span>
                                </div>
                                <Badge variant="draft" dot={false}>{count}</Badge>
                            </button>
                        );
                    })}
                </div>

                {ticketTypes.length === 0 && (
                    <div className={styles.emptyNote}>
                        Сначала создайте типы билетов
                    </div>
                )}

                <div className={styles.statsBlock}>
                    <div className={styles.statRow}>
                        <span>Всего мест</span>
                        <strong>{stats.total}</strong>
                    </div>
                    <div className={styles.statRow}>
                        <span>Назначено</span>
                        <strong>{stats.assigned}</strong>
                    </div>
                    <div className={styles.statRow}>
                        <span className={stats.unassigned > 0 ? styles.warn : ''}>
                            Без цены
                        </span>
                        <strong className={stats.unassigned > 0 ? styles.warn : ''}>
                            {stats.unassigned}
                        </strong>
                    </div>
                </div>

                <Button
                    variant="primary"
                    onClick={handleSave}
                    loading={saving}
                    disabled={ticketTypes.length === 0}
                >
                    💾 Сохранить зоны
                </Button>
            </div>

            {/* SVG Seatmap */}
            <div className={styles.mapContainer}>
                <svg
                    viewBox={viewBox}
                    className={styles.svg}
                    xmlns="http://www.w3.org/2000/svg"
                >
                    {layout.sections.map(section => {
                        // Standing sections: render a clickable zone rectangle
                        if (section.type === 'standing') {
                            // Use rows' seat coordinates for bounding box
                            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                            for (const row of section.rows) {
                                for (const seat of row.seats) {
                                    if (seat.x < minX) minX = seat.x;
                                    if (seat.y < minY) minY = seat.y;
                                    if (seat.x > maxX) maxX = seat.x;
                                    if (seat.y > maxY) maxY = seat.y;
                                }
                            }
                            // Fallback if no seats exist
                            if (!Number.isFinite(minX)) {
                                minX = 100; minY = 100; maxX = 300; maxY = 200;
                            }
                            const pad = 15;
                            const assignedTypeId = standingAssignments.get(section.id);
                            const zoneColor = assignedTypeId
                                ? typeColorMap.get(assignedTypeId) ?? '#888'
                                : section.color ?? '#374151';

                            return (
                                <g
                                    key={section.id}
                                    className={activeTypeId ? styles.seatClickable : ''}
                                    onClick={() => handleStandingSectionClick(section.id)}
                                    style={{ cursor: activeTypeId ? 'pointer' : 'default' }}
                                >
                                    <rect
                                        x={minX - pad}
                                        y={minY - pad}
                                        width={maxX - minX + pad * 2}
                                        height={maxY - minY + pad * 2}
                                        rx={8}
                                        fill={zoneColor}
                                        opacity={assignedTypeId ? 0.35 : 0.15}
                                        stroke={zoneColor}
                                        strokeWidth={assignedTypeId ? 2 : 1}
                                        strokeDasharray={assignedTypeId ? 'none' : '6 3'}
                                    />
                                    <text
                                        x={(minX + maxX) / 2}
                                        y={(minY + maxY) / 2 - 6}
                                        textAnchor="middle"
                                        fill="white"
                                        fontSize="11"
                                        fontWeight="600"
                                    >
                                        {section.name}
                                    </text>
                                    <text
                                        x={(minX + maxX) / 2}
                                        y={(minY + maxY) / 2 + 10}
                                        textAnchor="middle"
                                        fill="white"
                                        fontSize="9"
                                        opacity="0.7"
                                    >
                                        Стоячая зона ({section.capacity ?? 0})
                                        {assignedTypeId ? ` — ${ticketTypes.find(t => t.id === assignedTypeId)?.name ?? ''}` : ''}
                                    </text>
                                    <title>
                                        {section.name} — Стоячая зона ({section.capacity ?? 0})
                                        {assignedTypeId
                                            ? ` — ${ticketTypes.find(t => t.id === assignedTypeId)?.name ?? ''}`
                                            : ' — без категории'}
                                    </title>
                                </g>
                            );
                        }

                        // Seated sections: render individual seats
                        return (
                            <g key={section.id}>
                                {section.rows.map(row => (
                                    <g key={`${section.id}-${row.label}`}>
                                        {/* Row label (clickable in row mode) */}
                                        {row.seats.length > 0 && (
                                            <text
                                                x={Math.min(...row.seats.map(s => s.x)) - 20}
                                                y={row.seats[0].y + 4}
                                                className={`${styles.rowLabel} ${mode === 'row' && activeTypeId ? styles.rowClickable : ''}`}
                                                onClick={() => mode === 'row' && handleRowClick(section.id, row.label)}
                                            >
                                                {row.label}
                                            </text>
                                        )}

                                        {/* Seats */}
                                        {row.seats.map(seat => {
                                            const assignedTypeId = seatAssignments.get(seat.id);
                                            const seatColor = assignedTypeId
                                                ? typeColorMap.get(assignedTypeId) ?? '#888'
                                                : '#374151'; // unassigned gray

                                            return (
                                                <circle
                                                    key={seat.id}
                                                    cx={seat.x}
                                                    cy={seat.y}
                                                    r={SEAT_RADIUS}
                                                    fill={seatColor}
                                                    opacity={assignedTypeId ? 0.9 : 0.3}
                                                    className={`${styles.seat} ${mode === 'seat' && activeTypeId ? styles.seatClickable : ''
                                                        }`}
                                                    onClick={() => {
                                                        if (mode === 'seat') {
                                                            handleSeatClick(seat.id);
                                                        } else {
                                                            handleRowClick(section.id, row.label);
                                                        }
                                                    }}
                                                >
                                                    <title>
                                                        {section.name} ряд {row.label} место {seat.label}
                                                        {assignedTypeId
                                                            ? ` — ${ticketTypes.find(t => t.id === assignedTypeId)?.name ?? ''}`
                                                            : ' — без категории'}
                                                    </title>
                                                </circle>
                                            );
                                        })}
                                    </g>
                                ))}
                            </g>
                        );
                    })}
                </svg>

                {!activeTypeId && ticketTypes.length > 0 && (
                    <div className={styles.hint}>
                        ← Выберите категорию слева, затем кликайте по рядам или местам
                    </div>
                )}
            </div>
        </div>
    );
}

// ─── Zone Selector Builder ────────────────────────────────────

/**
 * Build optimized zone selectors from seat assignments.
 * Groups by section → row → tries to merge consecutive rows into ranges.
 */
function buildZoneSelectors(
    layout: VenueLayout,
    ticketTypeId: string,
    assignedSeats: Set<string>,
): { sectionId: string; rowFrom?: string; rowTo?: string; seatFrom?: number; seatTo?: number }[] {
    const zones: { sectionId: string; rowFrom?: string; rowTo?: string; seatFrom?: number; seatTo?: number }[] = [];

    for (const section of layout.sections) {
        // Count assigned vs total per row
        const rowData: { label: string; assignedCount: number; totalCount: number }[] = [];
        let sectionAssigned = 0;
        let sectionTotal = 0;

        for (const row of section.rows) {
            let assigned = 0;
            for (const seat of row.seats) {
                if (assignedSeats.has(seat.id)) assigned++;
            }
            rowData.push({ label: row.label, assignedCount: assigned, totalCount: row.seats.length });
            sectionAssigned += assigned;
            sectionTotal += row.seats.length;
        }

        if (sectionAssigned === 0) continue;

        // If entire section assigned → single zone
        if (sectionAssigned === sectionTotal) {
            zones.push({ sectionId: section.id });
            continue;
        }

        // Group consecutive fully-assigned rows
        let rangeStart: string | null = null;
        let rangePrev: string | null = null;

        for (const rd of rowData) {
            const isFullRow = rd.assignedCount === rd.totalCount && rd.assignedCount > 0;

            if (isFullRow) {
                if (rangeStart === null) {
                    rangeStart = rd.label;
                }
                rangePrev = rd.label;
            } else {
                // Flush range
                if (rangeStart !== null) {
                    zones.push({
                        sectionId: section.id,
                        rowFrom: rangeStart,
                        rowTo: rangePrev!,
                    });
                    rangeStart = null;
                    rangePrev = null;
                }

                // Partial row — individual seats
                if (rd.assignedCount > 0) {
                    const row = section.rows.find(r => r.label === rd.label);
                    if (row) {
                        const assigned = row.seats
                            .filter(s => assignedSeats.has(s.id))
                            .map(s => Number.parseInt(s.label, 10))
                            .filter(n => !isNaN(n))
                            .sort((a, b) => a - b);

                        if (assigned.length > 0) {
                            // Merge consecutive seat numbers into ranges
                            let sFrom = assigned[0];
                            let sPrev = assigned[0];
                            for (let i = 1; i <= assigned.length; i++) {
                                if (i < assigned.length && assigned[i] === sPrev + 1) {
                                    sPrev = assigned[i];
                                } else {
                                    zones.push({
                                        sectionId: section.id,
                                        rowFrom: rd.label,
                                        rowTo: rd.label,
                                        seatFrom: sFrom,
                                        seatTo: sPrev,
                                    });
                                    if (i < assigned.length) {
                                        sFrom = assigned[i];
                                        sPrev = assigned[i];
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        // Flush remaining range
        if (rangeStart !== null) {
            zones.push({
                sectionId: section.id,
                rowFrom: rangeStart,
                rowTo: rangePrev!,
            });
        }
    }

    return zones;
}
