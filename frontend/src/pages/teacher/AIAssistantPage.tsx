import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bot, Send, Trash2, User as UserIcon } from 'lucide-react';
import { apiClient } from '../../api/client';

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

interface ChatSessionItem {
  _id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: string;
}

const SUGGESTED_PROMPTS = [
  'What are my pending tasks?',
  'What is my highest-priority task?',
  'Do I have any scheduling conflicts?',
  'Summarize my latest academic emails.',
];

export const AIAssistantPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>(undefined);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: sessions } = useQuery({
    queryKey: ['teacher-assistant-sessions'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: ChatSessionItem[] }>(
          '/teacher/assistant/sessions'
        )
      ).data.data,
  });

  const activeSession =
    sessions?.find((s) => s._id === activeSessionId) ?? sessions?.[0] ?? null;

  const handleSend = async (promptText?: string) => {
    const text = (promptText ?? input).trim();
    if (!text || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await apiClient.post<{ success: boolean; data: ChatSessionItem }>(
        '/teacher/assistant/chat',
        {
          message: text,
          sessionId: activeSession?._id,
        }
      );
      setActiveSessionId(res.data.data._id);
      if (!promptText) setInput('');
      await queryClient.invalidateQueries({ queryKey: ['teacher-assistant-sessions'] });
    } catch (err: unknown) {
      setError(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'AI Assistant is unavailable. Ensure GEMINI_API_KEY is configured.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id: string) => {
    await apiClient.delete(`/teacher/assistant/sessions/${id}`);
    if (activeSessionId === id) setActiveSessionId(undefined);
    await queryClient.invalidateQueries({ queryKey: ['teacher-assistant-sessions'] });
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">AI Academic Assistant</h1>
        <p className="text-sm text-slate-500">
          Ask natural-language questions about your tasks, deadlines, emails, documents, and
          calendar.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4 h-[640px]">
        <div className="rounded-xl border border-slate-200 bg-white p-3 flex flex-col">
          <button
            onClick={() => setActiveSessionId('__new__')}
            className="mb-3 w-full rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
          >
            + New Conversation
          </button>
          <div className="flex-1 overflow-y-auto space-y-1.5">
            {sessions?.map((s) => (
              <div
                key={s._id}
                className={`flex items-center justify-between rounded-lg px-2.5 py-2 text-xs cursor-pointer ${
                  activeSession?._id === s._id && activeSessionId !== '__new__'
                    ? 'bg-blue-50 text-blue-900 font-medium'
                    : 'hover:bg-slate-50 text-slate-700'
                }`}
                onClick={() => setActiveSessionId(s._id)}
              >
                <span className="truncate">{s.title}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    void handleDelete(s._id);
                  }}
                  className="text-slate-400 hover:text-rose-600 ml-2"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-3 rounded-xl border border-slate-200 bg-white flex flex-col">
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {(!activeSession || activeSessionId === '__new__') && (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-4">
                <div className="rounded-full bg-blue-50 p-3 text-blue-700">
                  <Bot className="h-7 w-7" />
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    How can I help with your academic schedule?
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Responses are strictly scoped to your authorized FacultyOS workspace data.
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2 max-w-lg">
                  {SUGGESTED_PROMPTS.map((p) => (
                    <button
                      key={p}
                      onClick={() => void handleSend(p)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-700 hover:bg-blue-50 hover:border-blue-200"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeSessionId !== '__new__' &&
              activeSession?.messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {m.role === 'assistant' && (
                    <div className="h-7 w-7 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}
                  <div
                    className={`max-w-[75%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
                      m.role === 'user'
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    {m.content}
                  </div>
                  {m.role === 'user' && (
                    <div className="h-7 w-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                      <UserIcon className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))}
          </div>

          {error && (
            <div className="mx-4 mb-2 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="border-t border-slate-200 p-3 flex gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about your pending tasks, deadlines, emails, or meetings..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              {sending ? 'Thinking...' : 'Send'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
