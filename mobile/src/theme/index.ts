/**
 * Design tokens mirroring docs/13-design-system.md
 * Gate Scanner (Expo React Native) theme
 */
export const theme = {
    colors: {
        // Brand
        primary: '#7C3AED',
        primaryLight: '#A78BFA',
        primaryDark: '#5B21B6',

        // Status
        success: '#10B981',
        danger: '#EF4444',
        warning: '#F59E0B',
        info: '#3B82F6',

        // Neutral (dark mode)
        bg: '#0F172A',
        bgCard: '#1E293B',
        bgElevated: '#334155',
        border: '#475569',
        text: '#F8FAFC',
        textMuted: '#94A3B8',
        textDim: '#64748B',

        // Solana
        solana: '#9945FF',
        solanaGreen: '#14F195',

        // Scan result backgrounds
        validBg: '#064E3B',       // emerald-900
        invalidBg: '#7F1D1D',     // red-900
        offlineBg: '#78350F',     // amber-900
    },

    spacing: {
        xs: 4,
        sm: 8,
        md: 16,
        lg: 24,
        xl: 32,
        xxl: 48,
    },

    borderRadius: {
        sm: 6,
        md: 8,
        lg: 12,
        xl: 16,
        full: 9999,
    },

    typography: {
        fontFamily: 'System',  // Will use Inter if loaded via expo-font
        sizes: {
            xs: 12,
            sm: 14,
            base: 16,
            lg: 18,
            xl: 20,
            '2xl': 24,
            '3xl': 30,
            '4xl': 36,
        },
        weights: {
            normal: '400' as const,
            medium: '500' as const,
            semibold: '600' as const,
            bold: '700' as const,
        },
    },

    shadows: {
        sm: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 1 },
            shadowOpacity: 0.3,
            shadowRadius: 2,
            elevation: 2,
        },
        md: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.3,
            shadowRadius: 6,
            elevation: 4,
        },
        lg: {
            shadowColor: '#000',
            shadowOffset: { width: 0, height: 10 },
            shadowOpacity: 0.3,
            shadowRadius: 15,
            elevation: 8,
        },
        glow: {
            shadowColor: '#7C3AED',
            shadowOffset: { width: 0, height: 0 },
            shadowOpacity: 0.3,
            shadowRadius: 20,
            elevation: 8,
        },
    },

    animation: {
        fast: 150,
        base: 200,
        slow: 300,
    },
} as const;

export type Theme = typeof theme;
