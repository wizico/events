'use client';

import { useState, useMemo } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import {
    Elements,
    PaymentElement,
    useStripe,
    useElements,
} from '@stripe/react-stripe-js';
import { Button } from '@/components/ui/Button';
import styles from './StripePaymentForm.module.css';

interface StripePaymentFormProps {
    clientSecret: string;
    publishableKey: string;
}

/** Inner form that has access to Stripe hooks */
function StripeCheckoutForm() {
    const stripe = useStripe();
    const elements = useElements();
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);

    // FIX M4: onClick receives MouseEvent, not FormEvent
    const handleSubmit = async (e: React.MouseEvent<HTMLButtonElement>) => {
        e.stopPropagation(); // prevent parent form submit

        if (!stripe || !elements) return;

        setLoading(true);
        setErrorMsg(null);

        const { error } = await stripe.confirmPayment({
            elements,
            redirect: 'if_required', // No redirect — polling handles status
        });

        if (error) {
            setErrorMsg(error.message ?? 'Ошибка оплаты');
            setLoading(false);
        } else {
            setSuccess(true);
            setLoading(false);
            // Webhook + polling will update the main checkout state
        }
    };

    if (success) {
        return (
            <div className={styles.success}>
                <span className={styles.successIcon}>✓</span>
                Оплата отправлена. Ожидание подтверждения...
            </div>
        );
    }

    return (
        <div className={styles.container}>
            <PaymentElement
                options={{
                    layout: 'tabs',
                }}
            />
            {errorMsg && (
                <div className={styles.error} role="alert">{errorMsg}</div>
            )}
            <Button
                type="button"
                size="lg"
                fullWidth
                loading={loading}
                disabled={!stripe || loading}
                onClick={handleSubmit}
                id="stripe-confirm-btn"
            >
                {loading ? 'Обработка...' : 'Подтвердить оплату'}
            </Button>
        </div>
    );
}

/** Wrapper that loads Stripe and provides Elements context */
export function StripePaymentForm({ clientSecret, publishableKey }: StripePaymentFormProps) {
    const stripePromise = useMemo(() => loadStripe(publishableKey), [publishableKey]);

    return (
        <Elements
            stripe={stripePromise}
            options={{
                clientSecret,
                appearance: {
                    theme: 'night',
                    variables: {
                        colorPrimary: '#6c5ce7',
                        colorBackground: '#1a1a2e',
                        colorText: '#e0e0e0',
                        colorDanger: '#ef4444',
                        fontFamily: 'Inter, system-ui, sans-serif',
                        borderRadius: '8px',
                    },
                },
                locale: 'ru',
            }}
        >
            <StripeCheckoutForm />
        </Elements>
    );
}
