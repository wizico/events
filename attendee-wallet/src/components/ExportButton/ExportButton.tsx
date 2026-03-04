import type { QrCodeHandle } from '../QrCode/QrCode';
import styles from './ExportButton.module.css';

interface ExportButtonProps {
    qrRef: React.RefObject<QrCodeHandle | null>;
    eventTitle: string;
}

export function ExportButton({ qrRef, eventTitle }: ExportButtonProps) {
    const handleExport = () => {
        const canvas = qrRef.current?.getCanvas();
        if (!canvas) return;

        // Create a larger canvas with padding and event info
        const exportCanvas = document.createElement('canvas');
        const padding = 40;
        const textHeight = 60;
        exportCanvas.width = canvas.width + padding * 2;
        exportCanvas.height = canvas.height + padding * 2 + textHeight;

        const ctx = exportCanvas.getContext('2d');
        if (!ctx) return;

        // Background
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

        // QR code
        ctx.drawImage(canvas, padding, padding);

        // Event title
        ctx.fillStyle = '#F8FAFC';
        ctx.font = '500 14px Inter, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(
            eventTitle,
            exportCanvas.width / 2,
            canvas.height + padding + textHeight / 2,
            exportCanvas.width - padding * 2
        );

        // Download
        const link = document.createElement('a');
        link.download = `ticket-qr-${Date.now()}.png`;
        link.href = exportCanvas.toDataURL('image/png');
        link.click();
    };

    return (
        <button
            className={styles.exportBtn}
            onClick={handleExport}
            type="button"
            aria-label="Экспорт QR-кода как PNG"
        >
            ↗ Экспорт
        </button>
    );
}
