import { useEffect, useRef, useState } from 'react';
import { Clock, MessageSquare, Send, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import {
  cleanupStaleBusChats,
  clearTodayBusChat,
  sendDailyBusChatMessage,
  subscribeDailyBusChat,
} from '../../services/chatService';
import { formatShortDate, getLocalDateKey } from '../../utils/formatters';
import Card from './Card';

export default function BusChatBox({
  busId,
  busNumber = '',
  currentUserId,
  currentUserName = 'User',
  currentUserRole = 'student', // 'driver' | 'student' | 'faculty'
  canClearChat = false,
  heightClass = 'h-64',
}) {
  const [dateKey, setDateKey] = useState(() => getLocalDateKey(0));
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const scrollRef = useRef(null);

  // Watch for calendar midnight rollover so previous day's temporary chats disappear & delete cleanly
  useEffect(() => {
    const timer = setInterval(() => {
      const nextKey = getLocalDateKey(0);
      setDateKey((prev) => (prev !== nextKey ? nextKey : prev));
    }, 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!busId) {
      setMessages([]);
      return;
    }

    cleanupStaleBusChats(busId, dateKey);

    const unsub = subscribeDailyBusChat(
      busId,
      dateKey,
      (list) => setMessages(list),
      (err) => {
        console.error('[BusChat Error]', err);
      }
    );

    return () => unsub();
  }, [busId, dateKey]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!draft.trim() || !busId || !currentUserId) return;
    setSending(true);
    try {
      await sendDailyBusChatMessage({
        busId,
        senderId: currentUserId,
        senderName: currentUserName,
        senderRole: currentUserRole,
        text: draft,
        dateKey,
      });
      setDraft('');
    } catch (err) {
      toast.error(err?.message || 'Unable to send chat message.');
    } finally {
      setSending(false);
    }
  };

  const handleClearToday = async () => {
    if (!busId) return;
    if (!window.confirm("Clear all of today's temporary chat messages for this bus?")) {
      return;
    }
    setClearing(true);
    try {
      await clearTodayBusChat(busId, dateKey);
      toast.success("Today's bus chat cleared.");
    } catch (err) {
      toast.error(err?.message || 'Unable to clear chat.');
    } finally {
      setClearing(false);
    }
  };

  if (!busId) return null;

  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#2563EB]" />
          Bus {busNumber || ''} — Daily Chat
        </span>
      }
      subtitle={`Temporary messages for ${formatShortDate(0)} only — auto-deleted daily`}
      action={
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
            <Clock className="h-3 w-3" />
            Today Only
          </span>
          {canClearChat && messages.length > 0 && (
            <button
              type="button"
              onClick={handleClearToday}
              disabled={clearing}
              title="Clear today's chat messages"
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-semibold text-[#DC2626] hover:bg-red-100 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>
      }
    >
      <div
        ref={scrollRef}
        className={`${heightClass} space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3`}
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-slate-400">
            <MessageSquare className="mb-1.5 h-6 w-6 text-slate-300" />
            <p className="font-medium text-slate-500">No messages yet today</p>
            <p className="mt-0.5 text-[11px]">
              Chat with the bus {currentUserRole === 'driver' ? 'students & faculty' : 'driver'} — deletes automatically after today.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = msg.senderId === currentUserId;
            const isDriver = msg.senderRole === 'driver';
            const timeStr = msg.timestamp
              ? new Date(msg.timestamp).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Just now';

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-0.5 flex items-center gap-1.5 text-[10px] text-slate-500">
                  <span className="font-semibold text-[#0F172A]">
                    {isMine ? 'You' : msg.senderName}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.2 font-semibold uppercase ${
                      isDriver
                        ? 'bg-amber-100 text-amber-800'
                        : msg.senderRole === 'faculty'
                        ? 'bg-purple-100 text-purple-700'
                        : 'bg-blue-100 text-[#2563EB]'
                    }`}
                  >
                    {msg.senderRole}
                  </span>
                  <span>{timeStr}</span>
                </div>
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs ${
                    isMine
                      ? 'rounded-tr-xs bg-[#2563EB] text-white'
                      : isDriver
                      ? 'rounded-tl-xs border border-amber-200 bg-amber-50 text-[#0F172A]'
                      : 'rounded-tl-xs border border-slate-200 bg-white text-[#0F172A]'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={handleSend} className="mt-3 flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={500}
          placeholder={
            currentUserRole === 'driver'
              ? 'Message students on this bus (clears after today)...'
              : 'Message driver & commuters (clears after today)...'
          }
          className="h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3 text-xs focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !draft.trim()}
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-3.5 w-3.5" />
          Send
        </button>
      </form>
    </Card>
  );
}

