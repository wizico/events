import * as Haptics from 'expo-haptics';

/**
 * Haptic feedback helpers for scan results.
 * Triple confirmation: sound + haptic + visual (per docs/13-design-system.md)
 */

export function playSuccess() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

export function playError() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
}

export function playWarning() {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
}

export function playImpact() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}
