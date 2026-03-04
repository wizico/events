import { useEffect, useRef, forwardRef, useImperativeHandle } from 'react';
import QRCode from 'qrcode';
import styles from './QrCode.module.css';

interface QrCodeProps {
    payload: string | null;
    size?: number;
    isUrgent?: boolean;
    loading?: boolean;
}

export interface QrCodeHandle {
    getCanvas: () => HTMLCanvasElement | null;
}

export const QrCode = forwardRef<QrCodeHandle, QrCodeProps>(
    ({ payload, size = 220, isUrgent = false, loading = false }, ref) => {
        const canvasRef = useRef<HTMLCanvasElement>(null);

        useImperativeHandle(ref, () => ({
            getCanvas: () => canvasRef.current,
        }));

        useEffect(() => {
            if (!payload || !canvasRef.current) return;

            QRCode.toCanvas(canvasRef.current, payload, {
                width: size,
                margin: 1,
                color: {
                    dark: '#0F172A',
                    light: '#FFFFFF',
                },
                errorCorrectionLevel: 'M',
            }).catch(console.error);
        }, [payload, size]);

        if (loading) {
            return (
                <div className={styles.qrContainer}>
                    <div className={styles.loading} style={{ width: size, height: size }} />
                </div>
            );
        }

        return (
            <div className={styles.qrContainer}>
                <canvas
                    ref={canvasRef}
                    className={`${styles.qrCanvas} ${isUrgent ? styles.urgent : ''}`}
                    aria-label="QR-код билета"
                />
            </div>
        );
    }
);

QrCode.displayName = 'QrCode';
