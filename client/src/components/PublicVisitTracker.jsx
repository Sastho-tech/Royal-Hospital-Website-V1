import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

function createSessionVisitorKey() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `v-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function getUtmSource(search) {
  try {
    const params = new URLSearchParams(search || '');
    return params.get('utm_source') || params.get('ref') || '';
  } catch {
    return '';
  }
}

function getClientTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

export default function PublicVisitTracker() {
  const location = useLocation();
  const visitIdRef = useRef(null);
  const visitorKeyRef = useRef(createSessionVisitorKey());
  const startedAtRef = useRef(Date.now());
  const pagesViewedRef = useRef(1);
  const lastPathRef = useRef(location.pathname || '/');
  const bookedRef = useRef(false);
  const initializedRef = useRef(false);

  const sendHeartbeat = (options = {}) => {
    const visitId = visitIdRef.current;
    if (!visitId) return;

    const elapsedSeconds = Math.max(
      1,
      Math.round((Date.now() - startedAtRef.current) / 1000)
    );
    const payload = {
      visitId,
      path: lastPathRef.current || '/',
      pagesViewed: pagesViewedRef.current,
      durationSeconds: elapsedSeconds,
      bookedAppointment: Boolean(bookedRef.current || options.bookedAppointment),
    };

    fetch('/api/analytics/heartbeat', {
      method: 'POST',
      credentials: 'include',
      keepalive: Boolean(options.keepalive),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    }).catch(() => {});
  };

  useEffect(() => {
    const currentPath = location.pathname || '/';
    if (currentPath === '/admin' || currentPath.startsWith('/admin/')) {
      return undefined;
    }

    if (!initializedRef.current) {
      initializedRef.current = true;
      startedAtRef.current = Date.now();
      lastPathRef.current = currentPath;
      pagesViewedRef.current = 1;

      fetch('/api/analytics/visit', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorKey: visitorKeyRef.current,
          path: currentPath,
          referrer: typeof document !== 'undefined' ? document.referrer || '' : '',
          utmSource: getUtmSource(location.search),
          timezone: getClientTimezone(),
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.visitId) {
            visitIdRef.current = data.visitId;
            if (bookedRef.current || pagesViewedRef.current > 1) {
              sendHeartbeat();
            }
          }
        })
        .catch(() => {});
    } else if (currentPath !== lastPathRef.current) {
      lastPathRef.current = currentPath;
      pagesViewedRef.current += 1;
      sendHeartbeat();
    }

    return undefined;
  }, [location.pathname, location.search]);

  useEffect(() => {
    const handleBooked = () => {
      bookedRef.current = true;
      sendHeartbeat({ bookedAppointment: true });
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        sendHeartbeat({ keepalive: true });
      }
    };

    const handlePageHide = () => {
      sendHeartbeat({ keepalive: true });
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        sendHeartbeat();
      }
    }, 60000); // Leaving the page also reports the time, so this only covers crashes

    window.addEventListener('royal:appointment-booked', handleBooked);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('royal:appointment-booked', handleBooked);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  return null;
}
