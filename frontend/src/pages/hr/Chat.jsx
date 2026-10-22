import React, { useState, useEffect } from 'react';
import { apiFetch } from '../../api';
import StatusChip from '../../components/StatusChip';

export default function HRChat() {
  const [activeTab, setActiveTab] = useState('open'); // 'open' | 'resolved'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [openQueries, setOpenQueries] = useState([]);
  const [resolvedQueries, setResolvedQueries] = useState([]);

  // Per-item reply state: { [query_id]: replyText }
  const [replyDrafts, setReplyDrafts] = useState({});
  const [sendingId, setSendingId] = useState(null);
  const [itemErrors, setItemErrors] = useState({});
  const [itemSuccess, setItemSuccess] = useState({});

  const fetchQueries = async () => {
    try {
      setLoading(true);
      setError(null);
      const [openRes, resRes] = await Promise.all([
        apiFetch('/chat?escalated=1&status=open'),
        apiFetch('/chat?escalated=1&status=resolved'),
      ]);

      setOpenQueries(Array.isArray(openRes?.data) ? openRes.data : []);
      setResolvedQueries(Array.isArray(resRes?.data) ? resRes.data : []);
    } catch (err) {
      console.error('Failed to load chat queries:', err);
      setError(err.message || 'Could not load chat queries');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueries();
  }, []);

  const formatIST = (isoString) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return '—';
    }
  };

  const handleReplyChange = (id, text) => {
    setReplyDrafts((prev) => ({ ...prev, [id]: text }));
    setItemErrors((prev) => ({ ...prev, [id]: null }));
  };

  const handleSendAndResolve = async (queryId) => {
    const text = (replyDrafts[queryId] || '').trim();
    if (!text) {
      setItemErrors((prev) => ({ ...prev, [queryId]: 'Reply message cannot be empty' }));
      return;
    }

    try {
      setSendingId(queryId);
      setItemErrors((prev) => ({ ...prev, [queryId]: null }));

      await apiFetch(`/chat/${queryId}`, {
        method: 'PATCH',
        body: {
          response: text,
        },
      });

      setItemSuccess((prev) => ({ ...prev, [queryId]: 'Reply sent and query resolved!' }));
      // Trigger badge update
      window.dispatchEvent(new CustomEvent('hr-badge-refresh'));

      setTimeout(() => {
        fetchQueries();
      }, 1000);
    } catch (err) {
      console.error('Resolve chat query error:', err);
      setItemErrors((prev) => ({ ...prev, [queryId]: err.message || 'Failed to resolve query' }));
    } finally {
      setSendingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2933]">Chat Queries</h1>
          <p className="text-xs text-[#5B6470] mt-0.5">
            Resolve escalated employee payroll and attendance inquiries
          </p>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-[#F7F0DF] border border-[#E8DCC4] rounded-xl self-start">
          <button
            onClick={() => setActiveTab('open')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'open'
                ? 'bg-[#B4531C] text-white shadow-xs'
                : 'text-[#5B6470] hover:text-[#1F2933]'
            }`}
          >
            <span>Open</span>
            {openQueries.length > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                activeTab === 'open' ? 'bg-white text-[#B4531C]' : 'bg-[#B4531C] text-white'
              }`}>
                {openQueries.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('resolved')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'resolved'
                ? 'bg-[#B4531C] text-white shadow-xs'
                : 'text-[#5B6470] hover:text-[#1F2933]'
            }`}
          >
            Resolved
          </button>
        </div>
      </div>

      {/* Loading Skeleton */}
      {loading && (
        <div className="p-6 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] space-y-4">
          <div className="h-6 w-48 bg-[#E8DCC4]/40 rounded-lg animate-pulse" />
          <div className="h-28 bg-[#E8DCC4]/20 rounded-xl animate-pulse" />
          <div className="h-28 bg-[#E8DCC4]/20 rounded-xl animate-pulse" />
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="p-6 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] text-center space-y-3">
          <p className="text-sm font-semibold text-[#C62828]">{error}</p>
          <button
            onClick={fetchQueries}
            className="px-4 py-2 rounded-xl bg-[#B4531C] text-white text-xs font-semibold hover:bg-[#974214] transition-colors cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* TAB 1: OPEN QUERIES */}
      {!loading && !error && activeTab === 'open' && (
        <div className="space-y-4">
          {openQueries.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] text-center text-xs text-[#5B6470]">
              No escalated chat queries waiting for resolution
            </div>
          ) : (
            openQueries.map((item) => {
              const draft = replyDrafts[item.query_id] || '';
              const isSending = sendingId === item.query_id;
              const errorMsg = itemErrors[item.query_id];
              const successMsg = itemSuccess[item.query_id];

              return (
                <div
                  key={item.query_id}
                  className="p-5 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] space-y-4"
                >
                  {/* Query Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[#E8DCC4]/60 gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#1F2933]">
                        {item.employee_name}
                      </span>
                      <span className="text-xs text-[#5B6470]">
                        • {item.team_name || 'No team'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs">
                      <StatusChip status="pending" label="Escalated" />
                    </div>
                  </div>

                  {/* Conversation thread */}
                  <div className="space-y-3 text-xs">
                    {/* Employee Question */}
                    <div className="p-3.5 rounded-xl bg-[#F7F0DF] border border-[#E8DCC4]">
                      <div className="text-[11px] font-bold text-[#5B6470] mb-1 uppercase tracking-wider">
                        Employee Question
                      </div>
                      <p className="text-[#1F2933] font-medium leading-relaxed">
                        {item.question_text}
                      </p>
                    </div>

                    {/* Bot / System Note */}
                    {item.bot_response && (
                      <div className="p-3.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4]">
                        <div className="text-[11px] font-bold text-[#5B6470] mb-1 uppercase tracking-wider">
                          Bot Transcript / Escalation Reason
                        </div>
                        <p className="text-[#5B6470] font-mono text-[11px] whitespace-pre-wrap leading-relaxed">
                          {item.bot_response}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Reply and Resolve Box */}
                  <div className="pt-2 space-y-2">
                    <label className="block text-xs font-semibold text-[#1F2933]">
                      HR Response & Resolution
                    </label>
                    <textarea
                      rows={2}
                      value={draft}
                      onChange={(e) => handleReplyChange(item.query_id, e.target.value)}
                      placeholder="Type your response to the employee and resolve this ticket..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4] text-xs text-[#1F2933] placeholder-[#5B6470] focus:outline-none focus:border-[#B4531C]"
                    />

                    {errorMsg && (
                      <p className="text-xs text-[#C62828] font-semibold">{errorMsg}</p>
                    )}
                    {successMsg && (
                      <p className="text-xs text-[#2E7D32] font-semibold">{successMsg}</p>
                    )}

                    <div className="flex justify-end pt-1">
                      <button
                        type="button"
                        disabled={isSending || !draft.trim()}
                        onClick={() => handleSendAndResolve(item.query_id)}
                        className="py-2 px-4 rounded-xl bg-[#B4531C] text-white font-semibold text-xs hover:bg-[#974214] transition-colors disabled:opacity-50 cursor-pointer shadow-xs"
                      >
                        {isSending ? 'Sending...' : 'Send and resolve'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 2: RESOLVED QUERIES */}
      {!loading && !error && activeTab === 'resolved' && (
        <div className="space-y-4">
          {resolvedQueries.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] text-center text-xs text-[#5B6470]">
              No resolved chat inquiries found
            </div>
          ) : (
            resolvedQueries.map((item) => (
              <div
                key={item.query_id}
                className="p-5 rounded-2xl bg-[#FFFBF1] border border-[#E8DCC4] space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-[#E8DCC4]/60 gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-sm text-[#1F2933]">
                      {item.employee_name}
                    </span>
                    <span className="text-xs text-[#5B6470]">
                      • {item.team_name || 'No team'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <StatusChip status="approved" label="Resolved" />
                    <span className="text-[#5B6470] text-[11px]">
                      {formatIST(item.resolved_at)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="p-3 rounded-xl bg-[#F7F0DF] border border-[#E8DCC4]">
                    <div className="text-[11px] font-bold text-[#5B6470] mb-0.5">QUESTION</div>
                    <p className="text-[#1F2933] font-medium">{item.question_text}</p>
                  </div>

                  <div className="p-3 rounded-xl bg-[#FFFDF8] border border-[#E8DCC4]">
                    <div className="text-[11px] font-bold text-[#5B6470] mb-0.5">RESPONSE RECORD</div>
                    <p className="text-[#5B6470] whitespace-pre-wrap leading-relaxed text-[11px]">
                      {item.bot_response}
                    </p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
