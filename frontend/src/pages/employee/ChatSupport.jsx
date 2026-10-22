import React, { useState, useEffect, useRef } from 'react';
import { apiFetch } from '../../api';

export default function ChatSupport() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [chatHistory, setChatHistory] = useState([]);
  const [inputText, setInputText] = useState('');
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

  const fetchChats = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await apiFetch('/chat');
      setChatHistory(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to load chat history:', err);
      setError(err.message || 'Could not load chat history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChats();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, sending]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!inputText || inputText.trim().length === 0 || sending) return;

    const userMessage = inputText.trim();
    setInputText('');

    // Optimistically add user query to thread
    const tempId = Date.now();
    setChatHistory((prev) => [
      ...prev,
      {
        query_id: tempId,
        question_text: userMessage,
        bot_response: null,
        escalated: 0,
        status: 'open',
        isOptimistic: true
      }
    ]);

    setSending(true);

    try {
      const res = await apiFetch('/chat', {
        method: 'POST',
        body: { message: userMessage }
      });

      // Update thread with bot response
      setChatHistory((prev) =>
        prev.map((msg) =>
          msg.query_id === tempId
            ? {
                ...msg,
                bot_response: res.response,
                escalated: res.escalated ? 1 : 0,
                status: res.escalated ? 'open' : 'resolved',
                isOptimistic: false
              }
            : msg
        )
      );

      // Re-fetch chat history to sync with DB IDs
      const historyRes = await apiFetch('/chat');
      if (Array.isArray(historyRes.data)) {
        setChatHistory(historyRes.data);
      }
    } catch (err) {
      console.error('Failed to send chat message:', err);
      setChatHistory((prev) =>
        prev.map((msg) =>
          msg.query_id === tempId
            ? {
                ...msg,
                bot_response: 'Sorry, I encountered an error. Please try again.',
                isOptimistic: false
              }
            : msg
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handleEscalateClick = async (queryId) => {
    try {
      setSending(true);
      await apiFetch(`/chat/${queryId}/escalate`, {
        method: 'PATCH'
      });
      await fetchChats();
    } catch (err) {
      alert(err.message || 'Failed to escalate to HR');
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-10 w-48 bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
        <div className="h-[520px] bg-[#E8DCC4]/40 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-8 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl text-center max-w-lg mx-auto mt-12 shadow-sm">
        <p className="text-base text-[#B71C1C] font-medium mb-4">{error}</p>
        <button
          onClick={fetchChats}
          className="px-5 py-2.5 bg-[#B4531C] hover:bg-[#9A4213] text-white font-medium rounded-xl transition-colors duration-150"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-7 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">
          Chat Support
        </h1>
        <p className="text-sm text-[#5B6470] mt-1 font-normal">
          Ask about your payslip, leave or attendance
        </p>
      </div>

      {/* Main Chat Container */}
      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-6 flex flex-col h-[640px] justify-between shadow-sm">
        {/* Messages Thread */}
        <div className="flex-1 overflow-y-auto space-y-6 pr-2">
          {chatHistory.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-8">
              <div className="w-12 h-12 rounded-2xl bg-[#FDE8D7] text-[#B4531C] flex items-center justify-center mb-3">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
              </div>
              <h3 className="text-base font-bold text-[#1F2933]">
                How can we help you today?
              </h3>
              <p className="text-xs text-[#5B6470] mt-1 max-w-sm">
                Ask questions regarding your latest payslip, deduction details, leave balances, or attendance records.
              </p>
            </div>
          ) : (
            chatHistory.map((item) => {
              const isEscalated = item.escalated === 1;
              const isOpen = item.status === 'open';
              const isResolved = item.status === 'resolved';

              // Check if bot response mentions HR or is escalatable
              const textMentionsHR =
                item.bot_response &&
                (item.bot_response.toLowerCase().includes('hr can') ||
                  item.bot_response.toLowerCase().includes('forwarded this to hr') ||
                  item.bot_response.toLowerCase().includes('contact hr'));

              return (
                <div key={item.query_id} className="space-y-4">
                  {/* User Bubble (Right) */}
                  <div className="flex justify-end">
                    <div className="max-w-[70%] sm:max-w-[55%] bg-[#FDE8D7] text-[#1F2933] text-sm font-normal px-5 py-3.5 rounded-2xl">
                      {item.question_text}
                    </div>
                  </div>

                  {/* Bot Bubble (Left) */}
                  {item.bot_response && (
                    <div className="flex flex-col items-start space-y-3">
                      <div className="max-w-[85%] sm:max-w-[70%] bg-[#FFFDF8] border border-[#E8DCC4] text-[#1F2933] text-sm leading-relaxed px-5 py-3.5 rounded-2xl whitespace-pre-wrap shadow-xs">
                        {item.bot_response}
                      </div>

                      {/* Escalate to HR Button if escalatable and not yet escalated */}
                      {textMentionsHR && !isEscalated && (
                        <button
                          onClick={() => handleEscalateClick(item.query_id)}
                          className="px-4 py-2 bg-[#FFFDF8] hover:bg-[#FBF5E6] text-[#1F2933] text-xs font-medium border border-[#E8DCC4] rounded-xl transition-all duration-150"
                        >
                          Escalate to HR
                        </button>
                      )}

                      {/* Escalated to HR status chip */}
                      {isEscalated && isOpen && (
                        <div className="flex items-center gap-2 pt-1 pl-1">
                          <span className="bg-[#FFF1C2] text-[#744210] border border-[#B7791F]/30 text-xs font-semibold px-3 py-1 rounded-full">
                            Escalated to HR
                          </span>
                          <span className="text-xs text-[#5B6470]">
                            Status: open. HR's reply will appear here.
                          </span>
                        </div>
                      )}

                      {/* Resolved HR status chip */}
                      {isEscalated && isResolved && (
                        <div className="flex items-center gap-2 pt-1 pl-1">
                          <span className="bg-[#DDF0DF] text-[#1B5E20] border border-[#2E7D32]/30 text-xs font-semibold px-3 py-1 rounded-full">
                            Resolved by HR
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Typing Indicator while waiting */}
          {sending && (
            <div className="flex items-center gap-1.5 p-3.5 bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl w-20 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-[#B4531C] animate-bounce" />
              <span className="w-2 h-2 rounded-full bg-[#B4531C] animate-bounce [animation-delay:0.2s]" />
              <span className="w-2 h-2 rounded-full bg-[#B4531C] animate-bounce [animation-delay:0.4s]" />
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Input Bar */}
        <form onSubmit={handleSendMessage} className="pt-4 border-t border-[#E8DCC4] flex items-center gap-3">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Type your question"
            disabled={sending}
            className="flex-1 bg-[#FFFDF8] border border-[#E8DCC4] text-sm text-[#1F2933] placeholder-[#8C95A0] rounded-xl px-4 py-3 focus:outline-none focus:ring-1 focus:ring-[#B4531C] focus:border-[#B4531C] transition-all"
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            className="px-6 py-3 bg-[#B4531C] hover:bg-[#9A4213] text-white text-sm font-medium rounded-xl transition-all duration-150 disabled:opacity-50"
          >
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
