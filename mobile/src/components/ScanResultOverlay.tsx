import React, { useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    Animated,
    Dimensions,
} from 'react-native';
import { theme } from '../theme';

const { width, height } = Dimensions.get('window');

export type ScanResultType = 'valid' | 'invalid' | 'used' | 'offline';

interface ScanResultOverlayProps {
    type: ScanResultType;
    reason?: string;
    ticketType?: string;
    seat?: string;
    entryNumber?: number;
    maxEntries?: number;
    /** Auto-dismiss duration in ms (default: 2000) */
    duration?: number;
    onDismiss: () => void;
}

const CONFIG = {
    valid: {
        bg: theme.colors.success,
        icon: '✅',
        title: 'ПРОХОД РАЗРЕШЁН',
    },
    invalid: {
        bg: theme.colors.danger,
        icon: '❌',
        title: 'НЕДЕЙСТВИТЕЛЕН',
    },
    used: {
        bg: theme.colors.danger,
        icon: '❌',
        title: 'ИСПОЛЬЗОВАН',
    },
    offline: {
        bg: theme.colors.warning,
        icon: '⚠️',
        title: 'OFFLINE',
    },
} as const;

export default function ScanResultOverlay({
    type,
    reason,
    ticketType,
    seat,
    entryNumber,
    maxEntries,
    duration = 2000,
    onDismiss,
}: ScanResultOverlayProps) {
    const fadeAnim = useRef(new Animated.Value(0)).current;
    const scaleAnim = useRef(new Animated.Value(0.8)).current;
    const progressAnim = useRef(new Animated.Value(1)).current;

    const config = CONFIG[type];

    useEffect(() => {
        // Entrance animation
        Animated.parallel([
            Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 200,
                useNativeDriver: true,
            }),
            Animated.spring(scaleAnim, {
                toValue: 1,
                friction: 6,
                tension: 100,
                useNativeDriver: true,
            }),
        ]).start();

        // Progress bar countdown
        Animated.timing(progressAnim, {
            toValue: 0,
            duration,
            useNativeDriver: false,
        }).start();

        // Auto-dismiss timer
        const timer = setTimeout(() => {
            Animated.timing(fadeAnim, {
                toValue: 0,
                duration: 150,
                useNativeDriver: true,
            }).start(() => onDismiss());
        }, duration);

        return () => clearTimeout(timer);
    }, []);

    return (
        <Animated.View
            style={[
                styles.overlay,
                { backgroundColor: config.bg, opacity: fadeAnim },
            ]}
        >
            <Animated.View
                style={[styles.content, { transform: [{ scale: scaleAnim }] }]}
            >
                <Text style={styles.icon}>{config.icon}</Text>
                <Text style={styles.title}>{config.title}</Text>

                {ticketType && (
                    <Text style={styles.info}>
                        {ticketType}
                        {seat ? ` │ ${seat}` : ''}
                    </Text>
                )}

                {entryNumber != null && maxEntries != null && (
                    <Text style={styles.entry}>
                        Вход {entryNumber} из {maxEntries === 0 ? '∞' : maxEntries}
                    </Text>
                )}

                {reason && <Text style={styles.reason}>{reason}</Text>}

                {type === 'offline' && (
                    <Text style={styles.offline}>
                        Проверено локально{'\n'}Будет синхронизировано
                    </Text>
                )}
            </Animated.View>

            {/* Progress bar */}
            <View style={styles.progressTrack}>
                <Animated.View
                    style={[
                        styles.progressBar,
                        {
                            width: progressAnim.interpolate({
                                inputRange: [0, 1],
                                outputRange: ['0%', '100%'],
                            }),
                            backgroundColor:
                                type === 'valid' ? '#34D399' : type === 'offline' ? '#FCD34D' : '#F87171',
                        },
                    ]}
                />
            </View>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    overlay: {
        position: 'absolute',
        top: 0,
        left: 0,
        width,
        height,
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 100,
    },
    content: {
        alignItems: 'center',
        paddingHorizontal: theme.spacing.xl,
    },
    icon: {
        fontSize: 72,
        marginBottom: theme.spacing.lg,
    },
    title: {
        fontSize: theme.typography.sizes['3xl'],
        fontWeight: theme.typography.weights.bold,
        color: theme.colors.text,
        marginBottom: theme.spacing.md,
        textAlign: 'center',
    },
    info: {
        fontSize: theme.typography.sizes.xl,
        fontWeight: theme.typography.weights.medium,
        color: theme.colors.text,
        marginBottom: theme.spacing.sm,
    },
    entry: {
        fontSize: theme.typography.sizes.lg,
        color: 'rgba(255,255,255,0.8)',
        marginBottom: theme.spacing.sm,
    },
    reason: {
        fontSize: theme.typography.sizes.lg,
        color: 'rgba(255,255,255,0.9)',
        marginTop: theme.spacing.md,
        textAlign: 'center',
    },
    offline: {
        fontSize: theme.typography.sizes.base,
        color: 'rgba(255,255,255,0.8)',
        marginTop: theme.spacing.md,
        textAlign: 'center',
        lineHeight: 24,
    },
    progressTrack: {
        position: 'absolute',
        bottom: 60,
        left: 40,
        right: 40,
        height: 4,
        backgroundColor: 'rgba(255,255,255,0.2)',
        borderRadius: 2,
    },
    progressBar: {
        height: 4,
        borderRadius: 2,
    },
});
