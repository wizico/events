'use client';

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import type { VenueLayoutDto, SeatStatus, SeatAvailabilityDto } from '@/lib/types';
import { fetchSeatAvailability, lockSeat, unlockSeat } from '@/lib/api';
import SeatNode from './SeatNode';
import SeatLegend from './SeatLegend';
import SeatTooltip from './SeatTooltip';
import ZoomPanControls from './ZoomPanControls';
import MiniMap from './MiniMap';
import { useSeatmap } from './useSeatmap';
import { useSeatSocket } from './useSeatSocket';
import styles from './Seatmap.module.css';

const SEAT_RADIUS = 6;

interface SeatInfo {
    seatId: string; // UUID from backend
    sectionId: string;
    sectionName: string;
    rowLabel: string;
    seatLabel: string;
    x: number;
    y: number;
}

interface SeatmapViewerProps {
    venueId: string;
    eventId: string;
    layout: VenueLayoutDto;
    width?: number;
    height?: number;
    onSeatSelect?: (seat: {
        seatId: string;
        sectionName: string;
        rowLabel: string;
        seatLabel: string;
    } | null) => void;
}

export default function SeatmapViewer({
    venueId,
    eventId,
    layout,
    width = 1200,
    height = 800,
    onSeatSelect,
}: SeatmapViewerProps) {
    const [availability, setAvailability] = useState<Record<string, SeatStatus>>({});
    const [selectedSeatId, setSelectedSeatId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [tooltip, setTooltip] = useState<{
        visible: boolean;
        x: number;
        y: number;
        seatId: string;
    }>({
        visible: false,
        x: 0,
        y: 0,
        seatId: '',
    });

    const sessionId = useRef(
        typeof crypto !== 'undefined' ? crypto.randomUUID() : Math.random().toString(36).slice(2),
    );

    // FIX M5: use refs for callback values to avoid stale closures
    const availabilityRef = useRef(availability);
    availabilityRef.current = availability;
    const selectedSeatIdRef = useRef(selectedSeatId);
    selectedSeatIdRef.current = selectedSeatId;

    // Build a flat lookup of all seats by UUID (FIX C1: use seat.id from backend)
    const seatMap = useMemo(() => {
        const map = new Map<string, SeatInfo>();
        const sections = Array.isArray(layout.sections) ? layout.sections : [];
        for (const section of sections) {
            for (const row of section.rows) {
                for (const seat of row.seats) {
                    map.set(seat.id, {
                        seatId: seat.id,
                        sectionId: section.id,
                        sectionName: section.name,
                        rowLabel: row.label,
                        seatLabel: seat.label,
                        x: seat.x,
                        y: seat.y,
                    });
                }
            }
        }
        return map;
    }, [layout]);

    const totalSeats = seatMap.size;

    // Zoom/pan
    const {
        svgViewBox,
        effectiveViewBox,
        zoomIn,
        zoomOut,
        resetView,
        handlers,
        viewportRef,
    } = useSeatmap(width, height);

    // WebSocket real-time updates
    const { consumeUpdates } = useSeatSocket({
        venueId,
        eventId,
        enabled: true,
        onUpdates: useCallback((batch: { seatId: string; status: SeatStatus }[]) => {
            setAvailability((prev) => {
                const next = { ...prev };
                for (const u of batch) {
                    // Don't overwrite our own selection
                    if (u.seatId === selectedSeatIdRef.current && u.status === 'locked') continue;
                    next[u.seatId] = u.status;
                }
                return next;
            });
        }, []),
    });

    // Load initial availability
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        fetchSeatAvailability(venueId, eventId)
            .then((data: SeatAvailabilityDto) => {
                if (cancelled) return;
                setAvailability(data.seats);
            })
            .catch(() => {
                // Fallback: all seats available
                if (cancelled) return;
                const fallback: Record<string, SeatStatus> = {};
                seatMap.forEach((_, key) => {
                    fallback[key] = 'available';
                });
                setAvailability(fallback);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [venueId, eventId, seatMap]);

    // FIX M5: stable seat click handler using refs instead of state deps
    const handleSeatClick = useCallback(
        async (seatId: string) => {
            const currentStatus = availabilityRef.current[seatId] ?? 'available';
            if (currentStatus !== 'available' && currentStatus !== 'selected') return;

            const prevSelected = selectedSeatIdRef.current;

            // Deselect old seat
            if (prevSelected && prevSelected !== seatId) {
                setAvailability((prev) => ({ ...prev, [prevSelected]: 'available' }));
                try {
                    await unlockSeat(venueId, eventId, prevSelected, sessionId.current);
                } catch { /* ignore unlock errors */ }
            }

            if (currentStatus === 'selected') {
                // Deselect
                setSelectedSeatId(null);
                setAvailability((prev) => ({ ...prev, [seatId]: 'available' }));
                onSeatSelect?.(null);
                try {
                    await unlockSeat(venueId, eventId, seatId, sessionId.current);
                } catch { /* ignore */ }
            } else {
                // Select + lock
                setSelectedSeatId(seatId);
                setAvailability((prev) => ({ ...prev, [seatId]: 'selected' }));
                const info = seatMap.get(seatId);
                if (info) {
                    onSeatSelect?.({
                        seatId,
                        sectionName: info.sectionName,
                        rowLabel: info.rowLabel,
                        seatLabel: info.seatLabel,
                    });
                }
                try {
                    await lockSeat(venueId, eventId, seatId, sessionId.current);
                } catch {
                    // Lock failed (someone else got it)
                    setAvailability((prev) => ({ ...prev, [seatId]: 'locked' }));
                    setSelectedSeatId(null);
                    onSeatSelect?.(null);
                }
            }
        },
        [venueId, eventId, seatMap, onSeatSelect],
    );

    const handleHover = useCallback((seatId: string, x: number, y: number) => {
        setTooltip({ visible: true, x, y, seatId });
    }, []);

    const handleLeave = useCallback(() => {
        setTooltip((prev) => ({ ...prev, visible: false }));
    }, []);

    if (loading) {
        return (
            <div className={styles.seatmapWrapper}>
                <div className={styles.loading}>
                    <div className={styles.loadingSpinner} />
                    Загрузка схемы зала…
                </div>
            </div>
        );
    }

    const hoveredSeat = tooltip.seatId ? seatMap.get(tooltip.seatId) : null;
    const selectedSeat = selectedSeatId ? seatMap.get(selectedSeatId) : null;

    return (
        <div className={styles.seatmapWrapper}>
            {/* Tooltip */}
            <SeatTooltip
                visible={tooltip.visible && !!hoveredSeat}
                x={tooltip.x}
                y={tooltip.y - 60}
                sectionName={hoveredSeat?.sectionName ?? ''}
                rowLabel={hoveredSeat?.rowLabel ?? ''}
                seatLabel={hoveredSeat?.seatLabel ?? ''}
            />

            {/* SVG Viewport */}
            <div
                ref={viewportRef}
                className={styles.seatmapViewport}
                {...handlers}
            >
                <svg
                    className={styles.seatmapSvg}
                    viewBox={svgViewBox}
                    preserveAspectRatio="xMidYMid meet"
                >
                    {/* Stage */}
                    <rect
                        className={styles.stage}
                        x={width / 2 - 100}
                        y={20}
                        width={200}
                        height={40}
                    />
                    <text className={styles.stageLabel} x={width / 2} y={46}>
                        СЦЕНА
                    </text>

                    {/* Sections */}
                    {(layout.sections ?? []).map((section) => {
                        if (section.rows.length === 0) return null;

                        return (
                            <g key={section.id}>
                                {/* Section label */}
                                {section.rows[0] && section.rows[0].seats[0] && (
                                    <text
                                        className={styles.sectionLabel}
                                        x={
                                            section.rows[0].seats.reduce(
                                                (sum, s) => sum + s.x,
                                                0,
                                            ) / section.rows[0].seats.length
                                        }
                                        y={
                                            Math.min(
                                                ...section.rows.flatMap((r) =>
                                                    r.seats.map((s) => s.y),
                                                ),
                                            ) - 12
                                        }
                                    >
                                        {section.name}
                                    </text>
                                )}

                                {/* Seats — FIX C1: use seat.id (UUID) */}
                                {section.type === 'seated' &&
                                    section.rows.map((row) =>
                                        row.seats.map((seat) => {
                                            const status: SeatStatus =
                                                availability[seat.id] ??
                                                (seat.isDisabled ? 'disabled' : 'available');

                                            return (
                                                <SeatNode
                                                    key={seat.id}
                                                    cx={seat.x}
                                                    cy={seat.y}
                                                    r={SEAT_RADIUS}
                                                    status={status}
                                                    seatId={seat.id}
                                                    label={seat.label}
                                                    rowLabel={row.label}
                                                    sectionName={section.name}
                                                    onClick={handleSeatClick}
                                                    onHover={handleHover}
                                                    onLeave={handleLeave}
                                                />
                                            );
                                        }),
                                    )}
                            </g>
                        );
                    })}
                </svg>

                {/* Zoom Controls */}
                <ZoomPanControls
                    onZoomIn={zoomIn}
                    onZoomOut={zoomOut}
                    onReset={resetView}
                />

                {/* MiniMap (only for large venues) */}
                {totalSeats > 1000 && (
                    <MiniMap
                        layout={layout}
                        width={width}
                        height={height}
                        viewBox={effectiveViewBox}
                    />
                )}
            </div>

            {/* Legend */}
            <SeatLegend />

            {/* Selected Seat CTA */}
            {selectedSeat && (
                <div className={styles.seatCta}>
                    <div className={styles.seatCtaInfo}>
                        <span className={styles.seatCtaLabel}>
                            {selectedSeat.sectionName} — Ряд {selectedSeat.rowLabel}, Место{' '}
                            {selectedSeat.seatLabel}
                        </span>
                        <span className={styles.seatCtaPrice}>Выбрано место</span>
                    </div>
                    <button className={styles.seatCtaBtn}>Перейти к оплате →</button>
                </div>
            )}
        </div>
    );
}
