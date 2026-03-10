'use client';

import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid,
    Tooltip, ResponsiveContainer, Cell,
} from 'recharts';

interface FunnelChartProps {
    funnel: { pending: number; completed: number; cancelled: number; expired: number };
}

const STEPS = [
    { key: 'pending', label: 'Оформлены', color: 'var(--color-warning)' },
    { key: 'completed', label: 'Оплачены', color: 'var(--color-success)' },
    { key: 'cancelled', label: 'Отменены', color: 'var(--color-danger)' },
    { key: 'expired', label: 'Истекли', color: 'var(--color-text-dim)' },
] as const;

export default function FunnelChart({ funnel }: FunnelChartProps) {
    const data = STEPS.map(s => ({
        name: s.label,
        value: funnel[s.key],
        color: s.color,
    }));

    const total = data.reduce((sum, d) => sum + d.value, 0);
    if (total === 0) {
        return <p style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: '2rem' }}>Нет данных</p>;
    }

    return (
        <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data} layout="vertical" margin={{ left: 80, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                <XAxis type="number" tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }} />
                <YAxis
                    type="category"
                    dataKey="name"
                    tick={{ fill: 'var(--color-text)', fontSize: 13 }}
                    width={75}
                />
                <Tooltip
                    contentStyle={{
                        background: 'var(--color-bg-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                    }}
                />
                <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={24}>
                    {data.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                    ))}
                </Bar>
            </BarChart>
        </ResponsiveContainer>
    );
}
