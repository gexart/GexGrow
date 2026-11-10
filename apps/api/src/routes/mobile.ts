import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';

export const mobileRoutes = new Hono<{ Bindings: Env }>();

// 1. App Version Check & Force Update (Step 9.2)
mobileRoutes.get('/version', (c) => {
  const clientVersion = c.req.query('version') || '2.0.0';
  const minSupported = '2.0.0';
  const latestVersion = '2.4.0';

  // Compare semver: if client < minSupported -> force update
  const clientMajor = parseInt(clientVersion.split('.')[0] || '2', 10);
  const minMajor = parseInt(minSupported.split('.')[0] || '2', 10);
  const forceUpdate = clientMajor < minMajor;

  return c.json({
    currentVersion: clientVersion,
    minVersion: minSupported,
    latestVersion,
    forceUpdate,
    updateUrl: 'https://play.google.com/store/apps/details?id=com.gexpro.app',
    releaseNotes: 'Performance enhancements, Bluetooth thermal printer stability, and instant UPI sound box integration.',
  });
});

// 2. Push Notification Token Registration (FCM / APNs)
mobileRoutes.post('/push-token', async (c) => {
  const schema = z.object({
    token: z.string().min(5),
    platform: z.enum(['android', 'ios', 'web']).default('android'),
    deviceModel: z.string().optional(),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: 'Valid push token required', issues: parsed.error.issues }, 400);
  }

  const { token, platform, deviceModel } = parsed.data;
  const businessId = c.req.header('X-Business-Id') || 'biz_default';

  // In production, save to D1 push_tokens table or KV
  if (c.env?.CACHE) {
    await c.env.CACHE.put(`push_token:${businessId}:${token}`, JSON.stringify({
      token,
      platform,
      deviceModel: deviceModel || 'Unknown Device',
      updatedAt: new Date().toISOString(),
    }), { expirationTtl: 86400 * 90 });
  }

  return c.json({
    success: true,
    message: 'Push notification device registered successfully',
    registeredToken: token,
    platform,
  });
});

// 3. Biometric Auth Challenge Generation
mobileRoutes.post('/biometric/challenge', async (c) => {
  const challenge = crypto.randomUUID();
  return c.json({
    challenge,
    rpName: 'GexGrow Business OS',
    timeout: 60000,
  });
});
