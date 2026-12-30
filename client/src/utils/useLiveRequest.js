import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { sasthoApi } from '../sasthoApi.js';

const OPEN = ['PENDING', 'SUBMITTED'];
const OFTEN_MS = 15_000;
const SELDOM_MS = 60_000;
const OFTEN_FOR_MS = 5 * 60_000;
const STOP_AFTER_MS = 60 * 60_000;

/** True while the hospital has not answered yet. */
export const isOpenRequest = (request) => OPEN.includes(request.status);

/**
 * Follows a request until the hospital has answered, as long as somebody looks at the page.
 * Sastho allows 60 calls a minute per network, so it asks rarely, and less often after a while.
 */
export function useLiveRequest(initial, phone) {
  const [request, setRequest] = useState(initial);
  const lastAsked = useRef(0);
  const open = isOpenRequest(request);
  const code = request.requestCode;

  useEffect(() => {
    if (!open) return undefined;
    const started = Date.now();
    lastAsked.current = started;
    let active = true;

    const check = async () => {
      const now = Date.now();
      const wait = now - started < OFTEN_FOR_MS ? OFTEN_MS : SELDOM_MS;
      if (document.hidden || now - started > STOP_AFTER_MS || now - lastAsked.current < wait) return;
      lastAsked.current = now;
      try {
        const latest = await sasthoApi.getStatus(code, phone);
        if (!active) return;
        setRequest((current) => ({ ...current, ...latest }));
        // The list in the admin portal then has the answer too
        if (!isOpenRequest(latest)) api.recordSasthoRequest({ code, phone });
      } catch {
        // The next check may work
      }
    };
    const timer = setInterval(check, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [open, code, phone]);

  return request;
}
