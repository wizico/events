'use client';

import {
    LineChart, Line, XAxis, YAxis, CartesianGrid,
    Tooltip, ResponsiveContainer, Legend,
} from 'recharts';

interface DailySalesChartProps {
    readonly data: readonly { date: string; orders: number; revenue: number }[];
}

export default function DailySalesChart({ data }: Readonly<DailySalesChartProps>) {
    if (data.length === 0) {
        return <p style={{ color: 'var(--color-text-muted)', textAlign: 'center', padding: '2rem' }}>Нет данных</p>;
    }

    return (
        <ResponsiveContainer width="100%" height={300}>
            <LineChart data={[...data]} margin={{ top: 5, right: 20, bottom: 5, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                <XAxis
                    dataKey="date"
                    tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
                    tickFormatter={(v: string) => v.slice(5)} // MM-DD
                />
                <YAxis
                    yAxisId="orders"
                    orientation="left"
                    tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
                />
                <YAxis
                    yAxisId="revenue"
                    orientation="right"
                    tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                    tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }}
                />
                <Tooltip
                    contentStyle={{
                        background: 'var(--color-bg-card)',
                        border: '1px solid var(--color-border)',
                        borderRadius: 'var(--radius-md)',
                    }}
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    formatter={((value: any, name: any) => [
                        name === 'revenue' ? `${Number(value).toLocaleString('ru-RU')} ₸` : value,
                        name === 'revenue' ? 'Выручка' : 'Заказы',
                    ]) as any}
                />
                <Legend formatter={(name: string) => (name === 'revenue' ? 'Выручка' : 'Заказы')} />
                <Line
                    yAxisId="orders"
                    type="monotone"
                    dataKey="orders"
                    stroke="var(--color-primary)"
                    strokeWidth={2}
                    dot={{ fill: 'var(--color-primary)', r: 3 }}
                    activeDot={{ r: 5 }}
                />
                <Line
                    yAxisId="revenue"
                    type="monotone"
                    dataKey="revenue"
                    stroke="var(--color-success)"
                    strokeWidth={2}
                    dot={{ fill: 'var(--color-success)', r: 3 }}
                    activeDot={{ r: 5 }}
                />
            </LineChart>
        </ResponsiveContainer>
    );
}
