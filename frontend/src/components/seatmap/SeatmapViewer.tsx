'use client';

import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import type { VenueLayoutDto, SeatStatus, SeatAvailabilityDto, PublicTicketTypeDto } from '@/lib/types';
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

export interface SelectedSeatInfo {
    seatId: string;
    sectionName: string;
    rowLabel: string;
    seatLabel: string;
    price: number;
    ticketTypeId: string;
    isStanding?: boolean;
    quantity?: number;
}

interface SeatmapViewerProps {
    venueId: string;
    eventId: string;
    layout: VenueLayoutDto;
    width?: number;
    height?: number;
    maxSeats?: number;
    ticketTypes?: PublicTicketTypeDto[];
    onSeatsChange?: (seats: SelectedSeatInfo[]) => void;
    onStandingChange?: (standing: { sectionId: string; sectionName: string; ticketTypeId: string; price: number; quantity: number }[]) => void;
}

const MAX_SEATS_DEFAULT = 10;

export default function SeatmapViewer({
    venueId,
    eventId,
    layout,
    width = 1200,
    height = 800,
    maxSeats = MAX_SEATS_DEFAULT,
    ticketTypes = [],
    onSeatsChange,
    onStandingChange,
}: Readonly<SeatmapViewerProps>) {
    const [availability, setAvailability] = useState<Record<string, SeatStatus>>({});
    const [selectedSeatIds, setSelectedSeatIds] = useState<Set<string>>(new Set());
    // Standing zone quantity: sectionId → quantity
    const [standingQuantities, setStandingQuantities] = useState<Map<string, number>>(new Map());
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
        typeof window !== 'undefined'
            ? (localStorage.getItem('seatmap_session_id') ?? (() => {
                const id = crypto.randomUUID();
                localStorage.setItem('seatmap_session_id', id);
                return id;
            })())
            : crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2),
    );

    // FIX M5: use refs for callback values to avoid stale closures
    const availabilityRef = useRef(availability);
    availabilityRef.current = availability;
    const selectedSeatIdsRef = useRef(selectedSeatIds);
    selectedSeatIdsRef.current = selectedSeatIds;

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
                    // Don't overwrite our own selections
                    if (selectedSeatIdsRef.current.has(u.seatId) && u.status === 'locked') continue;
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

    // Emit seats array when selection changes
    // Use a ref to access seatPriceMap which may be computed after this callback
    const seatPriceMapRef = useRef(new Map<string, number>());
    const seatTicketTypeMapRef = useRef(new Map<string, string>());

    const emitSeats = useCallback((ids: Set<string>) => {
        const seats: SelectedSeatInfo[] = [];
        for (const id of ids) {
            const info = seatMap.get(id);
            if (info) seats.push({
                seatId: id,
                sectionName: info.sectionName,
                rowLabel: info.rowLabel,
                seatLabel: info.seatLabel,
                price: seatPriceMapRef.current.get(id) ?? 0,
                ticketTypeId: seatTicketTypeMapRef.current.get(id) ?? '',
            });
        }
        onSeatsChange?.(seats);
    }, [seatMap, onSeatsChange]);

    // Emit standing zone changes
    const emitStanding = useCallback((quantities: Map<string, number>) => {
        const sections = layout.sections ?? [];
        const standing = Array.from(quantities.entries())
            .filter(([, qty]) => qty > 0)
            .map(([sectionId, quantity]) => {
                const sec = sections.find(s => s.id === sectionId);
                const tt = ticketTypes.find(t => t.id === sec?.ticketTypeId);
                return {
                    sectionId,
                    sectionName: sec?.name ?? '',
                    ticketTypeId: tt?.id ?? sec?.ticketTypeId ?? '',
                    price: tt?.priceFiat ?? 0,
                    quantity,
                };
            });
        onStandingChange?.(standing);
    }, [layout.sections, ticketTypes, onStandingChange]);

    const handleStandingIncrement = useCallback((sectionId: string, maxCap: number) => {
        setStandingQuantities(prev => {
            const next = new Map(prev);
            const current = next.get(sectionId) ?? 0;
            if (current < Math.min(maxCap, maxSeats)) {
                next.set(sectionId, current + 1);
            }
            emitStanding(next);
            return next;
        });
    }, [maxSeats, emitStanding]);

    const handleStandingDecrement = useCallback((sectionId: string) => {
        setStandingQuantities(prev => {
            const next = new Map(prev);
            const current = next.get(sectionId) ?? 0;
            if (current > 0) {
                next.set(sectionId, current - 1);
            }
            emitStanding(next);
            return next;
        });
    }, [emitStanding]);

    // Multi-select click handler
    const handleSeatClick = useCallback(
        async (seatId: string) => {
            const currentStatus = availabilityRef.current[seatId] ?? 'available';
            if (currentStatus !== 'available' && currentStatus !== 'selected') return;

            if (currentStatus === 'selected') {
                // Deselect this seat
                setSelectedSeatIds(prev => {
                    const next = new Set(prev);
                    next.delete(seatId);
                    emitSeats(next);
                    return next;
                });
                setAvailability(prev => ({ ...prev, [seatId]: 'available' }));
                try {
                    await unlockSeat(venueId, eventId, seatId, sessionId.current);
                } catch { /* ignore */ }
            } else {
                // Check max seats limit
                if (selectedSeatIdsRef.current.size >= maxSeats) return;

                // Select + lock
                setSelectedSeatIds(prev => {
                    const next = new Set(prev);
                    next.add(seatId);
                    emitSeats(next);
                    return next;
                });
                setAvailability(prev => ({ ...prev, [seatId]: 'selected' }));
                try {
                    await lockSeat(venueId, eventId, seatId, sessionId.current);
                } catch {
                    // Lock failed — revert
                    setAvailability(prev => ({ ...prev, [seatId]: 'locked' }));
                    setSelectedSeatIds(prev => {
                        const next = new Set(prev);
                        next.delete(seatId);
                        emitSeats(next);
                        return next;
                    });
                }
            }
        },
        [venueId, eventId, maxSeats, emitSeats],
    );

    const handleHover = useCallback((seatId: string, x: number, y: number) => {
        setTooltip({ visible: true, x, y, seatId });
    }, []);

    const handleLeave = useCallback(() => {
        setTooltip((prev) => ({ ...prev, visible: false }));
    }, []);

    // Build seatId → price and seatId → ticketTypeId lookups (must be before any early return)
    // m2: return both maps, assign refs outside useMemo (no side-effects in memo)
    const { seatPriceMap, seatTicketTypeMap } = useMemo(() => {
        const priceMap = new Map<string, number>();
        const ttMap = new Map<string, string>();
        if (ticketTypes.length === 0) return { seatPriceMap: priceMap, seatTicketTypeMap: ttMap };

        // For each seat, find the matching zone/ticket type
        for (const [seatId, seat] of seatMap) {
            for (const tt of ticketTypes) {
                if (tt.priceFiat == null) continue;
                for (const zone of tt.zones ?? []) {
                    if (zone.sectionId !== seat.sectionId) continue;

                    // If no row range specified → whole section matches
                    if (!zone.rowFrom) {
                        priceMap.set(seatId, tt.priceFiat);
                        ttMap.set(seatId, tt.id);
                        break;
                    }

                    // Check row range (numeric comparison)
                    const rowNum = Number.parseInt(seat.rowLabel, 10);
                    const zoneRowFrom = Number.parseInt(zone.rowFrom, 10);
                    const zoneRowTo = Number.parseInt(zone.rowTo ?? zone.rowFrom, 10);
                    if (isNaN(rowNum) || rowNum < zoneRowFrom || rowNum > zoneRowTo) continue;

                    // If no seat range → whole row matches
                    if (zone.seatFrom == null) {
                        priceMap.set(seatId, tt.priceFiat);
                        ttMap.set(seatId, tt.id);
                        break;
                    }

                    // Check seat range
                    const seatNum = Number.parseInt(seat.seatLabel, 10);
                    if (!isNaN(seatNum) && seatNum >= zone.seatFrom && seatNum <= (zone.seatTo ?? zone.seatFrom)) {
                        priceMap.set(seatId, tt.priceFiat);
                        ttMap.set(seatId, tt.id);
                        break;
                    }
                }
                if (priceMap.has(seatId)) break; // first match wins
            }
        }
        return { seatPriceMap: priceMap, seatTicketTypeMap: ttMap };
    }, [seatMap, ticketTypes]);
    seatPriceMapRef.current = seatPriceMap;
    seatTicketTypeMapRef.current = seatTicketTypeMap;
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
    const selectedCount = selectedSeatIds.size;
    const hoveredPrice = hoveredSeat ? seatPriceMap.get(tooltip.seatId) : undefined;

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
                price={hoveredPrice != null ? `${hoveredPrice.toLocaleString()} ₸` : undefined}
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
                        // Standing sections: render a zone rectangle
                        if (section.type === 'standing') {
                            // Calculate bounding box from row seats (layout coordinates)
                            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                            for (const row of section.rows) {
                                for (const seat of row.seats) {
                                    if (seat.x < minX) minX = seat.x;
                                    if (seat.y < minY) minY = seat.y;
                                    if (seat.x > maxX) maxX = seat.x;
                                    if (seat.y > maxY) maxY = seat.y;
                                }
                            }
                            // Fallback if no coordinate data available
                            if (!Number.isFinite(minX)) {
                                minX = width / 2 - 150;
                                minY = height / 2 - 50;
                                maxX = width / 2 + 150;
                                maxY = height / 2 + 50;
                            }
                            const pad = 15;
                            const cap = section.capacity ?? 0;
                            const qty = standingQuantities.get(section.id) ?? 0;
                            const hasSelection = qty > 0;

                            // Find matching ticket type for price info
                            const tt = ticketTypes.find(t => t.id === section.ticketTypeId);
                            const zoneColor = section.color ?? '#6366f1';
                            const rectX = minX - pad;
                            const rectY = minY - pad;
                            const rectW = maxX - minX + pad * 2;
                            const rectH = maxY - minY + pad * 2;

                            return (
                                <g key={section.id}>
                                    <rect
                                        x={rectX}
                                        y={rectY}
                                        width={rectW}
                                        height={rectH}
                                        rx={8}
                                        fill={zoneColor}
                                        opacity={hasSelection ? 0.4 : 0.2}
                                        stroke={zoneColor}
                                        strokeWidth={hasSelection ? 2 : 1.5}
                                        strokeDasharray={hasSelection ? 'none' : '6 3'}
                                        style={{ cursor: 'pointer' }}
                                    />
                                    <text
                                        x={(minX + maxX) / 2}
                                        y={(minY + maxY) / 2 - 20}
                                        textAnchor="middle"
                                        fill="white"
                                        fontSize="12"
                                        fontWeight="600"
                                        style={{ pointerEvents: 'none' }}
                                    >
                                        {section.name}
                                    </text>
                                    <text
                                        x={(minX + maxX) / 2}
                                        y={(minY + maxY) / 2 - 4}
                                        textAnchor="middle"
                                        fill="white"
                                        fontSize="10"
                                        opacity={0.7}
                                        style={{ pointerEvents: 'none' }}
                                    >
                                        Стоячая зона ({cap} мест)
                                        {tt?.priceFiat !== null && tt?.priceFiat !== undefined ? ` — ${tt.priceFiat.toLocaleString()} ₸` : ''}
                                    </text>
                                    {/* Quantity controls via foreignObject */}
                                    <foreignObject
                                        x={(minX + maxX) / 2 - 60}
                                        y={(minY + maxY) / 2 + 8}
                                        width={120}
                                        height={36}
                                    >
                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '8px',
                                        }}>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleStandingDecrement(section.id); }}
                                                disabled={qty === 0}
                                                style={{
                                                    width: 28, height: 28, borderRadius: '50%',
                                                    border: '1px solid rgba(255,255,255,0.3)',
                                                    background: 'rgba(255,255,255,0.1)',
                                                    color: 'white', fontSize: 16,
                                                    cursor: qty === 0 ? 'not-allowed' : 'pointer',
                                                    opacity: qty === 0 ? 0.3 : 1,
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                }}
                                            >−</button>
                                            <span style={{
                                                color: 'white', fontWeight: 700, fontSize: 14,
                                                minWidth: 24, textAlign: 'center',
                                            }}>{qty}</span>
                                            <button
                                                onClick={(e) => { e.stopPropagation(); handleStandingIncrement(section.id, cap); }}
                                                disabled={qty >= Math.min(cap, maxSeats)}
                                                style={{
                                                    width: 28, height: 28, borderRadius: '50%',
                                                    border: '1px solid rgba(255,255,255,0.3)',
                                                    background: 'rgba(255,255,255,0.15)',
                                                    color: 'white', fontSize: 16,
                                                    cursor: qty >= Math.min(cap, maxSeats) ? 'not-allowed' : 'pointer',
                                                    opacity: qty >= Math.min(cap, maxSeats) ? 0.3 : 1,
                                                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                }}
                                            >+</button>
                                        </div>
                                    </foreignObject>
                                </g>
                            );
                        }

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
                                                    sectionColor={section.color}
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

            {/* Price Legend */}
            <div className={styles.priceLegend}>
                {(layout.sections ?? []).map(section => {
                    const tt = ticketTypes.find(t => t.id === section.ticketTypeId);
                    return (
                        <div key={section.id} className={styles.priceLegendItem}>
                            <span
                                className={styles.priceLegendDot}
                                style={{ backgroundColor: section.color }}
                            />
                            <span className={styles.priceLegendLabel}>
                                {section.name}
                                {tt && tt.priceFiat != null && (
                                    <span className={styles.priceLegendPrice}>
                                        {' '}— {tt.priceFiat.toLocaleString()} ₸
                                    </span>
                                )}
                            </span>
                        </div>
                    );
                })}
                <div className={styles.priceLegendDivider} />
                <SeatLegend />
            </div>
        </div>
    );
}
