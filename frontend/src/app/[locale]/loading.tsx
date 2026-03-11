import { Skeleton } from '@/components/ui/Skeleton';
import styles from './page.module.css';

// M4: Loading skeleton for home page — shown during navigation and category changes
export default function HomeLoading() {
    return (
        <div className={styles.page}>
            {/* Hero Skeleton */}
            <div style={{ minHeight: 400, background: 'var(--color-bg-card)', position: 'relative' }}>
                <div className="container" style={{ paddingTop: 'var(--space-20)', paddingBottom: 'var(--space-12)' }}>
                    <Skeleton width={100} height={24} borderRadius="var(--radius-full)" />
                    <div style={{ marginTop: 'var(--space-4)' }}>
                        <Skeleton width="60%" height={36} />
                    </div>
                    <div style={{ marginTop: 'var(--space-3)' }}>
                        <Skeleton width="40%" height={16} />
                    </div>
                    <div style={{ marginTop: 'var(--space-4)' }}>
                        <Skeleton width={140} height={40} borderRadius="var(--radius-md)" />
                    </div>
                </div>
            </div>

            {/* Catalog Skeleton */}
            <section className={styles.catalog}>
                <div className="container">
                    <Skeleton width={240} height={28} />
                    <div className={styles.filterRow}>
                        <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                            {Array.from({ length: 5 }).map((_, i) => (
                                <Skeleton key={i} width={90} height={36} borderRadius="var(--radius-full)" />
                            ))}
                        </div>
                    </div>
                    <div className="grid-catalog">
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
