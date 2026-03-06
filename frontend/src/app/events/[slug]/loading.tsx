import { Skeleton } from '@/components/ui/Skeleton';

export default function EventLoading() {
    return (
        <div style={{ padding: 'var(--space-8) 0' }}>
            <div className="container">
                {/* Back link skeleton */}
                <Skeleton width={140} height={16} />

                {/* Hero image skeleton */}
                <div style={{ marginTop: 'var(--space-4)' }}>
                    <Skeleton height={300} borderRadius="var(--radius-xl)" />
                </div>

                {/* Content skeleton */}
                <div style={{ marginTop: 'var(--space-8)', maxWidth: 800, display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                    <Skeleton width="70%" height={32} />
                    <Skeleton width="50%" height={18} />
                    <Skeleton width="40%" height={18} />

                    <div style={{ marginTop: 'var(--space-6)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                        <Skeleton width={140} height={24} />
                        <Skeleton height={80} />
                        <Skeleton height={80} />
                    </div>

                    <div style={{ marginTop: 'var(--space-6)' }}>
                        <Skeleton width={140} height={24} />
                        <div style={{ marginTop: 'var(--space-4)', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 'var(--space-4)' }}>
                            {Array.from({ length: 3 }).map((_, i) => (
                                <Skeleton key={i} height={200} borderRadius="var(--radius-lg)" />
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
