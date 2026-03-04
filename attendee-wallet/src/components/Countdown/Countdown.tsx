import styles from './Countdown.module.css';

interface CountdownProps {
    secondsLeft: number;
}

export function Countdown({ secondsLeft }: CountdownProps) {
    const minutes = Math.floor(secondsLeft / 60);
    const secs = secondsLeft % 60;
    const isUrgent = secondsLeft <= 30;
    const timeStr = `${minutes}:${String(secs).padStart(2, '0')}`;

    return (
        <div
            className={`${styles.countdown} ${isUrgent ? styles.urgent : ''}`}
            aria-label={`Обновление через ${minutes} минут ${secs} секунд`}
            role="timer"
        >
            <span className={styles.icon}>⏱</span>
            <span>Обновление через</span>
            <span className={styles.time}>{timeStr}</span>
        </div>
    );
}
