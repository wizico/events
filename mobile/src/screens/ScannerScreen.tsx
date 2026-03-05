import React, { useState, useRef, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, Alert, AppState, TouchableOpacity, ActivityIndicator } from 'react-native';
import { CameraView, useCameraPermissions, BarcodeScanningResult } from 'expo-camera';
import NetInfo from '@react-native-community/netinfo';
import { theme } from '../theme';
import { verifyTicket } from '../services/verifyApi';
import {
    initialSync,
    verifyOfflineTicket,
    autoSync,
    getSyncStatus,
    SyncStatus,
} from '../services/offlineService';
import { playSuccess, playError, playWarning } from '../utils/haptics';
import { initSounds, unloadSounds, playValidSound, playInvalidSound, playWarningSound } from '../utils/sounds';
import ScanResultOverlay, { ScanResultType } from '../components/ScanResultOverlay';

interface ScannerScreenProps {
    navigation: any;
    route: {
        params: {
            eventId: string;
            eventTitle: string;
            gateId: string;
        };
    };
}

interface ScanResult {
    type: ScanResultType;
    reason?: string;
    ticketType?: string;
    seat?: string;
    entryNumber?: number;
    maxEntries?: number;
}

/**
 * ScannerScreen — camera viewfinder with QR barcode scanning.
 * Flow C Step 2: Camera → on scan → POST /verify → show overlay 2s → back to camera.
 */
export default function ScannerScreen({ navigation, route }: ScannerScreenProps) {
    const { eventId, eventTitle, gateId } = route.params;
    const [permission, requestPermission] = useCameraPermissions();
    const [scanResult, setScanResult] = useState<ScanResult | null>(null);
    const [scanCount, setScanCount] = useState(0);
    const [isScanning, setIsScanning] = useState(true);
    const [isOnline, setIsOnline] = useState(true);
    const [isSyncing, setIsSyncing] = useState(false);
    const [syncInfo, setSyncInfo] = useState<SyncStatus | null>(null);
    const lastScannedRef = useRef<string>('');
    const wasOfflineRef = useRef(false);

    // NetInfo: track online/offline + autoSync on reconnect
    useEffect(() => {
        const unsubscribe = NetInfo.addEventListener(async (state) => {
            const online = state.isConnected ?? true;
            setIsOnline(online);

            if (online && wasOfflineRef.current) {
                // Reconnected — run auto sync
                setIsSyncing(true);
                try {
                    await autoSync(eventId);
                    const status = await getSyncStatus(eventId);
                    setSyncInfo(status);
                } catch { }
                setIsSyncing(false);
            }

            wasOfflineRef.current = !online;
        });
        return () => unsubscribe();
    }, [eventId]);

    // Init: camera permission, sounds, initial sync
    useEffect(() => {
        if (!permission?.granted) {
            requestPermission();
        }
        initSounds();

        // Initial sync — download tickets cache
        (async () => {
            try {
                const status = await initialSync(eventId);
                setSyncInfo(status);
            } catch { }
        })();

        return () => {
            unloadSounds();
        };
    }, []);

    const handleBarCodeScanned = async (result: BarcodeScanningResult) => {
        if (!isScanning) return;

        const rawData = result.data;

        // Prevent double-scan of same QR
        if (rawData === lastScannedRef.current) return;
        lastScannedRef.current = rawData;
        setIsScanning(false);

        try {
            if (isOnline) {
                // Online verification
                const response = await verifyTicket(rawData, gateId);

                const resultType: ScanResultType =
                    response.result === 'valid' ? 'valid' :
                        response.result === 'used' ? 'used' : 'invalid';

                // Haptic + sound feedback
                if (resultType === 'valid') {
                    playSuccess();
                    playValidSound();
                } else {
                    playError();
                    playInvalidSound();
                }

                setScanResult({
                    type: resultType,
                    reason: response.reason,
                    ticketType: response.ticketType,
                    seat: response.seat,
                    entryNumber: response.entryNumber,
                    maxEntries: response.maxEntries,
                });

                if (resultType === 'valid') {
                    setScanCount((c) => c + 1);
                }
            } else {
                // Offline verification via offlineService (Ed25519 + nonce + policy)
                const offlineResult = await verifyOfflineTicket(rawData, eventId, gateId);

                if (offlineResult.result === 'offline_valid') {
                    playWarning();
                    playWarningSound();
                    setScanResult({
                        type: 'offline',
                        ticketType: offlineResult.ticketType,
                        entryNumber: offlineResult.entryNumber,
                        maxEntries: offlineResult.maxEntries,
                    });
                    setScanCount((c) => c + 1);
                } else if (
                    offlineResult.result === 'blocked' ||
                    offlineResult.result === 'bad_signature' ||
                    offlineResult.result === 'expired' ||
                    offlineResult.result === 'not_found'
                ) {
                    playError();
                    playInvalidSound();
                    setScanResult({
                        type: 'invalid',
                        reason: offlineResult.reason,
                    });
                } else {
                    // used, invalid
                    playError();
                    playInvalidSound();
                    setScanResult({
                        type: offlineResult.result === 'used' ? 'used' : 'invalid',
                        reason: offlineResult.reason,
                    });
                }

                // Update sync status after offline scan
                const status = await getSyncStatus(eventId);
                setSyncInfo(status);
            }
        } catch (error: any) {
            playError();
            playInvalidSound();
            setScanResult({
                type: 'invalid',
                reason: error.message || 'Ошибка верификации',
            });
        }
    };

    const handleOverlayDismiss = () => {
        setScanResult(null);
        lastScannedRef.current = '';
        setIsScanning(true);
    };

    // DEV-only: simulate scan results without camera
    const simulateScan = (type: ScanResultType) => {
        if (scanResult) return; // prevent double-trigger
        setIsScanning(false);

        if (type === 'valid') {
            playSuccess();
            playValidSound();
            setScanResult({
                type: 'valid',
                ticketType: 'Standard',
                seat: 'A12',
                entryNumber: 1,
                maxEntries: 1,
            });
            setScanCount((c) => c + 1);
        } else if (type === 'used') {
            playError();
            playInvalidSound();
            setScanResult({
                type: 'used',
                reason: 'Уже использован 09:45, main-gate',
            });
        } else {
            playWarning();
            playWarningSound();
            setScanResult({
                type: 'offline',
                reason: 'Проверено локально',
            });
        }
    };

    if (!permission) {
        return (
            <View style={styles.container}>
                <Text style={styles.permText}>Запрос разрешения камеры...</Text>
            </View>
        );
    }

    if (!permission.granted) {
        return (
            <View style={styles.container}>
                <Text style={styles.permText}>
                    📷 Для сканирования билетов{'\n'}нужен доступ к камере
                </Text>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            {/* Camera */}
            <CameraView
                style={styles.camera}
                facing="back"
                autofocus="on"
                barcodeScannerSettings={{
                    barcodeTypes: ['qr'],
                }}
                onBarcodeScanned={isScanning ? handleBarCodeScanned : undefined}
            />

            {/* Scan area overlay — absolute positioned on top of camera */}
            <View style={styles.overlay} pointerEvents="none">
                <View style={styles.scanAreaContainer}>
                    <View style={styles.scanArea}>
                        <View style={[styles.corner, styles.topLeft]} />
                        <View style={[styles.corner, styles.topRight]} />
                        <View style={[styles.corner, styles.bottomLeft]} />
                        <View style={[styles.corner, styles.bottomRight]} />
                    </View>
                </View>
            </View>

            {/* Bottom bar */}
            <View style={styles.bottomBar}>
                <View style={styles.statusRow}>
                    <View style={styles.statusItem}>
                        <View
                            style={[
                                styles.statusDot,
                                { backgroundColor: isOnline ? theme.colors.success : theme.colors.warning },
                            ]}
                        />
                        <Text style={styles.statusText}>
                            {isSyncing ? 'Syncing...' : isOnline ? 'Online' : '⚠️ Offline'}
                        </Text>
                        {isSyncing && (
                            <ActivityIndicator size="small" color={theme.colors.primaryLight} style={{ marginLeft: 6 }} />
                        )}
                    </View>
                    <Text style={styles.gateText}>
                        Gate: {gateId}
                    </Text>
                </View>
                <View style={styles.countRow}>
                    <Text style={styles.eventTitle} numberOfLines={1}>
                        {eventTitle}
                    </Text>
                    <Text style={styles.countText}>
                        Сканирований: {scanCount}
                    </Text>
                </View>
                {syncInfo && (
                    <View style={styles.cacheRow}>
                        <Text style={styles.cacheText}>
                            📦 Кеш: {syncInfo.ticketCount} билетов
                        </Text>
                        {syncInfo.pendingLogs > 0 && (
                            <Text style={[styles.cacheText, { color: theme.colors.warning }]}>
                                📤 В очереди: {syncInfo.pendingLogs}
                            </Text>
                        )}
                    </View>
                )}
            </View>

            {/* DEV-only: Mock scan buttons */}
            {__DEV__ && !scanResult && (
                <View style={styles.devPanel}>
                    <Text style={styles.devLabel}>🧪 DEV Simulate:</Text>
                    <View style={styles.devButtons}>
                        <TouchableOpacity
                            style={[styles.devBtn, { backgroundColor: theme.colors.success }]}
                            onPress={() => simulateScan('valid')}
                        >
                            <Text style={styles.devBtnText}>✅ Valid</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.devBtn, { backgroundColor: theme.colors.danger }]}
                            onPress={() => simulateScan('used')}
                        >
                            <Text style={styles.devBtnText}>❌ Invalid</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.devBtn, { backgroundColor: theme.colors.warning }]}
                            onPress={() => simulateScan('offline')}
                        >
                            <Text style={styles.devBtnText}>⚠️ Offline</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* Scan result overlay */}
            {scanResult && (
                <ScanResultOverlay
                    type={scanResult.type}
                    reason={scanResult.reason}
                    ticketType={scanResult.ticketType}
                    seat={scanResult.seat}
                    entryNumber={scanResult.entryNumber}
                    maxEntries={scanResult.maxEntries}
                    onDismiss={handleOverlayDismiss}
                />
            )}
        </View>
    );
}

const SCAN_AREA_SIZE = 250;
const CORNER_SIZE = 30;
const CORNER_WIDTH = 4;

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: theme.colors.bg,
    },
    camera: {
        flex: 1,
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scanAreaContainer: {
        width: SCAN_AREA_SIZE,
        height: SCAN_AREA_SIZE,
    },
    scanArea: {
        width: '100%',
        height: '100%',
        position: 'relative',
    },
    corner: {
        position: 'absolute',
        width: CORNER_SIZE,
        height: CORNER_SIZE,
    },
    topLeft: {
        top: 0,
        left: 0,
        borderTopWidth: CORNER_WIDTH,
        borderLeftWidth: CORNER_WIDTH,
        borderColor: theme.colors.primary,
        borderTopLeftRadius: 4,
    },
    topRight: {
        top: 0,
        right: 0,
        borderTopWidth: CORNER_WIDTH,
        borderRightWidth: CORNER_WIDTH,
        borderColor: theme.colors.primary,
        borderTopRightRadius: 4,
    },
    bottomLeft: {
        bottom: 0,
        left: 0,
        borderBottomWidth: CORNER_WIDTH,
        borderLeftWidth: CORNER_WIDTH,
        borderColor: theme.colors.primary,
        borderBottomLeftRadius: 4,
    },
    bottomRight: {
        bottom: 0,
        right: 0,
        borderBottomWidth: CORNER_WIDTH,
        borderRightWidth: CORNER_WIDTH,
        borderColor: theme.colors.primary,
        borderBottomRightRadius: 4,
    },
    bottomBar: {
        backgroundColor: theme.colors.bgCard,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.md,
        paddingBottom: theme.spacing.xl,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
    },
    statusRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: theme.spacing.sm,
    },
    statusItem: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        marginRight: 6,
    },
    statusText: {
        fontSize: theme.typography.sizes.sm,
        color: theme.colors.textMuted,
    },
    gateText: {
        fontSize: theme.typography.sizes.sm,
        color: theme.colors.textMuted,
        fontWeight: theme.typography.weights.medium,
    },
    countRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    eventTitle: {
        fontSize: theme.typography.sizes.base,
        fontWeight: theme.typography.weights.semibold,
        color: theme.colors.text,
        flex: 1,
        marginRight: theme.spacing.md,
    },
    countText: {
        fontSize: theme.typography.sizes.base,
        fontWeight: theme.typography.weights.bold,
        color: theme.colors.primaryLight,
    },
    permText: {
        fontSize: theme.typography.sizes.lg,
        color: theme.colors.textMuted,
        textAlign: 'center',
        padding: theme.spacing.xl,
        lineHeight: 26,
        flex: 1,
        textAlignVertical: 'center',
    },
    // Cache status row
    cacheRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginTop: theme.spacing.xs,
    },
    cacheText: {
        fontSize: theme.typography.sizes.xs,
        color: theme.colors.textDim,
    },
    // DEV-only styles
    devPanel: {
        backgroundColor: theme.colors.bgCard,
        paddingHorizontal: theme.spacing.md,
        paddingVertical: theme.spacing.sm,
        borderTopWidth: 1,
        borderTopColor: theme.colors.border,
    },
    devLabel: {
        fontSize: theme.typography.sizes.xs,
        color: theme.colors.textDim,
        marginBottom: theme.spacing.xs,
    },
    devButtons: {
        flexDirection: 'row',
        gap: theme.spacing.sm,
    },
    devBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: theme.borderRadius.md,
        alignItems: 'center',
    },
    devBtnText: {
        fontSize: theme.typography.sizes.sm,
        fontWeight: theme.typography.weights.bold,
        color: theme.colors.text,
    },
});
