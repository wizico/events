'use client';

import { useState, useCallback, useRef } from 'react';

interface ViewTransform {
    x: number;
    y: number;
    scale: number;
}

const MIN_SCALE = 0.3;
const MAX_SCALE = 3;
const ZOOM_STEP = 0.2;

export function useSeatmap(viewBoxWidth: number, viewBoxHeight: number) {
    const [transform, setTransform] = useState<ViewTransform>({
        x: 0,
        y: 0,
        scale: 1,
    });

    const isPanning = useRef(false);
    const lastPos = useRef({ x: 0, y: 0 });
    const lastPinchDist = useRef(0);

    const zoomIn = useCallback(() => {
        setTransform((prev) => ({
            ...prev,
            scale: Math.min(MAX_SCALE, prev.scale + ZOOM_STEP),
        }));
    }, []);

    const zoomOut = useCallback(() => {
        setTransform((prev) => ({
            ...prev,
            scale: Math.max(MIN_SCALE, prev.scale - ZOOM_STEP),
        }));
    }, []);

    const resetView = useCallback(() => {
        setTransform({ x: 0, y: 0, scale: 1 });
    }, []);

    // Mouse pan
    const onPointerDown = useCallback((e: React.PointerEvent) => {
        isPanning.current = true;
        lastPos.current = { x: e.clientX, y: e.clientY };
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    }, []);

    const onPointerMove = useCallback((e: React.PointerEvent) => {
        if (!isPanning.current) return;
        const dx = e.clientX - lastPos.current.x;
        const dy = e.clientY - lastPos.current.y;
        lastPos.current = { x: e.clientX, y: e.clientY };
        setTransform((prev) => ({
            ...prev,
            x: prev.x + dx,
            y: prev.y + dy,
        }));
    }, []);

    const onPointerUp = useCallback(() => {
        isPanning.current = false;
    }, []);

    // Wheel zoom
    const onWheel = useCallback((e: React.WheelEvent) => {
        e.preventDefault();
        const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
        setTransform((prev) => ({
            ...prev,
            scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale + delta)),
        }));
    }, []);

    // Touch pinch-zoom
    const onTouchStart = useCallback((e: React.TouchEvent) => {
        if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            lastPinchDist.current = Math.hypot(dx, dy);
        } else if (e.touches.length === 1) {
            isPanning.current = true;
            lastPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        }
    }, []);

    const onTouchMove = useCallback((e: React.TouchEvent) => {
        if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX;
            const dy = e.touches[0].clientY - e.touches[1].clientY;
            const dist = Math.hypot(dx, dy);
            const delta = (dist - lastPinchDist.current) * 0.005;
            lastPinchDist.current = dist;
            setTransform((prev) => ({
                ...prev,
                scale: Math.max(MIN_SCALE, Math.min(MAX_SCALE, prev.scale + delta)),
            }));
        } else if (e.touches.length === 1 && isPanning.current) {
            const dx = e.touches[0].clientX - lastPos.current.x;
            const dy = e.touches[0].clientY - lastPos.current.y;
            lastPos.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            setTransform((prev) => ({
                ...prev,
                x: prev.x + dx,
                y: prev.y + dy,
            }));
        }
    }, []);

    const onTouchEnd = useCallback(() => {
        isPanning.current = false;
        lastPinchDist.current = 0;
    }, []);

    // Computed viewBox for SVG
    const effectiveViewBox = {
        x: -transform.x / transform.scale,
        y: -transform.y / transform.scale,
        w: viewBoxWidth / transform.scale,
        h: viewBoxHeight / transform.scale,
    };

    const svgViewBox = `${effectiveViewBox.x} ${effectiveViewBox.y} ${effectiveViewBox.w} ${effectiveViewBox.h}`;

    return {
        transform,
        svgViewBox,
        effectiveViewBox,
        zoomIn,
        zoomOut,
        resetView,
        handlers: {
            onPointerDown,
            onPointerMove,
            onPointerUp,
            onWheel,
            onTouchStart,
            onTouchMove,
            onTouchEnd,
        },
    };
}
