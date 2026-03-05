'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import styles from './ImageUploader.module.css';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE_MB = 5;
const MAX_SIZE = MAX_SIZE_MB * 1024 * 1024;

export interface UploadResult {
    url: string;
    thumbnailUrl: string;
    ogImageUrl: string;
}

interface ImageUploaderProps {
    /** Current preview URL (from existing event or fresh upload) */
    value?: string | null;
    /** Called when upload completes */
    onUpload: (result: UploadResult) => void;
    /** Called when image is removed */
    onRemove?: () => void;
    /** Disabled state */
    disabled?: boolean;
}

export function ImageUploader({
    value,
    onUpload,
    onRemove,
    disabled,
}: ImageUploaderProps) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [dragging, setDragging] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [preview, setPreview] = useState<string | null>(value ?? null);
    const [error, setError] = useState<string | null>(null);

    // Sync preview with value prop (e.g. SWR revalidation)
    useEffect(() => {
        if (!uploading) setPreview(value ?? null);
    }, [value, uploading]);

    // Revoke blob URLs to prevent memory leak
    useEffect(() => {
        return () => {
            if (preview?.startsWith('blob:')) URL.revokeObjectURL(preview);
        };
    }, [preview]);

    const validate = (file: File): string | null => {
        if (!ALLOWED_TYPES.includes(file.type)) {
            return `Неверный формат. Допустимо: JPEG, PNG, WebP`;
        }
        if (file.size > MAX_SIZE) {
            return `Файл слишком большой. Максимум: ${MAX_SIZE_MB}МБ`;
        }
        return null;
    };

    const handleFile = useCallback(
        async (file: File) => {
            setError(null);

            const validationError = validate(file);
            if (validationError) {
                setError(validationError);
                return;
            }

            // Show local preview immediately
            const localUrl = URL.createObjectURL(file);
            setPreview(localUrl);
            setUploading(true);
            setProgress(20);

            try {
                const result = await api.uploadFile<UploadResult>('/upload/image', file);
                setProgress(100);
                setPreview(result.url);
                onUpload(result);
            } catch (err: unknown) {
                const message =
                    err instanceof Error ? err.message : 'Ошибка загрузки';
                setError(message);
                setPreview(value ?? null);
            } finally {
                setUploading(false);
                setProgress(0);
            }
        },
        [onUpload, value],
    );

    const handleDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            setDragging(false);
            if (disabled || uploading) return;

            const file = e.dataTransfer.files[0];
            if (file) handleFile(file);
        },
        [disabled, uploading, handleFile],
    );

    const handleDragOver = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            if (!disabled && !uploading) setDragging(true);
        },
        [disabled, uploading],
    );

    const handleDragLeave = useCallback(() => {
        setDragging(false);
    }, []);

    const handleClick = () => {
        if (!disabled && !uploading) inputRef.current?.click();
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) handleFile(file);
        // Reset so same file can be re-selected
        e.target.value = '';
    };

    const handleRemove = (e: React.MouseEvent) => {
        e.stopPropagation();
        setPreview(null);
        setError(null);
        onRemove?.();
    };

    const zoneClasses = [
        styles.dropZone,
        dragging && styles.dropZoneDragging,
        preview && styles.dropZoneHasPreview,
        uploading && styles.uploading,
    ]
        .filter(Boolean)
        .join(' ');

    return (
        <div>
            <div
                className={zoneClasses}
                onClick={handleClick}
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
            >
                <input
                    ref={inputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className={styles.hiddenInput}
                    onChange={handleInputChange}
                />

                {uploading ? (
                    <>
                        <span className={styles.uploadingText}>Загрузка…</span>
                        <div className={styles.progressBar}>
                            <div
                                className={styles.progressFill}
                                style={{ width: `${progress}%` }}
                            />
                        </div>
                    </>
                ) : preview ? (
                    <div className={styles.previewContainer}>
                        <img
                            src={preview}
                            alt="Preview"
                            className={styles.previewImage}
                        />
                        <div className={styles.previewOverlay}>
                            <button
                                type="button"
                                className={styles.overlayButton}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    handleClick();
                                }}
                            >
                                Заменить
                            </button>
                            {onRemove && (
                                <button
                                    type="button"
                                    className={styles.overlayButton}
                                    onClick={handleRemove}
                                >
                                    Удалить
                                </button>
                            )}
                        </div>
                    </div>
                ) : (
                    <>
                        <span className={styles.icon}>📷</span>
                        <span className={styles.label}>
                            Перетащите изображение или нажмите для выбора
                        </span>
                        <span className={styles.hint}>
                            JPEG, PNG, WebP · макс. {MAX_SIZE_MB}МБ
                        </span>
                    </>
                )}
            </div>
            {error && <p className={styles.error}>{error}</p>}
        </div>
    );
}
