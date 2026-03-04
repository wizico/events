import React from 'react';
import {
    View,
    Text,
    FlatList,
    TouchableOpacity,
    StyleSheet,
} from 'react-native';
import { theme } from '../theme';

interface Event {
    id: string;
    title: string;
    status: string;
    venue?: string;
    startDate?: string;
}

interface EventSelectorProps {
    events: Event[];
    onSelect: (event: Event) => void;
    loading?: boolean;
}

const STATUS_COLORS: Record<string, string> = {
    active: theme.colors.success,
    draft: theme.colors.textDim,
    completed: theme.colors.info,
    cancelled: theme.colors.danger,
};

export default function EventSelector({
    events,
    onSelect,
    loading,
}: EventSelectorProps) {
    if (loading) {
        return (
            <View style={styles.centered}>
                <Text style={styles.loading}>Загрузка мероприятий...</Text>
            </View>
        );
    }

    if (events.length === 0) {
        return (
            <View style={styles.centered}>
                <Text style={styles.empty}>Нет доступных мероприятий</Text>
            </View>
        );
    }

    return (
        <FlatList
            data={events}
            keyExtractor={(item) => item.id}
            contentContainerStyle={styles.list}
            renderItem={({ item }) => (
                <TouchableOpacity
                    style={styles.card}
                    onPress={() => onSelect(item)}
                    activeOpacity={0.7}
                >
                    <View style={styles.cardHeader}>
                        <Text style={styles.title} numberOfLines={1}>
                            {item.title}
                        </Text>
                        <View
                            style={[
                                styles.statusBadge,
                                {
                                    backgroundColor:
                                        (STATUS_COLORS[item.status] || theme.colors.textDim) + '20',
                                },
                            ]}
                        >
                            <View
                                style={[
                                    styles.statusDot,
                                    {
                                        backgroundColor:
                                            STATUS_COLORS[item.status] || theme.colors.textDim,
                                    },
                                ]}
                            />
                            <Text
                                style={[
                                    styles.statusText,
                                    {
                                        color:
                                            STATUS_COLORS[item.status] || theme.colors.textDim,
                                    },
                                ]}
                            >
                                {item.status}
                            </Text>
                        </View>
                    </View>
                    {item.venue && (
                        <Text style={styles.venue}>📍 {item.venue}</Text>
                    )}
                    {item.startDate && (
                        <Text style={styles.date}>
                            📅 {new Date(item.startDate).toLocaleDateString('ru-RU')}
                        </Text>
                    )}
                </TouchableOpacity>
            )}
        />
    );
}

const styles = StyleSheet.create({
    list: {
        padding: theme.spacing.md,
    },
    card: {
        backgroundColor: theme.colors.bgCard,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        marginBottom: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: theme.spacing.sm,
    },
    title: {
        fontSize: theme.typography.sizes.lg,
        fontWeight: theme.typography.weights.semibold,
        color: theme.colors.text,
        flex: 1,
        marginRight: theme.spacing.sm,
    },
    statusBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: 4,
        borderRadius: theme.borderRadius.full,
    },
    statusDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        marginRight: 6,
    },
    statusText: {
        fontSize: theme.typography.sizes.xs,
        fontWeight: theme.typography.weights.medium,
        textTransform: 'capitalize',
    },
    venue: {
        fontSize: theme.typography.sizes.sm,
        color: theme.colors.textMuted,
        marginBottom: 2,
    },
    date: {
        fontSize: theme.typography.sizes.sm,
        color: theme.colors.textMuted,
    },
    centered: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: theme.spacing.xl,
    },
    loading: {
        fontSize: theme.typography.sizes.base,
        color: theme.colors.textMuted,
    },
    empty: {
        fontSize: theme.typography.sizes.base,
        color: theme.colors.textDim,
    },
});
