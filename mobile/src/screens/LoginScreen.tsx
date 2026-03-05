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
import { emailLogin } from '../services/api';

interface LoginScreenProps {
    navigation: any;
}

/**
 * LoginScreen — Email/Password authentication.
 * 
 * Flow: Enter email + password → POST /auth/email-login → JWT stored → navigate to EventSelect.
 */
export default function LoginScreen({ navigation }: LoginScreenProps) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async () => {
        if (!email.trim()) {
            Alert.alert('Ошибка', 'Введите email');
            return;
        }
        if (!password.trim()) {
            Alert.alert('Ошибка', 'Введите пароль');
            return;
        }

        setLoading(true);
        try {
            await emailLogin(email.trim(), password);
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
                    <Text style={styles.label}>Email</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="email@example.com"
                        placeholderTextColor={theme.colors.textDim}
                        value={email}
                        onChangeText={setEmail}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="email-address"
                        textContentType="emailAddress"
                        editable={!loading}
                    />

                    <Text style={styles.label}>Пароль</Text>
                    <TextInput
                        style={styles.input}
                        placeholder="••••••••"
                        placeholderTextColor={theme.colors.textDim}
                        value={password}
                        onChangeText={setPassword}
                        secureTextEntry
                        textContentType="password"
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
                    Введите email и пароль{'\n'}для сканирования билетов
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
