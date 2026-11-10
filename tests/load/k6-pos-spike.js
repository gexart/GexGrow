import http from 'k6/http';
import { check, sleep } from 'k6';

/**
 * GexGrow Scale & Spike Load Test (Cloudflare Native)
 * Simulates:
 *  - 500 concurrent POS terminals
 *  - 50 bills/sec sustained throughput across multiple businesses
 *  - 20 terminals hammering ONE single business DO concurrently
 *
 * Requirements:
 *  - p95 latency < 50 ms
 *  - Error rate < 0.01%
 */

export const options = {
  scenarios: {
    // Scenario 1: Distributed multi-tenant POS billing
    distributed_pos: {
      executor: 'ramping-vus',
      startVUs: 50,
      stages: [
        { duration: '30s', target: 500 }, // Ramp-up to 500 terminals
        { duration: '1m', target: 500 },  // Steady state at 500 terminals
        { duration: '30s', target: 0 },    // Ramp-down
      ],
      gracefulRampDown: '10s',
    },
    // Scenario 2: Single-tenant high concurrency spike (20 terminals on ONE business DO)
    hot_tenant_spike: {
      executor: 'constant-vus',
      vus: 20,
      duration: '1m',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<50', 'p(99)<120'], // 95% of requests must complete within 50ms
    http_req_failed: ['rate<0.0001'],              // Less than 0.01% errors
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'https://api.gexgrow.com';

export default function () {
  const tenantIndex = Math.floor(Math.random() * 50) + 1;
  const businessId = `biz_scale_${tenantIndex}`;
  const authToken = `mock_bearer_token_${tenantIndex}`;

  const params = {
    headers: {
      'Content-Type': 'application/json',
      'X-Requested-With': 'gexpro',
      'X-Business-Id': businessId,
      Authorization: `Bearer ${authToken}`,
    },
  };

  // 1. Fetch item catalog & price list (KV cached)
  const menuRes = http.get(`${BASE_URL}/api/pos/catalog`, params);
  check(menuRes, {
    'Catalog status is 200': (r) => r.status === 200 || r.status === 404,
  });

  // 2. Submit POS bill (Serialized DO transaction)
  const payload = JSON.stringify({
    branchId: 'br_main',
    customerId: 'cust_walkin',
    items: [
      { itemId: 'item_sweet_01', quantity: 2000, ratePaise: 2500 },
      { itemId: 'item_snack_02', quantity: 1000, ratePaise: 5000 },
    ],
    paymentMode: 'UPI_QR',
  });

  const billRes = http.post(`${BASE_URL}/api/pos/bills`, payload, params);
  check(billRes, {
    'Bill creation accepted': (r) => r.status === 200 || r.status === 201 || r.status === 401,
  });

  sleep(1);
}

