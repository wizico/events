'use client';

import React, { useState, useCallback, useMemo, useRef } from 'react';
import type { VenueSection, VenueRow, VenueSeat, VenueLayout } from '@/types';
import { useUndoRedo } from './useUndoRedo';
import styles from './SeatmapBuilder.module.css';

// FIX M4: separate type for live drag state (not committed to undo)
type DragState = VenueLayout | null;

// ─── Constants ────────────────────────────────────────────────

const DEFAULT_COLORS = [
    '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e',
    '#f97316', '#eab308', '#22c55e', '#14b8a6',
];

const SEAT_RADIUS = 6;
const SEAT_GAP = 18;
const ROW_GAP = 22;

// ─── Types ────────────────────────────────────────────────────

interface SeatmapBuilderProps {
    initialLayout?: VenueLayout;
    width: number;
    height: number;
    onLayoutChange?: (layout: VenueLayout) => void;
}

// ─── Seat Position Generator ──────────────────────────────────

function generateSeats(
    rowCount: number,
    seatsPerRow: number,
    startX: number,
    startY: number,
    curve: number,
): VenueRow[] {
    const rows: VenueRow[] = [];
    for (let r = 0; r < rowCount; r++) {
        const rowLabel = String(r + 1);
        const seats: VenueSeat[] = [];
        const rowWidth = seatsPerRow * SEAT_GAP;
        const rowStartX = startX + (0 - rowWidth / 2) + SEAT_GAP / 2;
        for (let s = 0; s < seatsPerRow; s++) {
            const t = seatsPerRow > 1 ? (s / (seatsPerRow - 1)) * 2 - 1 : 0;
            const curveOffset = curve * t * t * 20;
            seats.push({
                label: String(s + 1),
                x: rowStartX + s * SEAT_GAP,
                y: startY + r * ROW_GAP + curveOffset,
            });
        }
        rows.push({
            label: rowLabel,
            seats,
            curve,
            offsetX: startX,
            offsetY: startY + r * ROW_GAP,
        });
    }
    return rows;
}

function countSeatsInSection(section: VenueSection): number {
    if (section.type === 'standing') return section.capacity ?? 0;
    return section.rows.reduce((sum, row) => sum + row.seats.length, 0);
}

// ─── Component ────────────────────────────────────────────────

export default function SeatmapBuilder({
    initialLayout,
    width,
    height,
    onLayoutChange,
}: SeatmapBuilderProps) {
    const {
        state: layout,
        setState: setLayout,
        undo,
        redo,
        canUndo,
        canRedo,
    } = useUndoRedo<VenueLayout>(
        initialLayout ?? { sections: [] },
    );

    const [selectedSectionId, setSelectedSectionId] = useState<string | null>(null);
    const [showGrid, setShowGrid] = useState(true);
    const svgRef = useRef<SVGSVGElement>(null);
    // FIX M4: live drag uses separate state that doesn't touch undo history
    const [dragLayout, setDragLayout] = useState<DragState>(null);
    // FIX m7: ref for current layout to avoid stale closure on mouseUp
    const layoutRef = useRef(layout);
    layoutRef.current = layout;

    // The rendered layout: use dragLayout during drag, otherwise committed layout
    const renderLayout = dragLayout ?? layout;

    const selectedSection = useMemo(
        () => renderLayout.sections.find((s) => s.id === selectedSectionId) ?? null,
        [renderLayout.sections, selectedSectionId],
    );

    const totalSeats = useMemo(
        () => renderLayout.sections.reduce((sum, s) => sum + countSeatsInSection(s), 0),
        [renderLayout.sections],
    );

    // Notify parent on layout change
    const updateLayout = useCallback(
        (updater: (prev: VenueLayout) => VenueLayout) => {
            setLayout((prev) => {
                const next = updater(prev);
                onLayoutChange?.(next);
                return next;
            });
        },
        [setLayout, onLayoutChange],
    );

    // ─── Toolbar Actions ──────────────────────────────────────

    const addSection = useCallback(() => {
        const sectionCount = layout.sections.length;
        const id = `section-${Date.now()}`;
        const newSection: VenueSection = {
            id,
            name: `Секция ${sectionCount + 1}`,
            type: 'seated',
            color: DEFAULT_COLORS[sectionCount % DEFAULT_COLORS.length],
            rows: generateSeats(5, 10, width / 2, 100 + sectionCount * 160, 0),
        };
        updateLayout((prev) => ({
            ...prev,
            sections: [...prev.sections, newSection],
        }));
        setSelectedSectionId(id);
    }, [layout.sections.length, width, updateLayout]);

    const deleteSection = useCallback(() => {
        if (!selectedSectionId) return;
        updateLayout((prev) => ({
            ...prev,
            sections: prev.sections.filter((s) => s.id !== selectedSectionId),
        }));
        setSelectedSectionId(null);
    }, [selectedSectionId, updateLayout]);

    // ─── Properties Panel Handlers ────────────────────────────

    const updateSelectedSection = useCallback(
        (updates: Partial<VenueSection>) => {
            if (!selectedSectionId) return;
            updateLayout((prev) => ({
                ...prev,
                sections: prev.sections.map((s) =>
                    s.id === selectedSectionId ? { ...s, ...updates } : s,
                ),
            }));
        },
        [selectedSectionId, updateLayout],
    );

    const regenerateRows = useCallback(
        (rowCount: number, seatsPerRow: number, curve: number) => {
            if (!selectedSection) return;
            // Find section's visual center
            const centerX = selectedSection.rows[0]?.offsetX ?? width / 2;
            const centerY = selectedSection.rows[0]?.offsetY ?? 150;
            const newRows = generateSeats(rowCount, seatsPerRow, centerX, centerY, curve);
            updateSelectedSection({ rows: newRows });
        },
        [selectedSection, width, updateSelectedSection],
    );

    // ─── Drag & Drop ──────────────────────────────────────────
    const [dragging, setDragging] = useState<string | null>(null);
    const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

    const handleSectionMouseDown = (e: React.MouseEvent, sectionId: string) => {
        e.stopPropagation();
        setSelectedSectionId(sectionId);
        const svg = svgRef.current;
        if (!svg) return;
        const pt = svg.createSVGPoint();
        pt.x = e.clientX;
        pt.y = e.clientY;
        const ctm = svg.getScreenCTM()?.inverse();
        if (!ctm) return;
        const svgP = pt.matrixTransform(ctm);

        const section = layout.sections.find((s) => s.id === sectionId);
        if (!section || section.rows.length === 0) return;

        setDragOffset({
            x: svgP.x - (section.rows[0]?.offsetX ?? 0),
            y: svgP.y - (section.rows[0]?.offsetY ?? 0),
        });
        setDragging(sectionId);
    };

    const handleMouseMove = useCallback(
        (e: React.MouseEvent) => {
            if (!dragging) return;
            const svg = svgRef.current;
            if (!svg) return;
            const pt = svg.createSVGPoint();
            pt.x = e.clientX;
            pt.y = e.clientY;
            const ctm = svg.getScreenCTM()?.inverse();
            if (!ctm) return;
            const svgP = pt.matrixTransform(ctm);

            const newX = svgP.x - dragOffset.x;
            const newY = svgP.y - dragOffset.y;

            // FIX M4: update dragLayout (doesn't commit to undo)
            const base = dragLayout ?? layoutRef.current;
            const next = {
                ...base,
                sections: base.sections.map((s) => {
                    if (s.id !== dragging) return s;
                    const oldX = s.rows[0]?.offsetX ?? 0;
                    const oldY = s.rows[0]?.offsetY ?? 0;
                    const dx = newX - oldX;
                    const dy = newY - oldY;
                    return {
                        ...s,
                        rows: s.rows.map((row) => ({
                            ...row,
                            offsetX: (row.offsetX ?? 0) + dx,
                            offsetY: (row.offsetY ?? 0) + dy,
                            seats: row.seats.map((seat) => ({
                                ...seat,
                                x: seat.x + dx,
                                y: seat.y + dy,
                            })),
                        })),
                    };
                }),
            };
            setDragLayout(next);
        },
        [dragging, dragOffset, dragLayout],
    );

    const handleMouseUp = useCallback(() => {
        if (dragging && dragLayout) {
            // FIX M4: commit final position to undo history
            setLayout(() => dragLayout);
            onLayoutChange?.(dragLayout);
            setDragLayout(null);
            setDragging(null);
        } else if (dragging) {
            setDragging(null);
        }
    }, [dragging, dragLayout, setLayout, onLayoutChange]);

    // ─── Render ───────────────────────────────────────────────

    const sectionRowCount = selectedSection?.rows.length ?? 5;
    const sectionSeatsPerRow = selectedSection?.rows[0]?.seats.length ?? 10;
    const sectionCurve = selectedSection?.rows[0]?.curve ?? 0;

    // FIX m5: memoize grid lines
    const gridVLines = useMemo(
        () => Array.from({ length: Math.floor(width / 20) }, (_, i) => i * 20),
        [width],
    );
    const gridHLines = useMemo(
        () => Array.from({ length: Math.floor(height / 20) }, (_, i) => i * 20),
        [height],
    );

    return (
        <div className={styles.builder}>
            {/* Toolbar */}
            <div className={styles.toolbar}>
                <div className={styles.toolbarGroup}>
                    <button className={styles.toolBtn} onClick={addSection}>
                        + Секция
                    </button>
                </div>
                <div className={styles.toolbarDivider} />
                <div className={styles.toolbarGroup}>
                    <button className={styles.toolBtn} onClick={undo} disabled={!canUndo}>
                        ↺ Undo
                    </button>
                    <button className={styles.toolBtn} onClick={redo} disabled={!canRedo}>
                        ↻ Redo
                    </button>
                </div>
                <div className={styles.toolbarDivider} />
                <div className={styles.toolbarGroup}>
                    <button
                        className={`${styles.toolBtn} ${showGrid ? styles.toolBtnActive : ''}`}
                        onClick={() => setShowGrid(!showGrid)}
                    >
                        ┼ Сетка
                    </button>
                </div>
            </div>

            {/* SVG Canvas */}
            <div className={styles.canvasContainer}>
                <svg
                    ref={svgRef}
                    className={styles.canvasSvg}
                    viewBox={`0 0 ${width} ${height}`}
                    preserveAspectRatio="xMidYMid meet"
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    onClick={() => setSelectedSectionId(null)}
                >
                    {/* Grid */}
                    {showGrid && (
                        <g className={styles.gridPattern}>
                            {gridVLines.map((x) => (
                                <line
                                    key={`gv${x}`}
                                    x1={x}
                                    y1={0}
                                    x2={x}
                                    y2={height}
                                    stroke="white"
                                    strokeWidth={0.5}
                                />
                            ))}
                            {gridHLines.map((y) => (
                                <line
                                    key={`gh${y}`}
                                    x1={0}
                                    y1={y}
                                    x2={width}
                                    y2={y}
                                    stroke="white"
                                    strokeWidth={0.5}
                                />
                            ))}
                        </g>
                    )}

                    {/* Stage */}
                    <rect
                        className={styles.stageRect}
                        x={width / 2 - 100}
                        y={20}
                        width={200}
                        height={40}
                    />
                    <text className={styles.stageLabel} x={width / 2} y={46}>
                        СЦЕНА
                    </text>

                    {/* Sections */}
                    {renderLayout.sections.map((section) => {
                        if (section.rows.length === 0) return null;

                        // Compute bounding box from seats
                        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                        for (const row of section.rows) {
                            for (const seat of row.seats) {
                                if (seat.x < minX) minX = seat.x;
                                if (seat.y < minY) minY = seat.y;
                                if (seat.x > maxX) maxX = seat.x;
                                if (seat.y > maxY) maxY = seat.y;
                            }
                        }
                        const pad = 15;
                        const isSelected = section.id === selectedSectionId;

                        return (
                            <g
                                key={section.id}
                                className={`${styles.sectionGroup} ${isSelected ? styles.sectionSelected : ''}`}
                                onMouseDown={(e) => handleSectionMouseDown(e, section.id)}
                                onClick={(e) => e.stopPropagation()}
                            >
                                {/* Section background rect */}
                                <rect
                                    className={styles.sectionRect}
                                    x={minX - pad}
                                    y={minY - pad}
                                    width={maxX - minX + pad * 2}
                                    height={maxY - minY + pad * 2}
                                    fill={section.color + '15'}
                                    stroke={isSelected ? '#fff' : section.color + '60'}
                                />

                                {/* Section label */}
                                <text
                                    className={styles.sectionLabel}
                                    x={(minX + maxX) / 2}
                                    y={minY - pad - 5}
                                >
                                    {section.name}
                                </text>

                                {/* Seats */}
                                {section.type === 'seated' &&
                                    section.rows.map((row) =>
                                        row.seats.map((seat) => (
                                            <circle
                                                key={`${row.label}-${seat.label}`}
                                                className={styles.seatCircle}
                                                cx={seat.x}
                                                cy={seat.y}
                                                r={SEAT_RADIUS}
                                                fill={section.color}
                                                opacity={seat.isDisabled ? 0.2 : 0.8}
                                            />
                                        )),
                                    )}

                                {/* Standing zone indicator */}
                                {section.type === 'standing' && (
                                    <text
                                        x={(minX + maxX) / 2}
                                        y={(minY + maxY) / 2 + 4}
                                        textAnchor="middle"
                                        fill="white"
                                        fontSize="10"
                                        opacity="0.7"
                                    >
                                        Стоящая зона ({section.capacity ?? 0})
                                    </text>
                                )}
                            </g>
                        );
                    })}
                </svg>
            </div>

            {/* Properties Panel */}
            <div className={styles.propertiesPanel}>
                {selectedSection ? (
                    <>
                        <h3 className={styles.panelTitle}>Свойства секции</h3>

                        <div className={styles.panelField}>
                            <label className={styles.panelLabel}>Название</label>
                            <input
                                className={styles.panelInput}
                                value={selectedSection.name}
                                onChange={(e) =>
                                    updateSelectedSection({ name: e.target.value })
                                }
                            />
                        </div>

                        <div className={styles.panelField}>
                            <label className={styles.panelLabel}>Тип</label>
                            <select
                                className={styles.panelSelect}
                                value={selectedSection.type}
                                onChange={(e) => {
                                    const newType = e.target.value as 'seated' | 'standing';
                                    if (newType === 'standing' && selectedSection.type === 'seated') {
                                        // Switching to standing: set capacity from current seat count
                                        const currentSeats = selectedSection.rows.reduce(
                                            (sum, row) => sum + row.seats.length, 0,
                                        );
                                        updateSelectedSection({
                                            type: 'standing',
                                            capacity: currentSeats || 100,
                                        });
                                    } else if (newType === 'seated' && selectedSection.type === 'standing') {
                                        // Switching to seated: regenerate rows if empty
                                        if (selectedSection.rows.length === 0) {
                                            const centerX = width / 2;
                                            const centerY = 150;
                                            const newRows = generateSeats(5, 10, centerX, centerY, 0);
                                            updateSelectedSection({
                                                type: 'seated',
                                                rows: newRows,
                                            });
                                        } else {
                                            updateSelectedSection({ type: 'seated' });
                                        }
                                    } else {
                                        updateSelectedSection({ type: newType });
                                    }
                                }}
                            >
                                <option value="seated">С местами</option>
                                <option value="standing">Стоящая зона</option>
                            </select>
                        </div>

                        {selectedSection.type === 'seated' && (
                            <>
                                <div className={styles.panelRow}>
                                    <div className={styles.panelField}>
                                        <label className={styles.panelLabel}>Рядов</label>
                                        <input
                                            className={styles.panelInput}
                                            type="number"
                                            min={1}
                                            max={50}
                                            value={sectionRowCount}
                                            onChange={(e) => {
                                                const val = Number.parseInt(e.target.value) || 1;
                                                regenerateRows(val, sectionSeatsPerRow, sectionCurve);
                                            }}
                                        />
                                    </div>
                                    <div className={styles.panelField}>
                                        <label className={styles.panelLabel}>Мест в ряду</label>
                                        <input
                                            className={styles.panelInput}
                                            type="number"
                                            min={1}
                                            max={100}
                                            value={sectionSeatsPerRow}
                                            onChange={(e) => {
                                                const val = Number.parseInt(e.target.value) || 1;
                                                regenerateRows(sectionRowCount, val, sectionCurve);
                                            }}
                                        />
                                    </div>
                                </div>

                                <div className={styles.panelField}>
                                    <label className={styles.panelLabel}>
                                        Кривизна: {sectionCurve.toFixed(1)}
                                    </label>
                                    <input
                                        className={styles.curveSlider}
                                        type="range"
                                        min={0}
                                        max={2}
                                        step={0.1}
                                        value={sectionCurve}
                                        onChange={(e) => {
                                            const val = Number.parseFloat(e.target.value);
                                            regenerateRows(sectionRowCount, sectionSeatsPerRow, val);
                                        }}
                                    />
                                </div>
                            </>
                        )}

                        {selectedSection.type === 'standing' && (
                            <div className={styles.panelField}>
                                <label className={styles.panelLabel}>Вместимость</label>
                                <input
                                    className={styles.panelInput}
                                    type="number"
                                    min={1}
                                    max={10000}
                                    value={selectedSection.capacity ?? 100}
                                    onChange={(e) =>
                                        updateSelectedSection({
                                            capacity: Number.parseInt(e.target.value) || 100,
                                        })
                                    }
                                />
                            </div>
                        )}

                        <div className={styles.panelField}>
                            <label className={styles.panelLabel}>Цвет</label>
                            <input
                                className={styles.colorPicker}
                                type="color"
                                value={selectedSection.color}
                                onChange={(e) =>
                                    updateSelectedSection({ color: e.target.value })
                                }
                            />
                        </div>

                        <button className={styles.deleteBtn} onClick={deleteSection}>
                            Удалить секцию
                        </button>
                    </>
                ) : (
                    <div className={styles.emptyPanel}>
                        <div className={styles.emptyPanelIcon}>📐</div>
                        <div>Выберите секцию на холсте для редактирования</div>
                        <div>или нажмите &quot;+ Секция&quot;</div>
                    </div>
                )}
            </div>

            {/* Status Bar */}
            <div className={styles.statusBar}>
                <span className={styles.statusItem}>
                    Секций: {renderLayout.sections.length}
                </span>
                {renderLayout.sections.map((s) => (
                    <span key={s.id} className={styles.statusItem} style={{ color: s.color }}>
                        {s.name}: {countSeatsInSection(s)}
                        {s.type === 'standing' ? ` (cap:${s.capacity ?? 0})` : ` (${s.rows.length}×${s.rows[0]?.seats.length ?? 0})`}
                    </span>
                ))}
                <span className={styles.statusItem} style={{ fontWeight: 'bold' }}>
                    Всего мест: {totalSeats}
                </span>
                <span className={styles.statusItem}>
                    {width} × {height}
                </span>
            </div>
        </div>
    );
}
