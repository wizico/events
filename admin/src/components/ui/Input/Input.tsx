import React from 'react';
import styles from './Input.module.css';

interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'prefix' | 'size'> {
    label?: string;
    helperText?: string;
    error?: string;
    prefix?: React.ReactNode;
    suffix?: React.ReactNode;
    inputSize?: 'md' | 'lg';
    textarea?: boolean;
    rows?: number;
}

export function Input({
    label,
    helperText,
    error,
    prefix,
    suffix,
    inputSize = 'md',
    textarea,
    rows = 3,
    className,
    ...props
}: InputProps) {
    const wrapperCls = [
        styles.inputWrapper,
        inputSize === 'lg' ? styles.lg : '',
        error ? styles.hasError : '',
    ].filter(Boolean).join(' ');

    return (
        <div className={`${styles.wrapper} ${className || ''}`}>
            {label && <label className={styles.label}>{label}</label>}
            <div className={wrapperCls}>
                {prefix && <span className={styles.prefix}>{prefix}</span>}
                {textarea ? (
                    <textarea
                        className={styles.textarea}
                        rows={rows}
                        placeholder={props.placeholder}
                        value={props.value as string}
                        onChange={props.onChange as unknown as React.ChangeEventHandler<HTMLTextAreaElement>}
                    />
                ) : (
                    <input className={styles.input} {...props} />
                )}
                {suffix && <span className={styles.suffix}>{suffix}</span>}
            </div>
            {error && <span className={styles.errorText} role="alert">{error}</span>}
            {!error && helperText && <span className={styles.helperText}>{helperText}</span>}
        </div>
    );
}
