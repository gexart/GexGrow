import { formatIndianCurrency } from '@gexpro/shared';
import { api } from './api';

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}

function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

interface OrderResponse {
  orderId: string;
  amountPaise: number;
  keyId: string | null;
  devMode: boolean;
  company: { name: string; email: string | null; phone: string | null };
}

/**
 * Creates a server-side order for the given modules and opens Razorpay. Resolves true once the
 * payment is verified by the server (which activates exactly what was ordered), false if cancelled.
 */
export async function buyModules(companyId: string, modules: string[], interval: 'monthly' | 'yearly'): Promise<boolean> {
  const order = await api<OrderResponse>(`/api/account/companies/${companyId}/checkout`, { body: { modules, interval }, noBusiness: true });
  const verify = (paymentId: string, signature: string) =>
    api(`/api/account/companies/${companyId}/checkout/verify`, {
      body: { razorpayOrderId: order.orderId, razorpayPaymentId: paymentId, razorpaySignature: signature },
      noBusiness: true,
    });

  if (order.devMode) {
    if (!window.confirm(`Development mode: simulate a successful payment of ${formatIndianCurrency(order.amountPaise / 100)}?`)) return false;
    await verify(`pay_dev_${Date.now()}`, 'dev_paid');
    return true;
  }
  if (!(await loadRazorpay()) || !window.Razorpay) throw new Error('Could not load the payment window. Check your connection.');
  return new Promise<boolean>((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amountPaise,
      currency: 'INR',
      name: 'GexGrow',
      description: 'Module subscription',
      prefill: { name: order.company.name, email: order.company.email ?? '', contact: order.company.phone ?? '' },
      theme: { color: '#FF7A1A' },
      modal: { ondismiss: () => resolve(false) },
      handler: (r: { razorpay_payment_id: string; razorpay_signature: string }) => {
        verify(r.razorpay_payment_id, r.razorpay_signature).then(() => resolve(true), reject);
      },
    });
    rzp.open();
  });
}
