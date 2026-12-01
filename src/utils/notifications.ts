import { type OrderRecord, toBengaliDigits } from '../data/spices';

export type NotificationPermissionState =
  | 'unsupported'
  | 'default'
  | 'granted'
  | 'denied';

export function getNotificationPermissionState(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const permission = await window.Notification.requestPermission();
    return permission;
  } catch {
    return window.Notification.permission;
  }
}

export function sendShippedWebNotification(order: OrderRecord): boolean {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    window.Notification.permission !== 'granted'
  ) {
    return false;
  }

  try {
    const totalUnits = order.items.reduce((sum, item) => sum + item.quantity, 0);
    const receiptCode = order.receiptNumber ?? order.orderId;

    const notification = new window.Notification(
      `অর্ডার #${order.orderId} পাঠানো হয়েছে — খাঁটি মসলা`,
      {
        body: `${order.customerName}, আপনার ${toBengaliDigits(totalUnits)}টি মসলা ডেলিভারির জন্য পাঠানো হয়েছে। রিসিট: ${receiptCode}`,
        tag: `khati-mosla-shipped-${order.orderId}`,
      },
    );

    window.setTimeout(() => {
      notification.close();
    }, 8000);

    return true;
  } catch {
    return false;
  }
}

export function playNotificationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, startOffset: number, duration: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + startOffset);

      gain.gain.setValueAtTime(0.001, now + startOffset);
      gain.gain.exponentialRampToValueAtTime(0.08, now + startOffset + 0.02);
      gain.gain.exponentialRampToValueAtTime(
        0.001,
        now + startOffset + duration,
      );

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + startOffset);
      osc.stop(now + startOffset + duration + 0.02);
    };

    playTone(587.33, 0, 0.16);
    playTone(880, 0.14, 0.24);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Browser autoplay policy may block audio without prior gesture
  }
}
