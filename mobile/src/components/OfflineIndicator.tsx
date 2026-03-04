import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { theme } from '../theme';

interface OfflineIndicatorProps {
    /** Optional: number of cached tickets */
    cachedCount?: number;
}

export default function OfflineIndicator({ cachedCount }: OfflineIndicatorProps) {
    const [isConnected, setIsConnected] = useState<boolean | null>(true);

    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener((state) => {
            setIsConnected(state.isConnected);
        });
        return () => unsubscribe();
    }, []);

    return (
        <View style={styles.container}>
            <View
                style={[
                    styles.dot,
                    { backgroundColor: isConnected ? theme.colors.success : theme.colors.danger },
                ]}
            />
            <Text style={styles.text}>
                {isConnected ? 'Online' : 'Offline'}
            </Text>
            {cachedCount != null && (
                <Text style={styles.cache}>
                    Cache: {cachedCount}
                </Text>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
    },
    dot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: theme.spacing.sm,
    },
    text: {
        fontSize: theme.typography.sizes.sm,
        color: theme.colors.textMuted,
        fontWeight: theme.typography.weights.medium,
    },
    cache: {
        fontSize: theme.typography.sizes.xs,
        color: theme.colors.textDim,
        marginLeft: theme.spacing.sm,
    },
});
