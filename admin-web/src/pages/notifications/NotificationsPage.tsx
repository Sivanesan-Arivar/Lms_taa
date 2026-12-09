// Notifications for staff: find students with their guardians, write and send a message,
// and see what was sent and how many have read it.
import { BellRing, History, Users } from 'lucide-react';
import { useState } from 'react';
import { card } from '../../components/styles';
import type { DirectoryStudent } from '../../contracts';
import { ComposeNotification } from './ComposeNotification';
import { SentNotifications } from './SentNotifications';
import { StudentDirectory } from './StudentDirectory';

type Tab = 'send' | 'directory' | 'sent';
const TABS: { value: Tab; label: string; icon: typeof BellRing }[] = [
  { value: 'send', label: 'Send', icon: BellRing },
  { value: 'directory', label: 'Students & guardians', icon: Users },
  { value: 'sent', label: 'Sent', icon: History },
];

export function NotificationsPage() {
  const [tab, setTab] = useState<Tab>('send');
  const [students, setStudents] = useState<DirectoryStudent[]>([]);

  return (
    <div className="space-y-4">
      <section className={`${card} p-5`}>
        <h2 className="text-base font-semibold text-ink">Connect</h2>
        <p className="mt-1 text-sm text-muted">
          Tell students and their guardians about tests, absences, homework and events. They see it in their portal; you can also email it.
        </p>
        <div role="tablist" aria-label="Connect" className="mt-4 flex flex-wrap gap-2">
          {TABS.map(({ value, label, icon: Icon }) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium ${
                tab === value ? 'bg-primary text-white' : 'border border-line text-ink hover:bg-primary-soft'
              }`}
            >
              <Icon size={16} aria-hidden="true" /> {label}
              {value === 'send' && students.length > 0 ? ` (${students.length})` : ''}
            </button>
          ))}
        </div>
      </section>

      {tab === 'send' && <ComposeNotification students={students} onClearStudents={() => setStudents([])} onSent={() => setTab('sent')} />}
      {tab === 'directory' && (
        <StudentDirectory
          onNotify={(chosen) => {
            setStudents(chosen);
            setTab('send');
          }}
        />
      )}
      {tab === 'sent' && <SentNotifications />}
    </div>
  );
}
