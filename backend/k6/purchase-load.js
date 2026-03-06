// k6 load test: purchase endpoint at 1k RPS
// Run: k6 run backend/k6/purchase-load.js

import http from 'k6/http';
import { check } from 'k6';
import { Rate, Trend } from 'k6/metrics';

const errorRate = new Rate('purchase_errors');
const purchaseDuration = new Trend('purchase_duration');

export const options = {
    stages: [
        { duration: '20s', target: 50 },     // warm up
        { duration: '1m', target: 200 },      // ramp
        { duration: '2m', target: 500 },      // sustain
        { duration: '1m', target: 1000 },     // peak
        { duration: '30s', target: 0 },       // ramp down
    ],
    thresholds: {
        http_req_duration: ['p(99)<200'],     // p99 < 200ms
        http_req_failed: ['rate<0.02'],       // < 2% errors
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:9000';

// Test data — adjust to match your seed data
const EVENT_ID = __ENV.EVENT_ID || 'test-event-id';
const TICKET_TYPE_ID = __ENV.TICKET_TYPE_ID || 'test-ticket-type-id';

export function setup() {
    console.log('Purchase load test targeting:', BASE_URL);
    console.log('Event ID:', EVENT_ID);
    console.log('Ticket Type ID:', TICKET_TYPE_ID);
    return { baseUrl: BASE_URL, eventId: EVENT_ID, ticketTypeId: TICKET_TYPE_ID };
}

export default function (data) {
    const uniqueEmail = `loadtest-${__VU}-${__ITER}@test.com`;

    const res = http.post(
        `${data.baseUrl}/api/v1/events/${data.eventId}/purchase`,
        JSON.stringify({
            ticketTypeId: data.ticketTypeId,
            quantity: 1,
            buyerEmail: uniqueEmail,
            paymentMethod: 'kaspi',
            idempotencyKey: `load-${__VU}-${__ITER}-${Date.now()}`,
        }),
        {
            headers: { 'Content-Type': 'application/json' },
            timeout: '10s',
        },
    );

    purchaseDuration.add(res.timings.duration);

    const success = check(res, {
        'status is 200 or 201': (r) => r.status === 200 || r.status === 201,
        'status is not 500': (r) => r.status !== 500,
        'has orderId': (r) => {
            try {
                const body = JSON.parse(r.body);
                return body.data?.id !== undefined || body.id !== undefined;
            } catch {
                return false;
            }
        },
    });

    if (!success) {
        errorRate.add(1);
    } else {
        errorRate.add(0);
    }
}

export function handleSummary(data) {
    const p99 = data.metrics.http_req_duration?.values?.['p(99)'] || 'N/A';
    const rps = data.metrics.http_reqs?.values?.rate || 'N/A';
    const failRate = data.metrics.http_req_failed?.values?.rate || 'N/A';

    console.log(`\n=== Purchase Load Test Results ===`);
    console.log(`  RPS:          ${typeof rps === 'number' ? rps.toFixed(0) : rps}`);
    console.log(`  p99 latency:  ${typeof p99 === 'number' ? p99.toFixed(1) : p99}ms`);
    console.log(`  Error rate:   ${typeof failRate === 'number' ? (failRate * 100).toFixed(2) : failRate}%`);
    console.log(`==================================\n`);

    return {
        stdout: JSON.stringify(data, null, 2),
    };
}
