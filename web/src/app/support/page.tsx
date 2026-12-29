'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch, getToken } from '@/lib/api';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
}

interface Ticket {
  id: string;
  subject: string;
  status: string;
  messages: Array<{
    id: string;
    message: string;
    createdAt: string;
    sender: { name: string; role: string };
  }>;
}

export default function SupportPage() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [replyMap, setReplyMap] = useState<Record<string, string>>({});

  const loadData = async () => {
    try {
      const [nRes, tRes] = await Promise.all([
        apiFetch<{ notifications: NotificationItem[] }>('/notifications'),
        apiFetch<{ tickets: Ticket[] }>('/tickets'),
      ]);
      setNotifications(nRes.notifications);
      setTickets(tRes.tickets);
    } catch {
      router.push('/login');
    }
  };

  useEffect(() => {
    if (!getToken()) {
      router.push('/login');
      return;
    }
    const t = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(t);
  }, []);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/tickets', {
      method: 'POST',
      body: JSON.stringify({ subject, message }),
    });
    setSubject('');
    setMessage('');
    loadData();
  };

  const handleReply = async (ticketId: string) => {
    const text = replyMap[ticketId]?.trim();
    if (!text) return;
    await apiFetch(`/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message: text }),
    });
    setReplyMap((prev) => ({ ...prev, [ticketId]: '' }));
    loadData();
  };

  const handleMarkAllRead = async () => {
    await apiFetch('/notifications/read-all', { method: 'PATCH' });
    loadData();
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-white">Notifications &amp; Support Tickets</h1>

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          {/* Notifications */}
          <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">In-App Notifications</h2>
              <button
                onClick={handleMarkAllRead}
                className="text-xs text-indigo-400 hover:text-indigo-300"
              >
                Mark all read
              </button>
            </div>
            <div className="mt-4 space-y-3">
              {notifications.length === 0 ? (
                <p className="text-xs text-slate-400">No notifications yet.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl border p-3.5 text-xs ${
                      n.isRead
                        ? 'border-slate-800 bg-slate-950/40 text-slate-400'
                        : 'border-indigo-500/40 bg-indigo-950/20 text-white'
                    }`}
                  >
                    <p className="font-semibold">{n.title}</p>
                    <p className="mt-1">{n.body}</p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Support Tickets */}
          <section className="space-y-6">
            <form
              onSubmit={handleCreateTicket}
              className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
            >
              <h2 className="text-lg font-semibold text-white">Open Support Ticket</h2>
              <input
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject (e.g., Order tracking or license help)"
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <textarea
                required
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your question or issue..."
                className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
              />
              <button className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white">
                Submit Ticket
              </button>
            </form>

            <div className="space-y-3">
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 text-xs"
                >
                  <div className="flex justify-between">
                    <span className="font-semibold text-white">{t.subject}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5">{t.status}</span>
                  </div>
                  <div className="mt-3 space-y-2">
                    {t.messages.map((m) => (
                      <div key={m.id} className="rounded-lg bg-slate-950/70 p-2.5">
                        <span className="font-semibold text-indigo-300">{m.sender.name}: </span>
                        <span className="text-slate-300">{m.message}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-3 flex gap-2">
                    <input
                      value={replyMap[t.id] || ''}
                      onChange={(e) =>
                        setReplyMap((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder="Write a reply..."
                      className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
                    />
                    <button
                      onClick={() => handleReply(t.id)}
                      className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Send
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
