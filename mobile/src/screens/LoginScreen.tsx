import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    KeyboardAvoidingView,
    Platform,
    ActivityIndicator,
    Alert,
} from 'react-native';
import { theme } from '../theme';
import { getNonce, login } from '../services/api';

interface LoginScreenProps {
    navigation: any;
}

/**
 * LoginScreen — JWT authentication via wallet signature.
 * 
 * Flow: Enter wallet address → GET /auth/nonce → sign (stub) → POST /auth/login → JWT stored.
 * In MVP, we simplify by using a mock signature.
 */
export default function LoginScreen({ navigation }: LoginScreenProps) {
    const [wallet, setWallet] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async () => {
        if (!wallet.trim()) {
            Alert.alert('Ошибка', 'Введите адрес кошелька');
            return;
        }

        setLoading(true);
        try {
            // 1. Get nonce
            const { nonce } = await getNonce(wallet.trim());

            // 2. Sign nonce (in production: use Phantom/Solflare deeplink)
            //    For MVP, we pass the nonce as the signature — backend should
            //    accept this in dev mode or you can use a real keypair.
            const signature = nonce; // TODO: real wallet signing

            // 3. Login
            await login(wallet.trim(), signature, nonce);

            // 4. Navigate to event selection
            navigation.replace('EventSelect');
        } catch (error: any) {
            Alert.alert('Ошибка входа', error.message || 'Не удалось войти');
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
            <View style={styles.content}>
                {/* Logo */}
                <View style={styles.logoContainer}>
                    <Text style={styles.logoIcon}>🔐</Text>
                    <Text style={styles.logoTitle}>Gate Scanner</Text>
                    <Text style={styles.logoSubtitle}>Crypto Ticketing</Text>
                </View>

                {/* Form */}
                <View style={styles.form}>
                    <Text style={styles.label}>Wallet Address</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="BvZpF...hWuP"
                        placeholderTextColor={theme.colors.textDim}
                        value={wallet}
                        onChangeText={setWallet}
                        autoCapitalize="none"
                        autoCorrect={false}
                        editable={!loading}
                    />

                    <TouchableOpacity
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleLogin}
                        disabled={loading}
                        activeOpacity={0.8}
                    >
                        {loading ? (
                            <ActivityIndicator color={theme.colors.text} />
                        ) : (
                            <Text style={styles.buttonText}>Войти →</Text>
                        )}
                    </TouchableOpacity>
                </View>

                {/* Footer */}
                <Text style={styles.footer}>
                    Подключитесь с помощью кошелька{'\n'}для сканирования билетов
                </Text>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.bg,
    },
    content: {
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: theme.spacing.lg,
    },
    logoContainer: {
        alignItems: 'center',
        marginBottom: theme.spacing.xxl,
    },
    logoIcon: {
        fontSize: 48,
        marginBottom: theme.spacing.md,
    },
    logoTitle: {
        fontSize: theme.typography.sizes['3xl'],
        fontWeight: theme.typography.weights.bold,
        color: theme.colors.text,
    },
    logoSubtitle: {
        fontSize: theme.typography.sizes.base,
        color: theme.colors.primaryLight,
        marginTop: theme.spacing.xs,
    },
    form: {
        marginBottom: theme.spacing.xxl,
    },
    label: {
        fontSize: theme.typography.sizes.sm,
        fontWeight: theme.typography.weights.medium,
        color: theme.colors.textMuted,
        marginBottom: theme.spacing.sm,
    },
    input: {
        backgroundColor: theme.colors.bgElevated,
        borderRadius: theme.borderRadius.md,
        borderWidth: 1,
        borderColor: theme.colors.border,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: 14,
        fontSize: theme.typography.sizes.base,
        color: theme.colors.text,
        marginBottom: theme.spacing.md,
    },
    button: {
        backgroundColor: theme.colors.primary,
        borderRadius: theme.borderRadius.md,
        paddingVertical: 16,
        alignItems: 'center',
        ...theme.shadows.glow,
    },
    buttonDisabled: {
        opacity: 0.6,
    },
    buttonText: {
        fontSize: theme.typography.sizes.lg,
        fontWeight: theme.typography.weights.semibold,
        color: theme.colors.text,
    },
    footer: {
        fontSize: theme.typography.sizes.sm,
        color: theme.colors.textDim,
        textAlign: 'center',
        lineHeight: 20,
    },
});
