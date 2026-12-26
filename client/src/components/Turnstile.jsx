import { useEffect, useRef } from 'react';
import { TURNSTILE_SITE_KEY } from '../sasthoApi.js';

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let scriptPromise = null;

function loadTurnstile() {
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => {
      scriptPromise = null;
      script.remove();
      reject(new Error('Turnstile did not load.'));
    };
    document.head.append(script);
  });
  return scriptPromise;
}

/**
 * Cloudflare's check that a person is using the page. Each token works for one request:
 * give the component a new "key" to get another one.
 */
export default function Turnstile({ lang, onToken, onError }) {
  const container = useRef(null);
  const handlers = useRef({});
  handlers.current = { onToken, onError };

  useEffect(() => {
    let widget;
    let active = true;
    loadTurnstile()
      .then((turnstile) => {
        if (!active) return;
        widget = turnstile.render(container.current, {
          sitekey: TURNSTILE_SITE_KEY,
          language: lang === 'bn' ? 'bn' : 'en',
          callback: (token) => handlers.current.onToken(token),
          'expired-callback': () => handlers.current.onToken(''),
          'error-callback': () => handlers.current.onError(),
        });
      })
      .catch(() => active && handlers.current.onError());
    return () => {
      active = false;
      if (widget !== undefined) window.turnstile.remove(widget);
    };
  }, [lang]);

  return <div ref={container} style={{ minHeight: 65 }} />;
}
