import Link from 'next/link';
import styles from './page.module.css';

export default function MyOrdersPage() {
    return (
        <div className={styles.ordersPage}>
            <h1 className="pageTitle">Мои заказы</h1>

            <div className={styles.emptyState}>
                <svg
                    className={styles.emptyIcon}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                >
                    <path d="M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z" />
                    <path d="M15 3v4a2 2 0 0 0 2 2h4" />
                </svg>
                <h3 className={styles.emptyTitle}>
                    История заказов
                </h3>
                <p className={styles.emptyText}>
                    Здесь будет отображаться история ваших заказов.
                    Пока эта функция находится в разработке.
                </p>
                <Link href="/" className={styles.emptyLink}>
                    Перейти к афише →
                </Link>
            </div>
        </div>
    );
}
