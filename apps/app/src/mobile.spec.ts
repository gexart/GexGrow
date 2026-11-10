import { describe, it, expect } from 'vitest';
import {
  BluetoothPrinterBridge,
  DeepLinkHandler,
  getHomeRouteForRole,
} from './mobile/index';

describe('Mobile Client Bridges & Utilities (Phase 2 Step 9)', () => {
  it('9.2: builds valid raw ESC/POS binary sequences for thermal receipt printer and cash drawer kick', () => {
    const sampleText = 'GEXGROW TEST RECEIPT\nTotal: Rs 450.00\n';
    const bytes = BluetoothPrinterBridge.buildEscPosCommands(sampleText, {
      width: '80mm',
      cut: true,
      openDrawer: true,
    });

    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(sampleText.length);

    // Initial sequence: ESC @ (0x1b, 0x40)
    expect(bytes[0]).toBe(0x1b);
    expect(bytes[1]).toBe(0x40);

    // Drawer kick sequence: ESC p 0 25 250 (0x1b, 0x70, 0x00, 0x19, 0xfa)
    expect(bytes[2]).toBe(0x1b);
    expect(bytes[3]).toBe(0x70);
    expect(bytes[4]).toBe(0x00);
    expect(bytes[5]).toBe(0x19);
    expect(bytes[6]).toBe(0xfa);

    // Cut sequence at end: GS V 66 0 (0x1d, 0x56, 0x42, 0x00)
    const len = bytes.length;
    expect(bytes[len - 4]).toBe(0x1d);
    expect(bytes[len - 3]).toBe(0x56);
    expect(bytes[len - 2]).toBe(0x42);
    expect(bytes[len - 1]).toBe(0x00);
  });

  it('9.2: correctly parses deep links (gexpro:// and https://)', () => {
    const link1 = DeepLinkHandler.parseUrl('gexpro://sales/invoices/inv_123?action=print');
    expect(link1).not.toBeNull();
    expect(link1?.route).toBe('/sales/invoices/inv_123');
    expect(link1?.params.action).toBe('print');

    const link2 = DeepLinkHandler.parseUrl('https://connect.gexgrow.com/restaurant/tables');
    expect(link2).not.toBeNull();
    expect(link2?.route).toBe('/restaurant/tables');
  });

  it('9.3: role-based home router directs users to their specialized workspace', () => {
    expect(getHomeRouteForRole('owner')).toBe('/');
    expect(getHomeRouteForRole('admin')).toBe('/');
    expect(getHomeRouteForRole('cashier')).toBe('/pos');
    expect(getHomeRouteForRole('waiter')).toBe('/restaurant/tables');
    expect(getHomeRouteForRole('captain')).toBe('/restaurant/tables');
    expect(getHomeRouteForRole('kitchen')).toBe('/restaurant/kds');
    expect(getHomeRouteForRole('chef')).toBe('/restaurant/kds');
    expect(getHomeRouteForRole('staff')).toBe('/hr');
    expect(getHomeRouteForRole('employee')).toBe('/hr');
    expect(getHomeRouteForRole(null)).toBe('/');
  });
});

