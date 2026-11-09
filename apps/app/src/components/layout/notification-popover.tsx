import { useState } from 'react';
import {
  Bell,
  CheckCheck,
  AlertTriangle,
  CheckCircle2,
  Clock,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  type: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  isRead: boolean;
  link?: string;
  createdAt: string;
}

export function NotificationPopover() {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'notif_1',
      title: 'Low Stock Alert',
      message: 'Basmati Rice (10kg) is below minimum reorder level (3 units left in Kolkata HQ).',
      type: 'WARNING',
      isRead: false,
      link: '/inventory',
      createdAt: '15m ago',
    },
    {
      id: 'notif_2',
      title: 'Payment Received',
      message: 'Payment of ₹14,750.00 received via UPI QR for Invoice GX/25/26-27/0042.',
      type: 'SUCCESS',
      isRead: false,
      link: '/sales',
      createdAt: '1h ago',
    },
    {
      id: 'notif_3',
      title: '14-Day Free Trial Active',
      message: '11 days remaining in your free trial. Upgrade now to lock in 17% annual savings.',
      type: 'INFO',
      isRead: false,
      link: '/settings/subscription',
      createdAt: '3h ago',
    },
    {
      id: 'notif_4',
      title: 'Shift Register Closed',
      message: 'Cash drawer shift #12 closed with exactly ₹0.00 cash discrepancy.',
      type: 'SUCCESS',
      isRead: true,
      link: '/pos',
      createdAt: '6h ago',
    },
  ]);

  const navigate = useNavigate();
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleMarkAllRead = () => {
    setNotifications(notifications.map((n) => ({ ...n, isRead: true })));
  };

  const handleItemClick = (n: NotificationItem) => {
    setNotifications(
      notifications.map((item) => (item.id === n.id ? { ...item, isRead: true } : item)),
    );
    if (n.link) {
      navigate(n.link);
      setIsOpen(false);
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'WARNING':
      case 'ALERT':
        return <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />;
      case 'SUCCESS':
        return <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />;
      default:
        return <Clock className="w-4 h-4 text-blue-500 shrink-0" />;
    }
  };

  return (
    <div className="relative">
      {/* Bell Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors focus:outline-none"
        aria-label="Notifications"
      >
        <Bell className="h-[18px] w-[18px]" />
        {unreadCount > 0 && (
          <span className="absolute top-2 right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white px-1 ring-2 ring-card dark:ring-slate-900">
            {unreadCount}
          </span>
        )}
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute right-0 mt-2 z-50 w-80 sm:w-96 rounded-2xl bg-card border border-border shadow-2xl overflow-hidden animate-in fade-in slide-in-from-top-2">
            {/* Header */}
            <div className="px-4 py-3 bg-muted/30 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-foreground">Notifications</span>
                {unreadCount > 0 && (
                  <span className="bg-navy/10 dark:bg-blue-900/40 text-navy dark:text-blue-300 font-bold text-xs px-2 py-0.5 rounded-full">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-xs text-navy dark:text-blue-400 hover:underline flex items-center gap-1 font-medium"
                  >
                    <CheckCheck className="w-3.5 h-3.5" /> Mark all read
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="text-muted-foreground hover:text-foreground p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* List */}
            <div className="divide-y divide-border max-h-[380px] overflow-y-auto">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => handleItemClick(n)}
                  className={`p-3.5 flex items-start gap-3 transition-colors cursor-pointer hover:bg-muted/40 ${
                    !n.isRead ? 'bg-navy/5 dark:bg-blue-950/20' : ''
                  }`}
                >
                  <div className="mt-0.5">{getTypeIcon(n.type)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-xs text-foreground truncate">
                        {n.title}
                      </span>
                      <span className="text-[10px] text-muted-foreground shrink-0">
                        {n.createdAt}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
                      {n.message}
                    </p>
                  </div>
                  {!n.isRead && (
                    <span className="w-2 h-2 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                  )}
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="p-2.5 bg-muted/20 border-t border-border text-center">
              <span className="text-[11px] text-muted-foreground">
                Notifications synchronized in real-time
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
