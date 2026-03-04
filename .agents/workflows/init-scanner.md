---
description: Initialize the gate scanner (Expo React Native)
---

# Initialize Gate Scanner

1. Read required docs:
```
docs/06-user-flows.md — Flow C (Gate Scanner)
docs/13-design-system.md — ScanResultOverlay, React Native theme
docs/05-qr-and-anti-fraud.md — QR verification logic
```

2. Create Expo project:
```bash
cd /Users/pavelkrayev/Desktop/WORK/WIZICO/Проекты/r&d/crypto-ticketing/mobile
npx -y create-expo-app . --template blank-typescript
```

3. Install dependencies:
```bash
npx expo install expo-camera expo-haptics expo-secure-store expo-barcode-scanner
pnpm add tweetnacl bs58 @react-navigation/native @react-navigation/stack
npx expo install react-native-screens react-native-safe-area-context
```

4. Create theme from docs/13-design-system.md:
- Copy React Native Theme object to `src/theme/index.ts`
- Must match CSS Variables from design system

5. Create component structure:
```
src/
  screens/
    LoginScreen.tsx        — JWT auth
    EventSelectScreen.tsx  — choose event + gate
    ScannerScreen.tsx      — camera + QR decoding
    ScanResultScreen.tsx   — fullscreen ✅/❌/⚠️ overlay
  components/
    ScanResultOverlay.tsx  — from docs/13-design-system.md
    EventSelector.tsx
    GateSelector.tsx
    OfflineIndicator.tsx
  services/
    verifyApi.ts           — POST /verify
    offlineCache.ts        — SQLite cache for offline mode
    qrDecoder.ts           — decode + verify Ed25519 signature
  theme/
    index.ts               — design tokens
  utils/
    haptics.ts             — success/error haptic feedback
    sounds.ts              — valid.mp3 / invalid.mp3
```

6. Start dev server:
```bash
npx expo start
```
