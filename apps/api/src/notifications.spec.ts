import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { NotificationService } from './services/notification';

describe('Step 18 — PWA Manifest, Mobile Polish & In-App Notification Center (AGENTS.md §5 & §7)', () => {
  describe('18.1 PWA Manifest & App Shell Assets', () => {
    it('verifies valid PWA Web App Manifest exists with required icons and standalone display', () => {
      const manifestPath = path.resolve('..', '..', 'apps/app/public/manifest.json');
      expect(fs.existsSync(manifestPath)).toBe(true);

      const raw = fs.readFileSync(manifestPath, 'utf-8');
      const manifest = JSON.parse(raw);

      expect(manifest.name).toContain('GexGrow');
      expect(manifest.short_name).toBe('GexGrow');
      expect(manifest.display).toBe('standalone');
      expect(manifest.theme_color).toBe('#111C2E');
      expect(manifest.background_color).toBe('#111C2E');
      expect(manifest.icons).toBeInstanceOf(Array);
      expect(manifest.icons.length).toBeGreaterThanOrEqual(3);

      const sizes = manifest.icons.map((i: any) => i.sizes);
      expect(sizes).toContain('192x192');
      expect(sizes).toContain('512x512');
    });

    it('verifies PWA icon assets exist in apps/app/public', () => {
      const icon192 = path.resolve('..', '..', 'apps/app/public/icon-192.png');
      const icon512 = path.resolve('..', '..', 'apps/app/public/icon-512.png');
      const iconMaskable = path.resolve('..', '..', 'apps/app/public/icon-maskable.png');

      expect(fs.existsSync(icon192)).toBe(true);
      expect(fs.existsSync(icon512)).toBe(true);
      expect(fs.existsSync(iconMaskable)).toBe(true);
    });
  });

  describe('18.3 In-App Notification Center Service', () => {
    it('returns default operational notifications (low stock, payment, trial countdown)', () => {
      const service = new NotificationService(null);
      const res = service.getNotifications();

      expect(res.notifications.length).toBeGreaterThan(0);
      expect(res.unreadCount).toBeGreaterThan(0);

      const titles = res.notifications.map((n) => n.title);
      expect(titles).toContain('Low Stock Alert');
      expect(titles).toContain('Payment Received');
      expect(titles).toContain('14-Day Free Trial Ending Soon');
    });

    it('marks notifications as read and creates new notifications', () => {
      const memoryLogs: any[] = [];
      const mockSql = {
        exec: (q: string) => memoryLogs.push(q),
      };

      const service = new NotificationService(mockSql);
      const created = service.createNotification({
        title: 'New Online Order #1002',
        message: 'Order received from customer Rahul Sharma (₹1,450.00)',
        type: 'SUCCESS',
        link: '/sales',
      });

      expect(created.id).toMatch(/^notif_/);
      expect(created.isRead).toBe(false);
      expect(created.title).toBe('New Online Order #1002');
      expect(memoryLogs.some((q) => q.includes('INSERT INTO notifications'))).toBe(true);

      const readRes = service.markAsRead(created.id);
      expect(readRes.success).toBe(true);
      expect(memoryLogs.some((q) => q.includes('UPDATE notifications SET is_read = 1'))).toBe(true);

      const allReadRes = service.markAllAsRead();
      expect(allReadRes.success).toBe(true);
    });
  });
});
