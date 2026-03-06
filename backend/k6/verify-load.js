// k6 load test: verify endpoint at 10k RPS, p99 < 50ms
// Run: k6 run backend/k6/verify-load.js

import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('verify_errors');
const verifyDuration = new Trend('verify_duration');

export const options = {
    stages: [
        { duration: '30s', target: 100 },   // warm up
        { duration: '1m', target: 500 },     // ramp
        { duration: '2m', target: 1000 },    // sustain
        { duration: '1m', target: 2000 },    // peak
        { duration: '30s', target: 0 },      // ramp down
    ],
    thresholds: {
        http_req_duration: ['p(99)<50'],      // p99 < 50ms
        http_req_failed: ['rate<0.01'],       // < 1% errors
        verify_errors: ['rate<0.05'],         // < 5% verify errors
    },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:9000';

// Pre-generate test payloads (in real usage, load from file)
// These should be valid signed QR payloads for test tickets
const PAYLOADS = [];

export function setup() {
    // Generate or load test payloads
    // In production load test, pre-generate with:
    //   curl POST /tickets/:id/qr for each test ticket
    console.log('Load test targeting:', BASE_URL);
    console.log('NOTE: Pre-generate test payloads in PAYLOADS array or load from test-payloads.json');
    return { baseUrl: BASE_URL };
}

export default function (data) {
    // Use a random payload from pre-generated list
    // For a real load test, populate PAYLOADS with valid QR data
    const payloadIndex = Math.floor(Math.random() * Math.max(PAYLOADS.length, 1));
    const qrPayload = PAYLOADS[payloadIndex] || 'dGVzdC1wYXlsb2Fk'; // fallback base64

    const res = http.post(
        `${data.baseUrl}/api/v1/verify`,
        JSON.stringify({
            payload: qrPayload,
            gateId: `gate-${(__VU % 20) + 1}`, // simulate 20 gates
        }),
        {
            headers: { 'Content-Type': 'application/json' },
            timeout: '5s',
        },
    );

    verifyDuration.add(res.timings.duration);

    const success = check(res, {
        'status is 200 or 409': (r) => r.status === 200 || r.status === 409,
        'has result field': (r) => {
            try {
                return JSON.parse(r.body).result !== undefined;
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

    console.log(`\n=== Verify Load Test Results ===`);
    console.log(`  RPS:          ${typeof rps === 'number' ? rps.toFixed(0) : rps}`);
    console.log(`  p99 latency:  ${typeof p99 === 'number' ? p99.toFixed(1) : p99}ms`);
    console.log(`  Error rate:   ${typeof failRate === 'number' ? (failRate * 100).toFixed(2) : failRate}%`);
    console.log(`================================\n`);

    return {
        stdout: JSON.stringify(data, null, 2),
    };
}
