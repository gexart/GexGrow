/**
 * GexGrow Hardware & Peripherals Client Suite
 * Controls Desktop Print Bridge, ESC/POS Raw Thermal Printing,
 * Cash Drawer Triggers, Serial Weighing Scales, Customer Display Sync,
 * and EDC Card Payment Terminals.
 */

// ==========================================
// 1. TAURI PRINT BRIDGE WEBSOCKET CLIENT
// ==========================================

export interface BridgeStatus {
  isConnected: boolean;
  printers: string[];
  scalePort?: string;
  lastPing?: string;
}

export class PrintBridgeClient {
  private static ws: WebSocket | null = null;
  private static listeners: ((status: BridgeStatus) => void)[] = [];
  private static currentStatus: BridgeStatus = { isConnected: false, printers: [] };
  private static reconnectTimer: any = null;

  static connect(url = 'ws://127.0.0.1:9123') {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    try {
      this.ws = new WebSocket(url);

      this.ws.onopen = () => {
        this.currentStatus.isConnected = true;
        this.currentStatus.lastPing = new Date().toISOString();
        this.notify();
        this.queryStatus();
      };

      this.ws.onmessage = (event) => {
        try {
          const res = JSON.parse(event.data);
          if (res.data?.printers) {
            this.currentStatus.printers = res.data.printers;
            this.currentStatus.scalePort = res.data.scale_port;
            this.notify();
          }
        } catch {
          // Ignore
        }
      };

      this.ws.onclose = () => {
        this.currentStatus.isConnected = false;
        this.notify();
        this.scheduleReconnect();
      };

      this.ws.onerror = () => {
        this.currentStatus.isConnected = false;
        this.notify();
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private static scheduleReconnect() {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, 5000);
  }

  static subscribe(callback: (status: BridgeStatus) => void) {
    this.listeners.push(callback);
    callback(this.currentStatus);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== callback);
    };
  }

  private static notify() {
    for (const listener of this.listeners) {
      listener({ ...this.currentStatus });
    }
  }

  static queryStatus() {
    this.send({ action: 'GET_STATUS' });
  }

  static sendRawPrint(base64Data: string, printerName?: string) {
    return this.send({
      action: 'PRINT_RAW',
      printer_name: printerName,
      base64_data: base64Data,
    });
  }

  static kickCashDrawer(printerName?: string) {
    return this.send({
      action: 'KICK_DRAWER',
      printer_name: printerName,
    });
  }

  static readScale(port?: string) {
    return this.send({
      action: 'READ_SCALE',
      port,
    });
  }

  private static send(cmd: any): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(cmd));
      return true;
    }
    return false;
  }
}

// ==========================================
// 2. WEIGHING SCALE PROTOCOL PARSER
// ==========================================

export class ScaleProtocolParser {
  /**
   * Parses raw ASCII serial strings from Essae, CAS, Toledo, or Avery scales.
   * Examples:
   *   "ST,GS,+  0.450kg\r\n" -> 450 grams
   *   "WN000.450kg\r\n"      -> 450 grams
   *   "ST,NT,+  1.250kg\r\n" -> 1250 grams
   */
  static parseWeightGrams(rawString: string): { grams: number; isStable: boolean } | null {
    if (!rawString) return null;

    const isStable = rawString.includes('ST') || !rawString.includes('US');

    // Extract numbers with optional decimal point followed by kg or g
    const match = rawString.match(/([+-]?\s*\d+\.?\d*)\s*(kg|g)?/i);
    if (!match || !match[1]) return null;

    const numStr = match[1].replace(/\s+/g, '');
    const num = parseFloat(numStr);
    if (isNaN(num)) return null;

    const unit = (match[2] || 'kg').toLowerCase();
    const grams = unit === 'kg' ? Math.round(num * 1000) : Math.round(num);

    return { grams, isStable };
  }
}

// ==========================================
// 3. CUSTOMER-FACING SECOND DISPLAY SYNC
// ==========================================

export interface CustomerDisplayPayload {
  businessName: string;
  storeLogoUrl?: string;
  invoiceNumber?: string;
  items: Array<{
    name: string;
    quantity: number;
    ratePaise: number;
    amountPaise: number;
  }>;
  subtotalPaise: number;
  taxPaise: number;
  discountPaise: number;
  totalPaise: number;
  upiQrPayload?: string;
  status: 'IDLE' | 'RINGING' | 'PAYMENT_PENDING' | 'PAID';
}

export class CustomerDisplaySync {
  private static CHANNEL_NAME = 'gexpro_pos_display';
  private static channel: BroadcastChannel | null = null;
  private static inMemoryListeners: ((payload: CustomerDisplayPayload) => void)[] = [];

  private static getChannel(): BroadcastChannel | null {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      if (!this.channel) {
        this.channel = new BroadcastChannel(this.CHANNEL_NAME);
      }
      return this.channel;
    }
    return null;
  }

  static publishCart(payload: CustomerDisplayPayload) {
    for (const listener of this.inMemoryListeners) {
      listener(payload);
    }
    const ch = this.getChannel();
    if (ch) {
      ch.postMessage(payload);
    }
    // Also save to localStorage for cross-tab fallback
    try {
      localStorage.setItem('gexpro_latest_display_cart', JSON.stringify(payload));
    } catch {
      // Ignore
    }
  }

  static subscribe(callback: (payload: CustomerDisplayPayload) => void) {
    this.inMemoryListeners.push(callback);
    const ch = this.getChannel();
    if (ch) {
      ch.onmessage = (event) => {
        if (event.data) callback(event.data);
      };
    }

    // Read initial payload from localStorage
    try {
      const stored = localStorage.getItem('gexpro_latest_display_cart');
      if (stored) {
        callback(JSON.parse(stored));
      }
    } catch {
      // Ignore
    }

    return () => {
      this.inMemoryListeners = this.inMemoryListeners.filter((l) => l !== callback);
      if (ch) ch.onmessage = null;
    };
  }
}

// ==========================================
// 4. EDC CARD PAYMENT TERMINAL (PINE LABS / RAZORPAY POS)
// ==========================================

export interface TerminalPushRequest {
  transactionId: string;
  amountPaise: number;
  referenceNumber: string;
  paymentMode: 'CARD' | 'UPI' | 'AUTO';
}

export interface TerminalPushResponse {
  success: boolean;
  transactionId: string;
  status: 'PENDING' | 'APPROVED' | 'DECLINED' | 'CANCELLED';
  authCode?: string;
  rrn?: string;
  cardLast4?: string;
  cardNetwork?: 'VISA' | 'MASTERCARD' | 'RUPAY';
  errorMessage?: string;
}

export interface PaymentTerminal {
  pushTransaction(req: TerminalPushRequest): Promise<TerminalPushResponse>;
  checkStatus(transactionId: string): Promise<TerminalPushResponse>;
  cancelTransaction(transactionId: string): Promise<boolean>;
}

export class DevPaymentTerminal implements PaymentTerminal {
  async pushTransaction(req: TerminalPushRequest): Promise<TerminalPushResponse> {
    // Simulated instant or delayed approval
    return {
      success: true,
      transactionId: req.transactionId,
      status: 'APPROVED',
      authCode: `AUTH${Math.floor(100000 + Math.random() * 900000)}`,
      rrn: `RRN${Date.now()}`,
      cardLast4: '4242',
      cardNetwork: 'RUPAY',
    };
  }

  async checkStatus(transactionId: string): Promise<TerminalPushResponse> {
    return {
      success: true,
      transactionId,
      status: 'APPROVED',
      rrn: `RRN${Date.now()}`,
    };
  }

  async cancelTransaction(_transactionId: string): Promise<boolean> {
    return true;
  }
}
