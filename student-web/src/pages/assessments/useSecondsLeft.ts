// Countdown hook for an attempt in progress.
import { useEffect, useRef, useState } from 'react';
import type { Attempt } from '../../contracts';

/**
 * Seconds left, counted against the server's clock: the offset between the server time in
 * the response and this device's clock is kept, so a wrong device clock changes nothing.
 * The server enforces the deadline regardless of what is shown here.
 */
export function useSecondsLeft(attempt: Attempt | undefined): number | null {
  const offset = useRef(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (attempt) offset.current = Date.parse(attempt.serverNow) - Date.now();
  }, [attempt]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (!attempt || attempt.status !== 'IN_PROGRESS') return null;
  return Math.max(0, Math.ceil((Date.parse(attempt.deadlineAt) - (now + offset.current)) / 1000));
}
