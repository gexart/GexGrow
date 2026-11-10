import { describe, it, expect } from 'vitest';
import { mobileRoutes } from './routes/mobile';

describe('Mobile App API Routes (Phase 2 Step 9)', () => {
  it('9.1 & 9.2: provides app version check and detects outdated major releases', async () => {
    // Current client version matching server
    const req1 = new Request('http://localhost/version?version=2.0.0');
    const res1 = await mobileRoutes.fetch(req1);
    expect(res1.status).toBe(200);
    const data1: any = await res1.json();
    expect(data1.minVersion).toBe('2.0.0');
    expect(data1.latestVersion).toBe('2.4.0');
    expect(data1.forceUpdate).toBe(false);

    // Old client version (v1.x) requires force update
    const req2 = new Request('http://localhost/version?version=1.8.0');
    const res2 = await mobileRoutes.fetch(req2);
    const data2: any = await res2.json();
    expect(data2.forceUpdate).toBe(true);
    expect(data2.updateUrl).toContain('play.google.com');
  });

  it('9.2: registers FCM/APNs push notification token', async () => {
    const req = new Request('http://localhost/push-token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Business-Id': 'biz_default',
      },
      body: JSON.stringify({
        token: 'fcm_device_token_sample_12345',
        platform: 'android',
        deviceModel: 'Samsung Galaxy Tab S9',
      }),
    });

    const res = await mobileRoutes.fetch(req);
    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.success).toBe(true);
    expect(data.registeredToken).toBe('fcm_device_token_sample_12345');
    expect(data.platform).toBe('android');
  });

  it('9.2: generates biometric authentication challenge for native Face ID / fingerprint', async () => {
    const req = new Request('http://localhost/biometric/challenge', {
      method: 'POST',
    });
    const res = await mobileRoutes.fetch(req);
    expect(res.status).toBe(200);
    const data: any = await res.json();
    expect(data.challenge).toBeDefined();
    expect(data.rpName).toBe('GexGrow Business OS');
  });
});
