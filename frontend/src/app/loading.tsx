import { Skeleton } from '@/components/ui/Skeleton';
import styles from './page.module.css';

export default function HomeLoading() {
    return (
        <div className={styles.page}>
            {/* Hero Skeleton */}
            <section className={styles.hero}>
                <div className="container">
                    <div className={styles.heroContent}>
                        <Skeleton width="70%" height={36} />
                        <Skeleton width="50%" height={20} />
                    </div>
                </div>
            </section>

            {/* Grid Skeleton */}
            <section className={styles.catalog}>
                <div className="container">
                    <Skeleton width={240} height={28} />
                    <div className="grid-catalog" style={{ marginTop: 'var(--space-6)' }}>
                        {Array.from({ length: 8 }).map((_, i) => (
                            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                                <Skeleton height={180} borderRadius="var(--radius-lg)" />
                                <Skeleton width="40%" height={14} />
                                <Skeleton width="80%" height={20} />
                                <Skeleton width="60%" height={14} />
                            </div>
                        ))}
                    </div>
                </div>
            </section>
        </div>
    );
}
