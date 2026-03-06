import Link from 'next/link';
import styles from './not-found.module.css';

export default function NotFound() {
    return (
        <div className={styles.page}>
            <div className={styles.content}>
                <span className={styles.code}>404</span>
                <h1 className={styles.title}>Страница не найдена</h1>
                <p className={styles.text}>
                    Возможно, мероприятие было удалено или ссылка устарела
                </p>
                <Link href="/" className={styles.backLink}>
                    ← Вернуться к афише
                </Link>
            </div>
        </div>
    );
}
