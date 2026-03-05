import { useAuth } from './hooks/useAuth';
import { useTicket } from './hooks/useTicket';
import { useQr } from './hooks/useQr';
import { TicketCard } from './components/TicketCard/TicketCard';
import styles from './App.module.css';

export function App() {
    const auth = useAuth();
    const { ticket, loading: ticketLoading, error: ticketError, refetch } = useTicket(
        auth.ticket,
        auth.isMock,
        auth.isAuthenticated,
    );
    const { qr, secondsLeft, loading: qrLoading, error: qrError } = useQr(auth.isMock, auth.isAuthenticated);

    // Loading state
    if (auth.isLoading || ticketLoading) {
        return (
            <div className={styles.app}>
                <div className={styles.loadingState}>
                    <div className={styles.spinner} />
                    <p className={styles.loadingText}>Загружаем ваш билет...</p>
                </div>
            </div>
        );
    }

    // Error state
    if (auth.error || ticketError) {
        return (
            <div className={styles.app}>
                <div className={styles.errorState}>
                    <span className={styles.errorIcon}>😕</span>
                    <p className={styles.errorMessage}>{auth.error || ticketError}</p>
                    <button className={styles.retryBtn} onClick={refetch} type="button">
                        Повторить
                    </button>
                </div>
            </div>
        );
    }

    // No ticket
    if (!ticket) {
        return (
            <div className={styles.app}>
                <div className={styles.errorState}>
                    <span className={styles.errorIcon}>🎫</span>
                    <p className={styles.errorMessage}>Билет не найден</p>
                </div>
            </div>
        );
    }

    return (
        <div className={styles.app}>
            <div className={styles.container}>
                {/* Demo mode banner */}
                {auth.isMock && (
                    <div className={styles.demoBanner}>
                        ⚠️ Демо-режим — отображаются тестовые данные
                    </div>
                )}

                {/* QR error — ticket used/revoked/expired */}
                {qrError && (
                    <div className={styles.errorState} style={{ marginBottom: 16 }}>
                        <span className={styles.errorIcon}>
                            {qrError.includes('used') ? '✅' : qrError.includes('revoked') ? '🚫' : '⚠️'}
                        </span>
                        <p className={styles.errorMessage}>
                            {qrError.includes('used')
                                ? 'Этот билет уже использован'
                                : qrError.includes('revoked')
                                    ? 'Этот билет отменён'
                                    : 'Не удалось загрузить QR-код'}
                        </p>
                    </div>
                )}

                {/* Main ticket card */}
                <TicketCard
                    ticket={ticket}
                    qr={qr}
                    secondsLeft={secondsLeft}
                    qrLoading={qrLoading}
                />

                {/* Footer */}
                <footer className={styles.footer}>
                    <p>
                        Powered by{' '}
                        <a
                            href="https://solana.com"
                            target="_blank"
                            rel="noopener noreferrer"
                            className={styles.footerLink}
                        >
                            Solana
                        </a>
                    </p>
                </footer>
            </div>
        </div>
    );
}
