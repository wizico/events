import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { AudioPlayer } from 'expo-audio';

/**
 * Sound feedback for scan results.
 * Triple confirmation: sound + haptic + visual (per docs/13-design-system.md)
 *
 * Uses expo-audio (SDK 55+) with createAudioPlayer for imperative usage.
 */

let validPlayer: AudioPlayer | null = null;
let invalidPlayer: AudioPlayer | null = null;

/**
 * Pre-load sound assets. Call once at app startup.
 */
export async function initSounds(): Promise<void> {
    try {
        await setAudioModeAsync({ playsInSilentMode: true });

        validPlayer = createAudioPlayer(
            require('../../assets/sounds/valid.wav'),
        );
        invalidPlayer = createAudioPlayer(
            require('../../assets/sounds/invalid.wav'),
        );
    } catch (err) {
        console.warn('[Sound] Failed to init sounds:', err);
    }
}

export function playValidSound(): void {
    try {
        if (validPlayer) {
            validPlayer.seekTo(0);
            validPlayer.play();
        }
    } catch {
        // ignore
    }
}

export function playInvalidSound(): void {
    try {
        if (invalidPlayer) {
            invalidPlayer.seekTo(0);
            invalidPlayer.play();
        }
    } catch {
        // ignore
    }
}

export function playWarningSound(): void {
    // Warning reuses invalid sound with different haptic
    try {
        if (invalidPlayer) {
            invalidPlayer.seekTo(0);
            invalidPlayer.play();
        }
    } catch {
        // ignore
    }
}

/**
 * Release players to free memory.
 */
export function unloadSounds(): void {
    try {
        validPlayer?.remove();
        invalidPlayer?.remove();
        validPlayer = null;
        invalidPlayer = null;
    } catch {
        // ignore
    }
}
