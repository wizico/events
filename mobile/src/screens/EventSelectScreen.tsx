import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../theme';
import { getEvents, removeToken } from '../services/api';
import EventSelector from '../components/EventSelector';
import GateSelector from '../components/GateSelector';
import OfflineIndicator from '../components/OfflineIndicator';

interface EventSelectScreenProps {
    navigation: any;
}

/**
 * EventSelectScreen — choose event + gate before starting scanner.
 * Flow C Step 1: Select event → select gate → Start scanning
 */
export default function EventSelectScreen({ navigation }: EventSelectScreenProps) {
    const insets = useSafeAreaInsets();
    const [events, setEvents] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedEvent, setSelectedEvent] = useState<any>(null);
    const [gateId, setGateId] = useState('');

    useEffect(() => {
        loadEvents();
    }, []);

    const loadEvents = async () => {
        setLoading(true);
        try {
            const data = await getEvents();
            // Only show active events
            const activeEvents = Array.isArray(data)
                ? data.filter((e: any) => e.status === 'active')
                : [];
            setEvents(activeEvents);
        } catch (error: any) {
            Alert.alert('Ошибка', 'Не удалось загрузить мероприятия');
        } finally {
            setLoading(false);
        }
    };

    const handleStartScanning = () => {
        if (!selectedEvent) {
            Alert.alert('Выберите мероприятие');
            return;
        }
        if (!gateId) {
            Alert.alert('Выберите точку входа');
            return;
        }

        navigation.navigate('Scanner', {
            eventId: selectedEvent.id,
            eventTitle: selectedEvent.title,
            gateId,
        });
    };

    const handleLogout = async () => {
        Alert.alert('Выход', 'Вы уверены, что хотите выйти?', [
            { text: 'Отмена', style: 'cancel' },
            {
                text: 'Выйти',
                style: 'destructive',
                onPress: async () => {
                    await removeToken();
                    navigation.replace('Login');
                },
            },
        ]);
    };

    return (
        <View style={styles.container}>
            {/* Header with safe area */}
            <View
                style={[
                    styles.header,
                    { paddingTop: insets.top + theme.spacing.md },
                ]}
            >
                <Text style={styles.headerTitle}>🔐 Gate Scanner</Text>
                <View style={styles.headerRight}>
                    <OfflineIndicator />
                    <TouchableOpacity
                        onPress={handleLogout}
                        style={styles.logoutButton}
                        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                    >
                        <Text style={styles.logoutText}>Выйти</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {/* Event selection */}
            {!selectedEvent ? (
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Выберите мероприятие:</Text>
                    <EventSelector
                        events={events}
                        loading={loading}
                        onSelect={setSelectedEvent}
                    />
                </View>
            ) : (
                <View style={styles.selectedSection}>
                    {/* Selected event card */}
                    <View style={styles.selectedCard}>
                        <View style={styles.selectedCardHeader}>
                            <Text style={styles.selectedTitle}>{selectedEvent.title}</Text>
                            <TouchableOpacity onPress={() => setSelectedEvent(null)}>
                                <Text style={styles.changeText}>Изменить</Text>
                            </TouchableOpacity>
                        </View>
                        {selectedEvent.venue && (
                            <Text style={styles.selectedVenue}>📍 {selectedEvent.venue}</Text>
                        )}
                    </View>

                    {/* Gate selection */}
                    <View style={styles.gateSection}>
                        <GateSelector value={gateId} onChange={setGateId} />
                    </View>

                    {/* Start button */}
                    <TouchableOpacity
                        style={[
                            styles.startButton,
                            (!gateId) && styles.startButtonDisabled,
                        ]}
                        onPress={handleStartScanning}
                        disabled={!gateId}
                        activeOpacity={0.8}
                    >
                        <Text style={styles.startButtonText}>Начать сканирование →</Text>
                    </TouchableOpacity>
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.bg,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: theme.spacing.md,
        paddingBottom: theme.spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: theme.colors.border,
    },
    headerTitle: {
        fontSize: theme.typography.sizes.xl,
        fontWeight: theme.typography.weights.bold,
        color: theme.colors.text,
    },
    headerRight: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    logoutButton: {
        paddingHorizontal: theme.spacing.sm,
        paddingVertical: theme.spacing.xs,
    },
    logoutText: {
        fontSize: theme.typography.sizes.sm,
        color: theme.colors.danger,
        fontWeight: theme.typography.weights.medium,
    },
    section: {
        flex: 1,
    },
    sectionTitle: {
        fontSize: theme.typography.sizes.lg,
        fontWeight: theme.typography.weights.semibold,
        color: theme.colors.text,
        paddingHorizontal: theme.spacing.md,
        paddingTop: theme.spacing.md,
        paddingBottom: theme.spacing.sm,
    },
    selectedSection: {
        flex: 1,
        padding: theme.spacing.md,
    },
    selectedCard: {
        backgroundColor: theme.colors.bgCard,
        borderRadius: theme.borderRadius.lg,
        padding: theme.spacing.md,
        borderWidth: 1,
        borderColor: theme.colors.primary + '40',
        marginBottom: theme.spacing.lg,
    },
    selectedCardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    selectedTitle: {
        fontSize: theme.typography.sizes.lg,
        fontWeight: theme.typography.weights.semibold,
        color: theme.colors.text,
        flex: 1,
    },
    changeText: {
        fontSize: theme.typography.sizes.sm,
        color: theme.colors.primaryLight,
        fontWeight: theme.typography.weights.medium,
    },
    selectedVenue: {
        fontSize: theme.typography.sizes.sm,
        color: theme.colors.textMuted,
        marginTop: theme.spacing.sm,
    },
    gateSection: {
        marginBottom: theme.spacing.xl,
    },
    startButton: {
        backgroundColor: theme.colors.success,
        borderRadius: theme.borderRadius.lg,
        paddingVertical: 18,
        alignItems: 'center',
        marginTop: 'auto',
        ...theme.shadows.md,
    },
    startButtonDisabled: {
        opacity: 0.4,
    },
    startButtonText: {
        fontSize: theme.typography.sizes.lg,
        fontWeight: theme.typography.weights.bold,
        color: theme.colors.text,
    },
});
