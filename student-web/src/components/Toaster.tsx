import { CheckCircle2 } from 'lucide-react';
import { useSyncExternalStore } from 'react';

interface Toast {
  id: number;
  message: string;
}

/*
 * A tiny store outside React, so any code that finishes an action can confirm it with one
 * call and no wiring. Messages are confirmations only; errors stay next to the control
 * that caused them.
 */
let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const VISIBLE_MS = 3500;

/** Briefly confirms that an action worked, for example "Lesson added". */
export function showToast(message: string): void {
  const id = nextId++;
  toasts = [...toasts.slice(-2), { id, message }];
  emit();
  setTimeout(() => {
    toasts = toasts.filter((toast) => toast.id !== id);
    emit();
  }, VISIBLE_MS);
}

/** Renders the confirmations. Mounted once, next to the application. */
export function Toaster() {
  const items = useSyncExternalStore(subscribe, () => toasts);
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-80 max-w-[calc(100vw-2.5rem)] flex-col gap-2"
    >
      {items.map((toast) => (
        <p
          key={toast.id}
          className="toast flex items-start gap-2.5 rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white shadow-lg"
        >
          <CheckCircle2 size={18} aria-hidden="true" className="mt-px shrink-0 text-[#4ade80]" />
          {toast.message}
        </p>
      ))}
    </div>
  );
}
