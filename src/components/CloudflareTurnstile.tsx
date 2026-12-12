import { useEffect, useRef } from 'react';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme?: 'light' | 'dark' | 'auto';
      callback?: (token: string) => void;
      'expired-callback'?: () => void;
      'error-callback'?: () => void;
    }
  ) => string;
  remove?: (widgetId: string) => void;
  reset?: (widgetId: string) => void;
}

interface TurnstileWindow extends Window {
  turnstile?: TurnstileApi;
}

const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

function loadTurnstileScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as TurnstileWindow).turnstile) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector(
      `script[src="${TURNSTILE_SCRIPT_SRC}"]`
    ) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean((window as TurnstileWindow).turnstile)), {
        once: true,
      });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = TURNSTILE_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean((window as TurnstileWindow).turnstile));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export function CloudflareTurnstile({
  siteKey,
  resetNonce,
  onTokenChange,
}: {
  siteKey: string;
  resetNonce: number;
  onTokenChange: (token: string | null) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenChangeRef = useRef(onTokenChange);
  onTokenChangeRef.current = onTokenChange;

  useEffect(() => {
    let active = true;
    if (!siteKey) return;

    loadTurnstileScript().then((ready) => {
      if (!active || !ready || !containerRef.current) return;
      const api = (window as TurnstileWindow).turnstile;
      if (!api) return;

      if (widgetIdRef.current && api.remove) {
        try {
          api.remove(widgetIdRef.current);
        } catch {
          // Ignore stale widget cleanup errors
        }
        widgetIdRef.current = null;
      }

      widgetIdRef.current = api.render(containerRef.current, {
        sitekey: siteKey,
        theme: 'light',
        callback: (token: string) => onTokenChangeRef.current(token),
        'expired-callback': () => onTokenChangeRef.current(null),
        'error-callback': () => onTokenChangeRef.current(null),
      });
    });

    return () => {
      active = false;
      const api = (window as TurnstileWindow).turnstile;
      if (widgetIdRef.current && api?.remove) {
        try {
          api.remove(widgetIdRef.current);
        } catch {
          // Ignore widget cleanup errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [siteKey]);

  useEffect(() => {
    if (resetNonce === 0) return;
    onTokenChangeRef.current(null);
    const api = (window as TurnstileWindow).turnstile;
    if (widgetIdRef.current && api?.reset) {
      try {
        api.reset(widgetIdRef.current);
      } catch {
        // Ignore reset errors
      }
    }
  }, [resetNonce]);

  if (!siteKey) return null;

  return (
    <div className="pt-2">
      <div ref={containerRef} className="min-h-[65px]" />
    </div>
  );
}
