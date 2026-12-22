import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Mail, RefreshCw, Unplug, Paperclip, Search, X } from 'lucide-react';
import { apiClient } from '../../api/client';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { formatISTDateTime } from '../../utils/date';

interface EmailAccountItem {
  _id: string;
  provider: 'GMAIL' | 'OUTLOOK';
  emailAddress: string;
  connectionStatus: 'CONNECTED' | 'EXPIRED' | 'DISCONNECTED';
  lastSyncAt?: string | null;
}

interface EmailAccountsResponse {
  accounts: EmailAccountItem[];
  providerStatus: {
    gmailConfigured: boolean;
    outlookConfigured: boolean;
  };
}

interface EmailMessageItem {
  _id: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  bodySnippet: string;
  bodyText: string;
  receivedAt: string;
  category: string;
  aiSummary?: string;
  attachments: Array<{ filename: string; mimeType: string; size: number }>;
  linkedTaskId?: { _id: string; title: string; priority: string; overallStatus: string } | null;
}

export const EmailIntegrationPage: React.FC = () => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [busyProvider, setBusyProvider] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedEmail, setSelectedEmail] = useState<EmailMessageItem | null>(null);

  const { data: accountsData } = useQuery({
    queryKey: ['teacher-email-accounts'],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: EmailAccountsResponse }>(
          '/teacher/email/accounts'
        )
      ).data.data,
  });

  const { data: emails, isLoading } = useQuery({
    queryKey: ['teacher-emails', search, category],
    queryFn: async () =>
      (
        await apiClient.get<{ success: boolean; data: EmailMessageItem[] }>(
          '/teacher/email/messages',
          {
            params: {
              search: search || undefined,
              category: category || undefined,
            },
          }
        )
      ).data.data,
  });

  const handleConnect = async (provider: 'GMAIL' | 'OUTLOOK') => {
    setBusyProvider(provider);
    setSyncNotice(null);
    setErrorMsg(null);
    try {
      if (provider === 'GMAIL') {
        const res = await apiClient.get<{ success: boolean; data: { url: string } }>(
          '/oauth/google/url'
        );
        window.location.href = res.data.data.url;
        return;
      }
      await apiClient.post('/teacher/email/connect', {
        provider,
        emailAddress: user?.email,
      });
      await queryClient.invalidateQueries({ queryKey: ['teacher-email-accounts'] });
    } catch (err: unknown) {
      setErrorMsg(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to connect email account.'
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handleSync = async (account: EmailAccountItem) => {
    setBusyProvider(account._id);
    setSyncNotice(null);
    setErrorMsg(null);
    try {
      const res = await apiClient.post<{
        success: boolean;
        data: { newProcessedCount: number };
      }>(`/teacher/email/accounts/${account._id}/sync`);
      setSyncNotice(
        `Synchronization complete: ${res.data.data.newProcessedCount} new email(s) analyzed.`
      );
      await queryClient.invalidateQueries({ queryKey: ['teacher-email-accounts'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-emails'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-tasks'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['teacher-my-calendar'] });
    } catch (err: unknown) {
      setErrorMsg(
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to synchronize email account.'
      );
    } finally {
      setBusyProvider(null);
    }
  };

  const handleDisconnect = async (accountId: string) => {
    setBusyProvider(accountId);
    try {
      await apiClient.post(`/teacher/email/accounts/${accountId}/disconnect`);
      await queryClient.invalidateQueries({ queryKey: ['teacher-email-accounts'] });
    } finally {
      setBusyProvider(null);
    }
  };

  const accounts = accountsData?.accounts ?? [];
  const gmailConfigured = accountsData?.providerStatus.gmailConfigured ?? false;
  const gmailAccount = accounts.find((a) => a.provider === 'GMAIL');

  const renderProviderCard = (
    provider: 'GMAIL' | 'OUTLOOK',
    title: string,
    configured: boolean,
    account?: EmailAccountItem
  ) => {
    const isConnected = account && account.connectionStatus === 'CONNECTED';

    return (
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-2.5 text-blue-700">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold text-slate-900">{title}</h2>
              <p className="text-xs text-slate-500">
                {isConnected ? account.emailAddress : 'No email account connected.'}
              </p>
            </div>
          </div>
          {account ? (
            <StatusBadge value={account.connectionStatus} />
          ) : !configured ? (
            <span className="rounded-full bg-slate-100 border border-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              Not Configured
            </span>
          ) : null}
        </div>

        {!configured && (
          <p className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-1.5 text-xs text-slate-600">
            {title} integration is not configured. Contact your Super Admin to add OAuth
            credentials.
          </p>
        )}

        {account?.lastSyncAt && (
          <p className="text-xs text-slate-500">
            Last synchronized: {formatISTDateTime(account.lastSyncAt)}
          </p>
        )}

        <div className="flex flex-wrap gap-2 pt-1">
          {!isConnected ? (
            <button
              type="button"
              disabled={!configured || busyProvider === provider}
              onClick={() => handleConnect(provider)}
              className="rounded-lg bg-slate-950 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {busyProvider === provider ? 'Connecting...' : `Connect ${title}`}
            </button>
          ) : (
            <>
              <button
                type="button"
                disabled={busyProvider === account._id}
                onClick={() => handleSync(account)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {busyProvider === account._id ? 'Syncing...' : 'Sync & Analyze'}
              </button>
              <button
                type="button"
                disabled={busyProvider === account._id}
                onClick={() => handleDisconnect(account._id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Unplug className="h-3.5 w-3.5" /> Disconnect
              </button>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Email Integration</h1>
        <p className="text-sm text-slate-500">
          Connect your institutional email to automatically classify messages and extract tasks and
          calendar events.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 max-w-2xl">
        {renderProviderCard('GMAIL', 'Google Workspace (Gmail)', gmailConfigured, gmailAccount)}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {syncNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          {syncNotice}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-56">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search synced emails..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All Categories</option>
          <option value="SUBMISSION_INSTRUCTION">Submission Instruction</option>
          <option value="FACULTY_MEETING">Faculty Meeting</option>
          <option value="DEPARTMENT_CIRCULAR">Department Circular</option>
          <option value="EXAMINATION_INFO">Examination Info</option>
          <option value="UNRELATED">Unrelated</option>
        </select>
      </div>

      {isLoading ? (
        <div className="h-48 rounded-xl bg-slate-200 animate-pulse" />
      ) : !emails?.length ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No emails synchronized yet.
        </div>
      ) : (
        <div className="space-y-3">
          {emails.map((em) => (
            <button
              key={em._id}
              type="button"
              onClick={() => setSelectedEmail(em)}
              className="w-full text-left rounded-xl border border-slate-200 bg-white p-5 shadow-xs hover:border-blue-300 transition-all space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-900 truncate">{em.subject}</span>
                  <StatusBadge value={em.category} />
                </div>
                <span className="text-xs text-slate-400">{formatISTDateTime(em.receivedAt)}</span>
              </div>

              <p className="text-xs text-slate-500">
                From: {em.senderName} ({em.senderEmail})
              </p>

              {em.aiSummary && (
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                  <span>{em.aiSummary}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 text-xs">
                {em.attachments?.length > 0 && (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <Paperclip className="h-3.5 w-3.5" /> {em.attachments.length} attachment(s)
                  </span>
                )}
                {em.linkedTaskId && (
                  <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
                    Task Created: {em.linkedTaskId.title}
                  </span>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {selectedEmail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <StatusBadge value={selectedEmail.category} />
                <h2 className="mt-2 text-lg font-bold text-slate-900">{selectedEmail.subject}</h2>
                <p className="text-xs text-slate-500">
                  {selectedEmail.senderName} &lt;{selectedEmail.senderEmail}&gt;
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedEmail(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 whitespace-pre-wrap">
              {selectedEmail.bodyText}
            </div>
            {selectedEmail.linkedTaskId && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                Linked Task: <strong>{selectedEmail.linkedTaskId.title}</strong> (
                {selectedEmail.linkedTaskId.overallStatus})
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
