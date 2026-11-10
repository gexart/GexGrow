import * as React from 'react';
import { ShoppingBag, CheckCircle2, QrCode, Sparkles } from 'lucide-react';
import { CustomerDisplaySync, type CustomerDisplayPayload } from '../../hardware/index';
import { formatIndianCurrency } from '@gexpro/shared';

export function CustomerDisplayPage() {
  const [cart, setCart] = React.useState<CustomerDisplayPayload>({
    businessName: 'Gexart Central Mart',
    items: [],
    subtotalPaise: 0,
    taxPaise: 0,
    discountPaise: 0,
    totalPaise: 0,
    status: 'IDLE',
  });

  React.useEffect(() => {
    return CustomerDisplaySync.subscribe(setCart);
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col font-sans select-none">
      {/* Top Brand Bar */}
      <header className="h-20 bg-slate-900 border-b border-slate-800 px-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-orange-600 flex items-center justify-center text-white font-bold text-xl shadow-lg shadow-orange-600/30">
            G
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">{cart.businessName}</h1>
            <p className="text-xs text-slate-400">Welcome to our store</p>
          </div>
        </div>

        {cart.invoiceNumber && (
          <div className="px-4 py-1.5 rounded-full bg-slate-800 border border-slate-700 text-xs font-mono text-slate-300">
            Invoice: <span className="text-orange-400 font-bold">{cart.invoiceNumber}</span>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Cart Items List */}
        <div className="flex-1 p-8 overflow-y-auto border-r border-slate-800">
          <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4">
            <span className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Items ({cart.items.length})
            </span>
            <span className="text-sm font-semibold uppercase tracking-wider text-slate-400">
              Price
            </span>
          </div>

          {cart.items.length === 0 ? (
            <div className="h-[60vh] flex flex-col items-center justify-center text-slate-500">
              <ShoppingBag className="h-16 w-16 mb-4 stroke-1 opacity-50" />
              <p className="text-lg font-medium">Your basket is currently empty</p>
              <p className="text-xs text-slate-600 mt-1">Items scanned will appear here in real-time</p>
            </div>
          ) : (
            <div className="space-y-3">
              {cart.items.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between p-4 rounded-xl bg-slate-900/60 border border-slate-800/80 hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <span className="h-8 w-8 rounded-lg bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-300">
                      {idx + 1}
                    </span>
                    <div>
                      <h4 className="text-base font-semibold text-white">{item.name}</h4>
                      <p className="text-xs text-slate-400">
                        {item.quantity} × {formatIndianCurrency(item.ratePaise)}
                      </p>
                    </div>
                  </div>
                  <span className="text-lg font-bold text-white font-mono">
                    {formatIndianCurrency(item.amountPaise)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Totals & Dynamic UPI QR */}
        <div className="w-full lg:w-[460px] bg-slate-900 p-8 flex flex-col justify-between">
          {cart.status === 'PAID' ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 bg-emerald-950/40 border border-emerald-800/60 rounded-3xl my-auto">
              <div className="h-20 w-20 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center mb-6 animate-pulse">
                <CheckCircle2 className="h-12 w-12" />
              </div>
              <h2 className="text-3xl font-extrabold text-emerald-300">Payment Successful!</h2>
              <p className="text-sm text-emerald-400/80 mt-2">
                Thank you for your visit. Your receipt is printing.
              </p>
              <div className="mt-8 pt-6 border-t border-emerald-900/60 w-full flex justify-between text-emerald-200">
                <span className="text-xs uppercase font-semibold">Amount Paid</span>
                <span className="text-xl font-bold font-mono">
                  {formatIndianCurrency(cart.totalPaise)}
                </span>
              </div>
            </div>
          ) : (
            <>
              {/* Dynamic UPI QR Code Panel */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-6 text-center shadow-2xl mb-6">
                <div className="flex items-center justify-center gap-2 mb-3 text-orange-400 text-xs font-bold uppercase tracking-wider">
                  <Sparkles className="h-4 w-4" />
                  <span>Scan & Pay via Any UPI App</span>
                </div>

                <div className="h-48 w-48 mx-auto bg-white p-3 rounded-2xl flex items-center justify-center shadow-inner">
                  {cart.totalPaise > 0 ? (
                    <img
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(
                        cart.upiQrPayload || `upi://pay?pa=gexpro@icici&pn=GexGrow&am=${(cart.totalPaise / 100).toFixed(2)}&cu=INR`
                      )}`}
                      alt="UPI QR Code"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-400">
                      <QrCode className="h-12 w-12 stroke-1 mb-1" />
                      <span className="text-[10px]">Awaiting items</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-center gap-3 mt-4 text-[11px] text-slate-400 font-medium">
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800">GPay</span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800">PhonePe</span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800">Paytm</span>
                  <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-800">BHIM</span>
                </div>
              </div>

              {/* Bill Summary Breakdown */}
              <div className="space-y-3 border-t border-slate-800 pt-6">
                <div className="flex justify-between text-sm text-slate-400">
                  <span>Subtotal</span>
                  <span className="font-mono text-slate-200">
                    {formatIndianCurrency(cart.subtotalPaise)}
                  </span>
                </div>
                {cart.discountPaise > 0 && (
                  <div className="flex justify-between text-sm text-emerald-400">
                    <span>Discount</span>
                    <span className="font-mono">
                      -{formatIndianCurrency(cart.discountPaise)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-sm text-slate-400">
                  <span>GST Taxes</span>
                  <span className="font-mono text-slate-200">
                    {formatIndianCurrency(cart.taxPaise)}
                  </span>
                </div>

                <div className="pt-4 border-t border-slate-800 flex justify-between items-baseline">
                  <div>
                    <span className="text-xs uppercase font-bold text-slate-400">Total Payable</span>
                    <p className="text-[11px] text-slate-500">Inclusive of all taxes</p>
                  </div>
                  <span className="text-4xl font-extrabold text-orange-400 font-mono tracking-tight">
                    {formatIndianCurrency(cart.totalPaise)}
                  </span>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

