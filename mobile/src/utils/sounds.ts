/**
 * Sound feedback stubs for scan results.
 * 
 * In production, load actual .mp3 files via expo-av:
 *   import { Audio } from 'expo-av';
 *   const validSound = new Audio.Sound();
 *   await validSound.loadAsync(require('../../assets/valid.mp3'));
 * 
 * For now these are no-ops to avoid requiring audio files at init.
 */

export function playValidSound() {
    // TODO: load and play valid.mp3 chime
    console.log('[Sound] ✅ valid chime');
}

export function playInvalidSound() {
    // TODO: load and play invalid.mp3 buzz
    console.log('[Sound] ❌ invalid buzz');
}

export function playWarningSound() {
    // TODO: load and play warning sound
    console.log('[Sound] ⚠️ warning tone');
}
