'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import type {
    PublicEventDetailDto,
    PublicTicketTypeDto,
    PurchaseResponse,
    PriceBreakdown,
    CreatePurchasePayload,
    PaymentData,
} from '@/lib/types';
import { createPurchase, fetchOrder, cancelOrder, ApiError } from '@/lib/api';
import { formatPrice } from '@/lib/formatters';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { IconPhone, IconCreditCard /* IconSolana */ } from '@/components/icons';
import { StripePaymentForm } from './StripePaymentForm';
import { CountdownTimer } from './CountdownTimer';
import styles from './CheckoutForm.module.css';

type CheckoutStep = 'idle' | 'validating' | 'creating' | 'awaiting_payment' | 'paid' | 'minting' | 'completed';
type PaymentMethod = 'kaspi' | 'stripe' | 'sol';

interface ContactFormData {
    email: string;
    phone: string;
}

interface SeatTicketPair {
    seatId: string;
    ticketTypeId: string;
}

interface CheckoutFormProps {
    event: PublicEventDetailDto;
    ticketTypes: PublicTicketTypeDto[];
    preselectedTypeId?: string;
    seatTicketPairs?: SeatTicketPair[];
}

// FIX m5: Payment method config with SVG icons
// FIX C2/m4: SOL disabled — confirm-sol has no on-chain verification
const PAYMENT_METHODS: { key: PaymentMethod; label: string; icon: typeof IconPhone }[] = [
    { key: 'kaspi', label: 'Kaspi QR', icon: IconPhone },
    { key: 'stripe', label: 'Карта', icon: IconCreditCard },
    // { key: 'sol', label: 'SOL', icon: IconSolana }, // disabled until on-chain verification
];

export function CheckoutForm({ event, ticketTypes, preselectedTypeId, seatTicketPairs = [] }: CheckoutFormProps) {
    const router = useRouter();
    const hasPreselectedSeats = seatTicketPairs.length > 0;

    // Seat lock countdown: 5 minutes from page load (matches backend LOCK_TTL_SECONDS)
    const [seatLockExpiresAt] = useState(() =>
        hasPreselectedSeats ? new Date(Date.now() + 5 * 60 * 1000).toISOString() : '',
    );
    const handleLockExpired = useCallback(() => {
        router.back();
    }, [router]);
    // FIX C3: Generate idempotency key ONCE on mount, reuse for retries
    const idempotencyKeyRef = useRef(crypto.randomUUID());

    // ─── State ────────────────────────────────────────────────
    const [step, setStep] = useState<CheckoutStep>('idle');
    const [selectedType, setSelectedType] = useState<PublicTicketTypeDto>(
        ticketTypes.find((tt) => tt.id === preselectedTypeId) ?? ticketTypes[0],
    );
    const [quantity, setQuantity] = useState(hasPreselectedSeats ? seatTicketPairs.length : 1);
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('kaspi');
    const [orderId, setOrderId] = useState<string | null>(null);
    // M3: Track all order IDs for multi-seat purchases
    const [allOrderIds, setAllOrderIds] = useState<string[]>([]);
    // FIX m1: Use typed PaymentData instead of Record<string, unknown>
    const [paymentData, setPaymentData] = useState<PaymentData | null>(null);
    const [expiresAt, setExpiresAt] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [pollingActive, setPollingActive] = useState(false);
    // FIX M3: Store real price breakdown from server response
    const [serverBreakdown, setServerBreakdown] = useState<PriceBreakdown | null>(null);

    const {
        register,
        handleSubmit,
        formState: { errors: formErrors },
    } = useForm<ContactFormData>({
        defaultValues: { email: '', phone: '' },
    });

    // ─── Price calculation ────────────────────────────────────
    // FIX M3: Use server breakdown when available, otherwise client-side estimate
    const ticketPrice = hasPreselectedSeats
        ? seatTicketPairs.reduce((sum, pair) => {
            const tt = ticketTypes.find(t => t.id === pair.ticketTypeId);
            return sum + (tt?.priceFiat ?? selectedType.priceFiat ?? 0);
        }, 0)
        : (selectedType.priceFiat != null ? selectedType.priceFiat * quantity : 0);
    const estimatedFee = Math.round(ticketPrice * 0.05);
    const displayBreakdown = serverBreakdown ?? {
        ticketPrice,
        serviceFee: estimatedFee,
        paymentFee: 0,
        total: ticketPrice + estimatedFee,
    };
    const isEstimate = !serverBreakdown;

    // Russian pluralization helper
    const pluralize = (n: number, forms: [string, string, string]) => {
        const abs = Math.abs(n) % 100;
        const n1 = abs % 10;
        if (abs > 10 && abs < 20) return forms[2];
        if (n1 > 1 && n1 < 5) return forms[1];
        if (n1 === 1) return forms[0];
        return forms[2];
    };

    // FIX M2: Cap quantity at available stock
    const maxQuantity = Math.min(5, selectedType.available ?? 5);

    // ─── Polling ──────────────────────────────────────────────
    // FIX M5: Track polling start time to enforce max duration (20 min)
    const pollingStartRef = useRef<number>(0);
    const MAX_POLLING_MS = 20 * 60 * 1000; // 20 minutes

    useEffect(() => {
        if (!pollingActive || allOrderIds.length === 0) return;

        if (pollingStartRef.current === 0) {
            pollingStartRef.current = Date.now();
        }

        const interval = setInterval(async () => {
            // FIX M5: Stop polling after max duration
            if (Date.now() - pollingStartRef.current > MAX_POLLING_MS) {
                setPollingActive(false);
                setStep('idle');
                idempotencyKeyRef.current = crypto.randomUUID();
                setError('Превышен лимит ожидания. Попробуйте снова.');
                return;
            }

            try {
                // M3: Poll all orders, consider completed when ALL are completed
                const results = await Promise.all(
                    allOrderIds.map(id => fetchOrder(id))
                );

                const allCompleted = results.every(o => o.status === 'completed');
                const anyFailed = results.some(o =>
                    o.status === 'expired' || o.status === 'cancelled' || o.status === 'failed'
                );
                const anyPaid = results.some(o => o.paymentStatus === 'paid');
                const anyMinting = results.some(o => o.mintStatus === 'minting');

                if (allCompleted) {
                    setStep('completed');
                    setPollingActive(false);
                    pollingStartRef.current = 0;
                    // C3: Clear seatmap session on success
                    localStorage.removeItem('seatmap_session_id');
                    // Redirect to first order success page
                    router.push(`/orders/${allOrderIds[0]}/success`);
                } else if (anyFailed) {
                    setStep('idle');
                    setPollingActive(false);
                    pollingStartRef.current = 0;
                    idempotencyKeyRef.current = crypto.randomUUID();
                    const failedOrder = results.find(o => o.status === 'expired' || o.status === 'cancelled');
                    setError(failedOrder?.status === 'expired' ? 'Время заказа истекло' : 'Заказ отменён');
                } else if (anyPaid) {
                    setStep(anyMinting ? 'minting' : 'paid');
                }
            } catch {
                // Silently retry on polling error
            }
        }, 3000);

        return () => clearInterval(interval);
    }, [pollingActive, allOrderIds, router]);

    // ─── Stable onExpired callback (FIX M1) ──────────────────
    const handleTimerExpired = useCallback(() => {
        setStep('idle');
        setPollingActive(false);
        pollingStartRef.current = 0;
        idempotencyKeyRef.current = crypto.randomUUID();
        setError('Время заказа истекло');
    }, []);

    // FIX m2: Cancel order handler — M3: cancel ALL orders
    const handleCancel = useCallback(async () => {
        if (allOrderIds.length === 0) return;
        // Cancel all orders in parallel
        await Promise.allSettled(
            allOrderIds.map(id => cancelOrder(id).catch(() => { /* best effort */ }))
        );
        setStep('idle');
        setPollingActive(false);
        pollingStartRef.current = 0;
        setOrderId(null);
        setAllOrderIds([]);
        setPaymentData(null);
        setExpiresAt(null);
        setServerBreakdown(null);
        idempotencyKeyRef.current = crypto.randomUUID();
        setError(null);
    }, [allOrderIds]);

    // ─── Submit ───────────────────────────────────────────────
    const onSubmit = useCallback(
        async (data: ContactFormData) => {
            setError(null);
            setStep('creating'); // m1: removed dead 'validating' step

            try {
                // For seatmap purchases: one order per seat (parallel)
                if (hasPreselectedSeats && seatTicketPairs.length > 0) {
                    const payloads = seatTicketPairs.map((pair, i) => ({
                        payload: {
                            ticketTypeId: pair.ticketTypeId || selectedType.id,
                            quantity: 1,
                            paymentMethod,
                            buyerEmail: data.email || undefined,
                            buyerPhone: data.phone || undefined,
                            seatId: pair.seatId,
                        } as CreatePurchasePayload,
                        key: `${idempotencyKeyRef.current}-${i}`,
                    }));

                    // M2: Parallel requests
                    const results = await Promise.allSettled(
                        payloads.map(p => createPurchase(event.id, p.payload, p.key))
                    );

                    const fulfilled = results
                        .filter((r): r is PromiseFulfilledResult<PurchaseResponse> => r.status === 'fulfilled')
                        .map(r => r.value);
                    const rejected = results.filter(r => r.status === 'rejected');

                    // M1: If any failed, cancel all successfully-created orders
                    if (rejected.length > 0 && fulfilled.length > 0) {
                        await Promise.allSettled(
                            fulfilled.map(r => cancelOrder(r.orderId).catch(() => { }))
                        );
                        throw rejected[0].status === 'rejected' ? (rejected[0] as PromiseRejectedResult).reason : new Error('Partial failure');
                    }

                    if (rejected.length > 0) {
                        throw (rejected[0] as PromiseRejectedResult).reason;
                    }

                    // All succeeded
                    const createdIds = fulfilled.map(r => r.orderId);
                    setAllOrderIds(createdIds);
                    setOrderId(createdIds[0]);
                    setExpiresAt(fulfilled[0].expiresAt);

                    // m5: Aggregate price breakdown from all orders
                    if (fulfilled.length > 0) {
                        const aggregate: PriceBreakdown = {
                            ticketPrice: fulfilled.reduce((s, r) => s + (r.priceBreakdown?.ticketPrice ?? 0), 0),
                            serviceFee: fulfilled.reduce((s, r) => s + (r.priceBreakdown?.serviceFee ?? 0), 0),
                            paymentFee: fulfilled.reduce((s, r) => s + (r.priceBreakdown?.paymentFee ?? 0), 0),
                            total: fulfilled.reduce((s, r) => s + (r.priceBreakdown?.total ?? 0), 0),
                        };
                        setServerBreakdown(aggregate);
                    }
                    if (fulfilled[0].paymentData) setPaymentData(fulfilled[0].paymentData);

                    setStep('awaiting_payment');
                    setPollingActive(true);
                } else {
                    // Non-seatmap: single order with quantity
                    const payload: CreatePurchasePayload = {
                        ticketTypeId: selectedType.id,
                        quantity,
                        paymentMethod,
                        buyerEmail: data.email || undefined,
                        buyerPhone: data.phone || undefined,
                    };

                    const result: PurchaseResponse = await createPurchase(
                        event.id,
                        payload,
                        idempotencyKeyRef.current,
                    );

                    setOrderId(result.orderId);
                    setAllOrderIds([result.orderId]);
                    setExpiresAt(result.expiresAt);
                    if (result.priceBreakdown) setServerBreakdown(result.priceBreakdown);
                    if (result.paymentData) setPaymentData(result.paymentData);

                    setStep('awaiting_payment');
                    setPollingActive(true);

                    if (payload.paymentMethod === 'stripe') {
                        setTimeout(() => {
                            document.getElementById('stripe-elements')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        }, 300);
                    }
                }
            } catch (err) {
                setStep('idle');
                idempotencyKeyRef.current = crypto.randomUUID();
                if (err instanceof ApiError) {
                    try {
                        const parsed = JSON.parse(err.message);
                        setError(parsed.message || err.message);
                    } catch {
                        setError(err.message);
                    }
                } else {
                    setError('Произошла ошибка. Попробуйте снова.');
                }
            }
        },
        [selectedType, quantity, paymentMethod, event.id, hasPreselectedSeats, seatTicketPairs],
    );

    const isProcessing = step === 'creating' || step === 'validating';
    const isAwaitingPayment = step === 'awaiting_payment' || step === 'paid' || step === 'minting';

    return (
        <form
            className={styles.form}
            onSubmit={handleSubmit(onSubmit)}
            id="checkout-form"
        >
            {/* ─── Step 1: Ticket Selection ───────────────────── */}
            {!hasPreselectedSeats && (
                <section className={styles.section} id="checkout-step-ticket">
                    <h2 className={styles.sectionTitle}>
                        <span className={styles.stepNumber}>1</span>
                        Билет
                    </h2>
                    <div className={styles.ticketTypes}>
                        {ticketTypes.map((tt) => (
                            <button
                                key={tt.id}
                                type="button"
                                className={`${styles.ticketOption} ${selectedType.id === tt.id ? styles.selected : ''}`}
                                onClick={() => {
                                    setSelectedType(tt);
                                    const newMax = Math.min(5, tt.available ?? 5);
                                    setQuantity((q) => Math.min(q, newMax));
                                }}
                                disabled={isAwaitingPayment}
                                id={`select-ticket-${tt.id}`}
                            >
                                <div className={styles.ticketOptionHeader}>
                                    <span className={styles.ticketName}>{tt.name}</span>
                                    <span className={styles.ticketPrice}>
                                        {formatPrice(tt.priceFiat, tt.currency)}
                                    </span>
                                </div>
                                {tt.description && (
                                    <p className={styles.ticketDescription}>{tt.description}</p>
                                )}
                                {tt.available != null && (
                                    <span className={styles.ticketAvailable}>
                                        Осталось: {tt.available}
                                    </span>
                                )}
                            </button>
                        ))}
                    </div>

                    {/* Quantity */}
                    <div className={styles.quantityRow}>
                        <span className={styles.quantityLabel}>Количество</span>
                        <div className={styles.quantityControls}>
                            <button
                                type="button"
                                className={styles.quantityBtn}
                                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                disabled={quantity <= 1 || isAwaitingPayment}
                                aria-label="Уменьшить количество"
                                id="qty-minus"
                            >
                                −
                            </button>
                            <span className={styles.quantityValue}>{quantity}</span>
                            <button
                                type="button"
                                className={styles.quantityBtn}
                                onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                                disabled={quantity >= maxQuantity || isAwaitingPayment}
                                aria-label="Увеличить количество"
                                id="qty-plus"
                            >
                                +
                            </button>
                        </div>
                    </div>
                </section>
            )}

            {/* Pre-selected seats info with lock countdown */}
            {hasPreselectedSeats && (
                <section className={styles.section} id="checkout-step-ticket">
                    <h2 className={styles.sectionTitle}>
                        <span className={styles.stepNumber}>1</span>
                        Выбранные места
                    </h2>
                    <p style={{ color: 'rgba(255,255,255,0.7)', fontSize: 14 }}>
                        🎫 {seatTicketPairs.length} {pluralize(seatTicketPairs.length, ['место', 'места', 'мест'])} выбрано на карте
                    </p>
                    <div className={styles.timerRow} style={{ marginTop: 8 }}>
                        <span className={styles.timerLabel}>Бронь истекает через:</span>
                        <CountdownTimer
                            expiresAt={seatLockExpiresAt}
                            onExpired={handleLockExpired}
                        />
                    </div>
                </section>
            )}

            {/* ─── Step 2: Contact Info ───────────────────────── */}
            <section className={styles.section} id="checkout-step-contact">
                <h2 className={styles.sectionTitle}>
                    <span className={styles.stepNumber}>2</span>
                    Контактные данные
                </h2>
                <div className={styles.fieldGroup}>
                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="checkout-email">
                            Email <span className={styles.required}>*</span>
                        </label>
                        <input
                            id="checkout-email"
                            type="email"
                            className={`${styles.input} ${formErrors.email ? styles.inputError : ''}`}
                            placeholder="you@example.com"
                            disabled={isAwaitingPayment}
                            {...register('email', {
                                required: 'Email обязателен',
                                pattern: {
                                    value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                                    message: 'Некорректный email',
                                },
                            })}
                        />
                        {formErrors.email && (
                            <span className={styles.fieldError}>{formErrors.email.message}</span>
                        )}
                        <span className={styles.fieldHint}>Билет придёт на указанный email</span>
                    </div>
                    <div className={styles.field}>
                        <label className={styles.label} htmlFor="checkout-phone">
                            Телефон
                        </label>
                        <input
                            id="checkout-phone"
                            type="tel"
                            className={styles.input}
                            placeholder="+7 700 123 4567"
                            disabled={isAwaitingPayment}
                            {...register('phone')}
                        />
                    </div>
                </div>
            </section>

            {/* ─── Step 3: Payment Method ─────────────────────── */}
            <section className={styles.section} id="checkout-step-payment">
                <h2 className={styles.sectionTitle}>
                    <span className={styles.stepNumber}>3</span>
                    Способ оплаты
                </h2>
                {/* FIX m5: SVG icons instead of emoji */}
                <div className={styles.paymentMethods}>
                    {PAYMENT_METHODS.map(({ key, label, icon: Icon }) => (
                        <button
                            key={key}
                            type="button"
                            className={`${styles.paymentOption} ${paymentMethod === key ? styles.paymentSelected : ''}`}
                            onClick={() => setPaymentMethod(key)}
                            disabled={isAwaitingPayment}
                            id={`payment-${key}`}
                        >
                            <Icon size={28} className={styles.paymentIcon} />
                            <span className={styles.paymentLabel}>{label}</span>
                        </button>
                    ))}
                </div>

                {/* FIX C1: Use paymentMethod state instead of 'in' checks on paymentData */}
                {isAwaitingPayment && paymentData && paymentMethod === 'kaspi' && (
                    <div className={styles.kaspiQr} id="kaspi-qr-display">
                        <p className={styles.kaspiInstruction}>
                            Откройте Kaspi и отсканируйте QR-код
                        </p>
                        {'kaspiQrImage' in paymentData && typeof paymentData.kaspiQrImage === 'string' && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={paymentData.kaspiQrImage}
                                alt="Kaspi QR код"
                                className={styles.qrImage}
                                width={200}
                                height={200}
                            />
                        )}
                        {'amount' in paymentData && paymentData.amount != null && (
                            <span className={styles.kaspiAmount}>
                                {formatPrice(paymentData.amount as number, ('currency' in paymentData ? paymentData.currency : 'KZT') as string)}
                            </span>
                        )}
                    </div>
                )}

                {/* Stripe Elements — real card form */}
                {isAwaitingPayment && paymentData && paymentMethod === 'stripe' && 'clientSecret' in paymentData && (
                    <div id="stripe-elements">
                        <StripePaymentForm
                            clientSecret={paymentData.clientSecret}
                            publishableKey={paymentData.publishableKey}
                        />
                    </div>
                )}

                {/* SOL payment — currently disabled (C2), kept for future */}
                {isAwaitingPayment && paymentData && paymentMethod === 'sol' && 'amountSol' in paymentData && (
                    <div className={styles.solPayment} id="sol-payment">
                        <p className={styles.paymentPlaceholder}>
                            Отправьте {paymentData.amountSol} SOL на кошелёк:
                        </p>
                        <code className={styles.walletAddress}>{paymentData.recipientWallet}</code>
                    </div>
                )}
            </section>

            {/* ─── Step 4: Order Summary ──────────────────────── */}
            <section className={styles.section} id="checkout-step-summary">
                <h2 className={styles.sectionTitle}>
                    <span className={styles.stepNumber}>4</span>
                    Итого
                </h2>
                <div className={styles.summary}>
                    <div className={styles.summaryRow}>
                        <span>{hasPreselectedSeats ? `Билеты × ${seatTicketPairs.length}` : `${selectedType.name} × ${quantity}`}</span>
                        <span>{formatPrice(displayBreakdown.ticketPrice, selectedType.currency)}</span>
                    </div>
                    <div className={styles.summaryRow}>
                        <span className={styles.summaryLabel}>Сервисный сбор</span>
                        {/* FIX M3: Show "~" prefix only for estimates */}
                        <span>{isEstimate ? '~' : ''}{formatPrice(displayBreakdown.serviceFee, selectedType.currency)}</span>
                    </div>
                    {displayBreakdown.paymentFee > 0 && (
                        <div className={styles.summaryRow}>
                            <span className={styles.summaryLabel}>Комиссия оплаты</span>
                            <span>{formatPrice(displayBreakdown.paymentFee, selectedType.currency)}</span>
                        </div>
                    )}
                    <div className={styles.summaryDivider} />
                    <div className={`${styles.summaryRow} ${styles.summaryTotal}`}>
                        <span>Итого</span>
                        <span>{formatPrice(displayBreakdown.total, selectedType.currency)}</span>
                    </div>

                    {/* Countdown timer — FIX M1: stable callback */}
                    {expiresAt && isAwaitingPayment && (
                        <div className={styles.timerRow}>
                            <span className={styles.timerLabel}>Заказ резервирован на:</span>
                            <CountdownTimer
                                expiresAt={expiresAt}
                                onExpired={handleTimerExpired}
                            />
                        </div>
                    )}
                </div>

                {/* Error display */}
                {error && (
                    <div className={styles.error} role="alert" id="checkout-error">
                        {error}
                    </div>
                )}

                {/* Submit button */}
                {!isAwaitingPayment && (
                    <Button
                        type="submit"
                        size="lg"
                        fullWidth
                        loading={isProcessing}
                        disabled={isProcessing}
                        id="checkout-submit"
                    >
                        {isProcessing ? 'Создаём заказ...' : `Оплатить ${formatPrice(displayBreakdown.total, selectedType.currency)}`}
                    </Button>
                )}

                {/* Status indicator — different for Stripe vs other methods */}
                {isAwaitingPayment && (
                    <div className={styles.awaitingStatus} aria-live="polite" id="awaiting-status">
                        {step === 'awaiting_payment' && paymentMethod === 'stripe' ? (
                            <span>↑ Введите данные карты выше и нажмите «Подтвердить оплату»</span>
                        ) : (
                            <>
                                <Spinner size="sm" />
                                <span>
                                    {step === 'awaiting_payment' && 'Ожидание оплаты...'}
                                    {step === 'paid' && 'Оплата подтверждена! Создаём билет...'}
                                    {step === 'minting' && 'Минтим NFT-билет...'}
                                </span>
                            </>
                        )}
                    </div>
                )}

                {/* FIX m2: Cancel button — lets user reset and try again */}
                {isAwaitingPayment && (
                    <button
                        type="button"
                        className={styles.cancelBtn}
                        onClick={handleCancel}
                        id="cancel-order"
                    >
                        Отменить заказ
                    </button>
                )}

                <p className={styles.terms}>
                    Покупая, вы соглашаетесь с{' '}
                    <a href="/about" target="_blank" rel="noopener noreferrer">
                        Правилами покупки
                    </a>
                </p>
            </section>
        </form>
    );
}
