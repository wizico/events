import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    Modal,
} from 'react-native';
import { theme } from '../theme';

// Pre-defined common gate IDs
const DEFAULT_GATES = [
    'main-entrance',
    'side-entrance',
    'vip-entrance',
    'backstage',
];

interface GateSelectorProps {
    value: string;
    onChange: (gateId: string) => void;
}

export default function GateSelector({ value, onChange }: GateSelectorProps) {
    const [modalVisible, setModalVisible] = useState(false);
    const [customGate, setCustomGate] = useState('');

    const selectGate = (gate: string) => {
        onChange(gate);
        setModalVisible(false);
    };

    return (
        <View>
            <Text style={styles.label}>Gate ID:</Text>
            <TouchableOpacity
                style={styles.selector}
                onPress={() => setModalVisible(true)}
                activeOpacity={0.7}
            >
                <Text style={value ? styles.selectorText : styles.placeholder}>
                    {value || 'Выберите точку входа'}
                </Text>
                <Text style={styles.arrow}>▼</Text>
            </TouchableOpacity>

            <Modal
                visible={modalVisible}
                transparent
                animationType="slide"
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <Text style={styles.modalTitle}>Выберите точку входа</Text>

                        <FlatList
                            data={DEFAULT_GATES}
                            keyExtractor={(item) => item}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[
                                        styles.gateItem,
                                        value === item && styles.gateItemActive,
                                    ]}
                                    onPress={() => selectGate(item)}
                                >
                                    <Text
                                        style={[
                                            styles.gateText,
                                            value === item && styles.gateTextActive,
                                        ]}
                                    >
                                        {item}
                                    </Text>
                                    {value === item && (
                                        <Text style={styles.check}>✓</Text>
                                    )}
                                </TouchableOpacity>
                            )}
                        />

                        <View style={styles.customRow}>
                            <TextInput
                                style={styles.customInput}
                                placeholder="Свой ID..."
                                placeholderTextColor={theme.colors.textDim}
                                value={customGate}
                                onChangeText={setCustomGate}
                                autoCapitalize="none"
                            />
                            <TouchableOpacity
                                style={[
                                    styles.customButton,
                                    !customGate && styles.customButtonDisabled,
                                ]}
                                onPress={() => {
                                    if (customGate) selectGate(customGate);
                                }}
                                disabled={!customGate}
                            >
                                <Text style={styles.customButtonText}>OK</Text>
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            style={styles.cancelButton}
                            onPress={() => setModalVisible(false)}
                        >
                            <Text style={styles.cancelText}>Отмена</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    label: {
        fontSize: theme.typography.sizes.sm,
        fontWeight: theme.typography.weights.medium,
        color: theme.colors.textMuted,
        marginBottom: theme.spacing.sm,
    },
    selector: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: theme.colors.bgElevated,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: 14,
    },
    selectorText: {
        fontSize: theme.typography.sizes.base,
        color: theme.colors.text,
    },
    placeholder: {
        fontSize: theme.typography.sizes.base,
        color: theme.colors.textDim,
    },
    arrow: {
        fontSize: 12,
        color: theme.colors.textMuted,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: theme.colors.bgCard,
        borderTopLeftRadius: theme.borderRadius.xl,
        borderTopRightRadius: theme.borderRadius.xl,
        paddingTop: theme.spacing.lg,
        paddingBottom: theme.spacing.xxl,
        paddingHorizontal: theme.spacing.md,
    },
    modalTitle: {
        fontSize: theme.typography.sizes.lg,
        fontWeight: theme.typography.weights.semibold,
        color: theme.colors.text,
        textAlign: 'center',
        marginBottom: theme.spacing.md,
    },
    gateItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.borderRadius.md,
        marginBottom: theme.spacing.xs,
    },
    gateItemActive: {
        backgroundColor: theme.colors.primary + '20',
    },
    gateText: {
        fontSize: theme.typography.sizes.base,
        color: theme.colors.text,
    },
    gateTextActive: {
        color: theme.colors.primaryLight,
        fontWeight: theme.typography.weights.semibold,
    },
    check: {
        fontSize: 16,
        color: theme.colors.primary,
    },
    customRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: theme.spacing.md,
        gap: theme.spacing.sm,
    },
    customInput: {
        flex: 1,
        backgroundColor: theme.colors.bgElevated,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: 12,
        fontSize: theme.typography.sizes.base,
        color: theme.colors.text,
    },
    customButton: {
        backgroundColor: theme.colors.primary,
        borderRadius: theme.borderRadius.md,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: 12,
    },
    customButtonDisabled: {
        opacity: 0.4,
    },
    customButtonText: {
        fontSize: theme.typography.sizes.base,
        fontWeight: theme.typography.weights.semibold,
        color: theme.colors.text,
    },
    cancelButton: {
        marginTop: theme.spacing.md,
        paddingVertical: 14,
        alignItems: 'center',
    },
    cancelText: {
        fontSize: theme.typography.sizes.base,
        color: theme.colors.textMuted,
    },
});
