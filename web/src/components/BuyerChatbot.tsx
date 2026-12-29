'use client';

import { useState } from 'react';
import { apiFetch } from '@/lib/api';

export default function BuyerChatbot() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'ai'; text: string }>>([
    {
      role: 'ai',
      text: 'Hi! Ask me to recommend templates, UI kits, eBooks, or physical merch from DigiMarket.',
    },
  ]);
  const [loading, setLoading] = useState(false);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;
    const q = question.trim();
    setQuestion('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setLoading(true);

    try {
      const res = await apiFetch<{ text: string }>('/ai/buyer-assistant', {
        method: 'POST',
        body: JSON.stringify({ question: q }),
      });
      setMessages((prev) => [...prev, { role: 'ai', text: res.text }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: 'ai', text: err instanceof Error ? err.message : 'AI assistant unavailable.' },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      {open && (
        <div className="mb-3 flex h-96 w-80 flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl sm:w-96">
          <div className="flex items-center justify-between border-b border-slate-800 bg-indigo-600/20 px-4 py-3">
            <span className="text-xs font-bold text-white">✨ DigiMarket AI Assistant</span>
            <button
              onClick={() => setOpen(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              ✕
            </button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-xs">
            {messages.map((m, i) => (
              <div
                key={i}
                className={`rounded-xl p-3 whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'ml-8 bg-indigo-600 text-white'
                    : 'mr-6 border border-slate-800 bg-slate-950 text-slate-200'
                }`}
              >
                {m.text}
              </div>
            ))}
            {loading && <p className="text-slate-400">Thinking...</p>}
          </div>
          <form onSubmit={handleAsk} className="flex gap-2 border-t border-slate-800 p-3">
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask for recommendations..."
              className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
            />
            <button className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white">
              Ask
            </button>
          </form>
        </div>
      )}

      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3 text-xs font-semibold text-white shadow-xl shadow-indigo-600/30 transition hover:scale-105"
      >
        <span>✨ AI Shopping Assistant</span>
      </button>
    </div>
  );
}
