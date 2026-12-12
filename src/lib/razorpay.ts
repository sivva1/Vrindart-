export interface RazorpayCheckoutInstance {
  open: () => void;
  on?: (event: string, callback: (payload: { error?: { metadata?: { payment_id?: string } } }) => void) => void;
}

export interface RazorpayWindow extends Window {
  Razorpay?: new (options: Record<string, unknown>) => RazorpayCheckoutInstance;
}

export async function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if ((window as RazorpayWindow).Razorpay) return true;

  return new Promise((resolve) => {
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener(
        'load',
        () => resolve(Boolean((window as RazorpayWindow).Razorpay)),
        { once: true }
      );
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean((window as RazorpayWindow).Razorpay));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export function getRazorpayConstructor():
  | (new (options: Record<string, unknown>) => RazorpayCheckoutInstance)
  | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as RazorpayWindow).Razorpay;
}
