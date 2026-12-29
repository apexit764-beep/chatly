import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { t } from '@/i18n/useTranslation';
import { useLanguageStore } from '@/store/useLanguageStore';

/** لغة تنسيق التواريخ تتبع لغة الواجهة. */
const locale = (): string =>
  useLanguageStore.getState().language === 'ar' ? 'ar-OM-u-nu-latn' : 'en-GB';
import {
  Search,
  Send,
  Bookmark,
  Smile,
  Paperclip,
  Image as ImageIcon,
  Sparkles,
  Zap,
  Workflow,
  FlaskConical,
  Bot,
  Check,
  CheckCheck,
  ArrowRight,
  MoreHorizontal,
  X,
  Download,
  MessageSquarePlus,
  MessageSquare,
  Edit2,
  UserCog,
  LayoutGrid,
  ChevronDown,
  ChevronUp,
  Plus,
  Phone,
  PhoneOff,
  MapPin,
  Clock as ClockIcon,
  Monitor,
  Globe,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  ArrowDownUp,
  StickyNote,
  RotateCcw,
  Lock,
  Star,
  Mic,
  Square,
  Play,
  Pause,
  Database,
} from 'lucide-react';
import {
  AiAvatar,
  Avatar,
  ChannelIcon,
  channelLabel,
  Drawer,
  EmojiPicker,
  Input,
  Modal,
  PhoneField,
  Select,
  useConfirm,
  InfoTip,
} from '@components/ui';
import { ContactTypeTip } from '@components/contacts/ContactTypeTip';
import { ExternalSearch } from '@/components/integrations/ExternalSearch';
import { usePermission } from '@/hooks/usePermission';
import { useCallContact } from '@/components/numbers/useCallContact';
import { useDataStore, RATING_SENT_PREVIEW } from '@/store/useDataStore';
import { useUIStore } from '@/store/useUIStore';
import { useInboxStore } from '@/store/useInboxStore';
import { closeConversationWithRating } from '@/utils/closeConversation';
import { useRatingStore } from '@/store/useRatingStore';
import { usePlanLimits } from '@/hooks/usePlanLimits';
import { PlanLimitModal } from '@components/billing/PlanLimitModal';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useAIStore, resolveBehavior } from '@/store/useAIStore';
import { contactTypeLabel } from '@/utils/labels';
import { transcribeAudio, getAIResponse } from '@/utils/ai';
import { assistantRunning, recordAIRequest } from '@/utils/aiUsage';
import { formatPhone, formatTime, timeAgo } from '@/utils/format';
import { downloadCsv } from '@/utils/csv';
import { cn } from '@/utils/cn';
import { deriveSessions } from '@/utils/sessions';
import SessionRail from '@/components/inbox/SessionRail';
import { ChatTemplatePanel } from '@/components/inbox/ChatTemplatePanel';
import { useChatRunStore } from '@/store/useChatRunStore';
import { VoiceRecorder } from '@/components/inbox/VoiceRecorder';
import type { Conversation, ConversationSession, ConversationStatus, Channel, Department, Contact } from '@/types';
import type { AssignedChip, InboxView } from '@/store/useInboxStore';

/** About five lines of text — past this the composer scrolls rather than grow on. */
const COMPOSER_MAX_HEIGHT = 120;

export default function Inbox(): JSX.Element {
  const conversations = useDataStore((s) => s.conversations);
  const contacts = useDataStore((s) => s.contacts);
  const agents = useDataStore((s) => s.agents);
  const currentUserId = useDataStore((s) => s.currentUserId);
  const sendMessage = useDataStore((s) => s.sendMessage);
  const sendAttachment = useDataStore((s) => s.sendAttachment);
  const setStatus = useDataStore((s) => s.setConversationStatus);
  const reopenConversation = useDataStore((s) => s.reopenConversation);
  const assign = useDataStore((s) => s.assignConversation);
  const markRead = useDataStore((s) => s.markConversationRead);
  const templates = useDataStore((s) => s.templates);
  const departments = useDataStore((s) => s.departments);
  const channels = useDataStore((s) => s.channels);
  const bookmarkedConvIds = useDataStore((s) => s.bookmarkedConvIds);
  const toggleBookmark = useDataStore((s) => s.toggleBookmark);
  const showToast = useUIStore((s) => s.showToast);
  const conversationListCollapsed = useUIStore((s) => s.conversationListCollapsed);
  const toggleConversationList = useUIStore((s) => s.toggleConversationList);
  const detailsCollapsed = useUIStore((s) => s.detailsCollapsed);
  const toggleDetails = useUIStore((s) => s.toggleDetails);
  const inboxFocus = useUIStore((s) => s.inboxFocus);
  const toggleInboxFocus = useUIStore((s) => s.toggleInboxFocus);
  const { confirm } = useConfirm();
  const navigate = useNavigate();
  const view = useInboxStore((s) => s.view);
  const selectedId = useInboxStore((s) => s.selectedId);
  const setSelectedId = useInboxStore((s) => s.setSelectedId);
  const selectedChannelId = useInboxStore((s) => s.selectedChannelId);
  const selectedDepartmentId = useInboxStore((s) => s.selectedDepartmentId);
  const assignedChips = useInboxStore((s) => s.assignedChips);

  const [search, setSearch] = useState('');
  const [draft, setDraft] = useState('');
  const [inputMode, setInputMode] = useState<'message' | 'note'>('message');
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const editMessage = useDataStore((s) => s.editMessage);
  const composeTextareaRef = useRef<HTMLTextAreaElement>(null);

  /**
   * The composer sits at one row when empty and grows only as far as the text
   * needs, up to this ceiling — past which it scrolls instead of eating the
   * message list. A fixed three-row box spent that height whether or not anything
   * was written in it.
   */
  useLayoutEffect(() => {
    const el = composeTextareaRef.current;
    if (!el) return;
    // Collapse first: scrollHeight only shrinks back if the element is not already
    // holding the taller size open.
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, COMPOSER_MAX_HEIGHT)}px`;
  }, [draft, inputMode]);
  const [showTemplates, setShowTemplates] = useState(false);
  const [templateSearch, setTemplateSearch] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [showChatMobile, setShowChatMobile] = useState(false);
  const { lockedConversationIds } = usePlanLimits();
  const [planLimitOpen, setPlanLimitOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [newConvOpen, setNewConvOpen] = useState(false);
  const [callModalOpen, setCallModalOpen] = useState(false);
  const callContact = useCallContact();
  const [callState, setCallState] = useState<'idle' | 'calling' | 'connected'>('idle');
  const [callTimer, setCallTimer] = useState(0);
  const callTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const [activeSession, setActiveSession] = useState(1);
  // An open microphone stream means the composer is in recording mode. The
  // conversation and mode are fixed when recording starts, so switching chats
  // mid-recording cannot send the message to the wrong place.
  const [recording, setRecording] = useState<{ stream: MediaStream; conversationId: string; note: boolean } | null>(null);

  useEffect(() => {
    if (callState === 'calling') {
      const timeout = setTimeout(() => setCallState('connected'), 2500);
      return () => clearTimeout(timeout);
    }
    if (callState === 'connected') {
      setCallTimer(0);
      callTimerRef.current = setInterval(() => setCallTimer((t) => t + 1), 1000);
      return () => { if (callTimerRef.current) clearInterval(callTimerRef.current); };
    }
    setCallTimer(0);
    if (callTimerRef.current) clearInterval(callTimerRef.current);
  }, [callState]);

  const endCall = (): void => {
    setCallState('idle');
    setCallModalOpen(false);
  };

  const formatCallTime = (s: number): string => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  };

  const filtered = useMemo(() => {
    return conversations
      .filter((c) => {
        if (selectedChannelId && c.channelId !== selectedChannelId) return false;
        if (selectedDepartmentId && c.departmentId !== selectedDepartmentId) return false;
        return true;
      })
      .filter((c) => {
        if (view === 'mine') return c.assignedTo === currentUserId;
        if (view === 'unassigned') return isWaitingForAgent(c);
        if (view === 'ai') return isWithAi(c);
        if (view === 'vip') {
          const contact = contacts.find((x) => x.id === c.contactId);
          return contact?.type === 'vip';
        }
        if (view === 'starred') return bookmarkedConvIds.has(c.id);
        if (view === 'today') {
          const d = new Date(c.lastMessageAt);
          const today = new Date();
          return d.toDateString() === today.toDateString();
        }
        return true;
      })
      .filter((c) => (view === 'mine' ? matchesAssignedChips(c, assignedChips, bookmarkedConvIds) : true))
      .filter((c) => {
        if (!search) return true;
        const contact = contacts.find((x) => x.id === c.contactId);
        return contact?.name.includes(search) || contact?.phone.includes(search) || c.lastMessage.includes(search);
      })
      .sort((a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime());
  }, [conversations, contacts, view, search, currentUserId, selectedChannelId, selectedDepartmentId, assignedChips, bookmarkedConvIds]);

  useEffect(() => {
    if (!selectedId || !filtered.find((c) => c.id === selectedId)) {
      // The newest conversations are the locked ones, so picking filtered[0]
      // blindly would open a locked one on load and defeat the lock.
      setSelectedId(filtered.find((c) => !lockedConversationIds.has(c.id))?.id ?? null);
    }
  }, [filtered, selectedId, setSelectedId, lockedConversationIds]);

  const selected = conversations.find((c) => c.id === selectedId) ?? null;
  const openChatTemplateSimulator = useChatRunStore((s) => s.openSimulator);
  const composerIsWhatsApp = !!selected && channels.find((c) => c.id === selected.channelId)?.type === 'whatsapp';
  // Blurring the row only hides the preview; the conversation and its details
  // must not render at all, since the plan notice promises they are not shown.
  const selectedLocked = selected ? lockedConversationIds.has(selected.id) : false;
  const selectedContact = selected ? contacts.find((c) => c.id === selected.contactId) : null;
  const isBookmarked = selected ? bookmarkedConvIds.has(selected.id) : false;

  const sessions = useMemo(() => (selected ? deriveSessions(selected) : []), [selected]);

  // Cycle 1 opens the thread, so only later cycles get a divider above their first message.
  const sessionStarts = useMemo(
    () => new Map(sessions.filter((s) => s.index > 1).map((s) => [s.firstMessageId, s])),
    [sessions],
  );

  const messageNode = (id: string): HTMLElement | null =>
    messagesScrollRef.current?.querySelector<HTMLElement>(`[data-msg-id="${CSS.escape(id)}"]`) ?? null;

  const jumpToSession = (session: ConversationSession): void => {
    messageNode(session.firstMessageId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActiveSession(session.index);
  };

  const handleThreadScroll = (): void => {
    const container = messagesScrollRef.current;
    if (!container || sessions.length < 2) return;
    // The active session is the last one whose opening message has scrolled past the top.
    const threshold = container.scrollTop + 12;
    let active = sessions[0].index;
    for (const s of sessions) {
      const node = messageNode(s.firstMessageId);
      if (!node || node.offsetTop > threshold) break;
      active = s.index;
    }
    setActiveSession(active);
  };

  useEffect(() => {
    if (selectedId && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [selected?.messages.length, selectedId]);

  useEffect(() => {
    setActiveSession(sessions.length > 0 ? sessions[sessions.length - 1].index : 1);
  }, [selectedId, sessions.length]);

  useEffect(() => {
    if (selectedId) markRead(selectedId);
  }, [selectedId, markRead]);

  const aiSettings = useAIStore((s) => s.settings);
  const aiOverrides = useAIStore((s) => s.channelOverrides);
  const updateTranscription = useDataStore((s) => s.updateMessageTranscription);
  const setTranscribing = useDataStore((s) => s.setMessageTranscribing);
  const simulateAIReply = useDataStore((s) => s.simulateAIReply);
  const processedVoiceRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    conversations.forEach((conv) => {
      const aiOnChannel = aiSettings.enabled && aiSettings.enabledChannels.includes(conv.channelId);
      conv.messages.forEach((msg) => {
        if (
          msg.type === 'voice' &&
          msg.direction === 'in' &&
          msg.transcribing &&
          msg.mediaUrl &&
          !processedVoiceRef.current.has(msg.id)
        ) {
          processedVoiceRef.current.add(msg.id);
          (async () => {
            try {
              const res = await fetch(msg.mediaUrl!);
              const blob = await res.blob();
              const transcription = await transcribeAudio(blob, aiSettings);
              updateTranscription(conv.id, msg.id, transcription);

              if (aiOnChannel && (conv.aiActive || aiSettings.enabled)) {
                const history = conv.messages
                  .filter((m) => m.type === 'text' || m.transcription)
                  .slice(-10)
                  .map((m) => ({
                    role: (m.direction === 'in' ? 'user' : 'assistant') as 'user' | 'assistant',
                    content: m.transcription || m.content,
                  }));
                // Tone, prompt, forbidden topics and handover rules are set per
                // account; only the vendor connection is shared.
                const reply = await getAIResponse(
                  transcription,
                  { ...aiSettings, ...resolveBehavior(aiSettings, aiOverrides[conv.channelId]) },
                  history,
                );
                simulateAIReply(conv.id, reply);
              }
            } catch {
              setTranscribing(conv.id, msg.id, false);
            }
          })();
        }
      });
    });
  }, [conversations, aiSettings, aiOverrides, updateTranscription, setTranscribing, simulateAIReply]);

  // ESC exits focus mode
  useEffect(() => {
    if (!inboxFocus) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') toggleInboxFocus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inboxFocus, toggleInboxFocus]);

  const editingMsg = editingMessageId && selected
    ? selected.messages.find((m) => m.id === editingMessageId) ?? null
    : null;

  const startEdit = (msg: Conversation['messages'][number]): void => {
    setEditingMessageId(msg.id);
    setDraft(msg.content);
    setInputMode(msg.type === 'note' ? 'note' : 'message');
    requestAnimationFrame(() => {
      const el = composeTextareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  };

  const cancelEdit = (): void => {
    setEditingMessageId(null);
    setDraft('');
  };

  // Cancel edit when switching conversations
  useEffect(() => {
    setEditingMessageId(null);
    setDraft('');
  }, [selectedId]);

  const handleSend = (): void => {
    if (!draft.trim() || !selected) return;
    if (editingMessageId) {
      const trimmed = draft.trim();
      const original = selected.messages.find((m) => m.id === editingMessageId);
      if (original && trimmed !== original.content) {
        editMessage(selected.id, editingMessageId, trimmed);
        showToast(t('تم تعديل الرسالة'), 'success');
      }
      setEditingMessageId(null);
      setDraft('');
      return;
    }
    if (inputMode === 'note') {
      sendMessage(selected.id, draft.trim(), 'note');
      showToast(t('تم حفظ الملاحظة'), 'success');
    } else {
      sendMessage(selected.id, draft.trim(), 'text');
      showToast(t('تم إرسال الرسالة'), 'success');
    }
    setDraft('');
  };

  const closeConversation = async (): Promise<void> => {
    if (!selected || !selectedContact) return;
    // Rating is configured per linked account; accounts without their own
    // settings fall back to the account-wide defaults.
    const convChannel = channels.find((c) => c.id === selected.channelId);
    const ratingPrefs = convChannel?.ratingConfig ?? useSettingsStore.getState().rating;
    const ok = await confirm({
      title: t('إغلاق المحادثة؟'),
      message: ratingPrefs.enabled
        ? t('سيتم وضع علامة "محلولة" على المحادثة وإرسال رابط تقييم للعميل تلقائياً.')
        : t('سيتم وضع علامة "محلولة" على المحادثة. يمكن إعادة فتحها لاحقاً'),
      variant: 'info',
      confirmText: t('تأكيد'),
    });
    if (!ok) return;
    // Same path the auto-close uses, so both closes behave identically.
    closeConversationWithRating(selected.id);
    showToast(t('تم إغلاق المحادثة'), 'success');
  };

  const insertTemplate = (body: string): void => {
    if (!selectedContact) return;
    const filled = body.replace(/{{اسم_العميل}}/g, selectedContact.name)
      .replace(/{{التاريخ}}/g, new Date().toLocaleDateString('ar-OM-u-nu-latn'))
      .replace(/{{رقم_الطلب}}/g, '12345');
    setDraft(filled);
    setShowTemplates(false);
    setTemplateSearch('');
  };

  const handleDownloadConv = (): void => {
    if (!selected || !selectedContact) return;
    downloadCsv(
      `conv-${selectedContact.name}-${new Date().toISOString().slice(0, 10)}.csv`,
      selected.messages.map((m) => ({
        [t('الاتجاه')]: m.direction === 'in' ? t('وارد') : t('صادر'),
        [t('النوع')]: m.type,
        [t('النص')]: staffText(m),
        [t('الوقت')]: new Date(m.timestamp).toLocaleString(locale()),
        [t('مقروء')]: m.read ? t('نعم') : t('لا'),
      }))
    );
    showToast(`تم تحميل ${selected.messages.length} رسالة`, 'success');
    setMenuOpen(false);
  };

  // One attachment button for everything. The kind is the file's own business, not a
  // choice to put to the user before they have even opened the picker — an image still
  // arrives as an image message, it just no longer needs its own icon in the toolbar.
  const handlePickFile = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const file = e.target.files?.[0];
    if (!file || !selected) return;
    const kind: 'image' | 'document' = file.type.startsWith('image/') ? 'image' : 'document';
    sendAttachment(selected.id, kind, file.name);
    showToast(`تم إرفاق: ${file.name}`, 'success');
    e.target.value = '';
  };

  const startRecording = async (): Promise<void> => {
    if (!selected || recording) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast(t('المتصفح لا يدعم التسجيل الصوتي'), 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setRecording({ stream, conversationId: selected.id, note: inputMode === 'note' });
    } catch (err) {
      const name = (err as DOMException)?.name;
      showToast(
        name === 'NotFoundError' || name === 'OverconstrainedError'
          ? t('لا يوجد ميكروفون متصل بالجهاز')
          : name === 'NotReadableError'
            ? t('الميكروفون مستخدم من تطبيق آخر')
            : t('اسمح للمتصفح باستخدام الميكروفون من أيقونة القفل بجانب الرابط، ثم حاول مجدداً'),
        'error'
      );
    }
  };

  const sendRecording = (url: string, seconds: number): void => {
    if (!recording) return;
    const label = `${Math.floor(seconds / 60)}:${(seconds % 60).toString().padStart(2, '0')}`;
    sendAttachment(recording.conversationId, 'voice', label, url, recording.note);
    showToast(recording.note ? t('تم حفظ الملاحظة الصوتية') : t('تم إرسال الرسالة الصوتية'), 'success');
    setRecording(null);
  };

  return (
    <div className="h-full flex gap-2 p-2 bg-bg-light dark:bg-bg-dark overflow-hidden relative">
      {/* Focus mode FAB — bottom-end (left-bottom in RTL), always visible, prominent with glow */}
      <div className="absolute bottom-5 end-5 z-30">
        {/* Pulsing glow halo */}
        <span className="absolute inset-0 rounded-full bg-primary/40 blur-md animate-ping pointer-events-none" />
        <span className="absolute inset-0 rounded-full bg-primary/30 blur-lg pointer-events-none" />
        <button
          onClick={toggleInboxFocus}
          className={cn(
            'relative h-12 w-12 rounded-full flex items-center justify-center transition-all group',
            'bg-gradient-to-br from-primary to-primary-dark text-white',
            'shadow-[0_8px_24px_-4px_rgba(37,99,235,0.5)] hover:shadow-[0_12px_32px_-4px_rgba(37,99,235,0.7)]',
            'ring-2 ring-white/40 dark:ring-white/20',
            'hover:scale-110 active:scale-95',
          )}
          style={{ color: '#fff' }}
          title={inboxFocus ? t('الخروج من وضع التركيز (Esc)') : t('وضع ملء الشاشة')}
          aria-label={inboxFocus ? t('الخروج من وضع التركيز') : t('وضع ملء الشاشة')}
        >
          {inboxFocus ? (
            <Minimize2 className="h-5 w-5" />
          ) : (
            <Maximize2 className="h-5 w-5" />
          )}
          {/* Tooltip label on hover */}
          <span className="absolute end-full me-3 px-2.5 py-1 rounded-md bg-[#111827] text-white text-[11px] font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity">
            {inboxFocus ? t('خروج (Esc)') : t('ملء الشاشة')}
          </span>
        </button>
      </div>
      {/* Hidden file inputs */}
      <input ref={fileInputRef} type="file" className="hidden" accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt" onChange={handlePickFile} />

      {/* Conversations list */}
      <aside
        className={cn(
          'w-full lg:w-[320px] flex-shrink-0 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card flex-col overflow-hidden',
          conversationListCollapsed
            ? 'hidden'
            : showChatMobile
              ? 'hidden lg:flex'
              : 'flex'
        )}
      >
        {/* No title row: the page header already says «المحادثات», and the
            space goes to the tabs and chips below. */}
        <div className="px-3 pt-3 pb-2 space-y-2.5 border-b border-border-light dark:border-border-dark">
          {/* One row, one height (32px): search with filter + sort inside it, then «+» and collapse. */}
          <div className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0 h-8 flex items-center gap-1.5 ps-2.5 pe-1 rounded-[10px] bg-bg-light dark:bg-bg-dark border border-transparent focus-within:border-primary">
              <Search className="h-3.5 w-3.5 flex-shrink-0 text-muted-light dark:text-muted-dark" />
              {/* The box's border shows focus; the global outline would draw a second frame inside it. */}
              <input
                type="text"
                placeholder={t('ابحث عن محادثة...')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="flex-1 min-w-0 h-full bg-transparent text-small focus:outline-none focus-visible:!outline-0"
              />
              <span className="w-px h-4 bg-border-light dark:bg-border-dark flex-shrink-0" />
              <InboxFilterButton
                selectedChannelId={selectedChannelId}
                setSelectedChannelId={(id) => useInboxStore.getState().setSelectedChannelId(id)}
                selectedDepartmentId={selectedDepartmentId}
                setSelectedDepartmentId={(id) => useInboxStore.getState().setSelectedDepartmentId(id)}
                channels={channels}
                departments={departments}
              />
              <InboxSortButton />
            </div>
            <button
              onClick={() => setNewConvOpen(true)}
              className="h-8 w-8 rounded-[10px] bg-primary hover:bg-primary-dark text-white flex items-center justify-center transition-colors flex-shrink-0"
              title={t('بدء محادثة جديدة')}
              aria-label={t('محادثة جديدة')}
              style={{ color: '#fff' }}
            >
              <Plus className="h-4 w-4" strokeWidth={2.4} />
            </button>
            <button
              onClick={toggleConversationList}
              className="hidden lg:flex h-8 w-8 rounded-[10px] border border-border-light dark:border-border-dark hover:bg-bg-light dark:hover:bg-bg-dark items-center justify-center text-muted-light dark:text-muted-dark flex-shrink-0"
              title={t('طيّ القائمة')}
              aria-label={t('طيّ القائمة')}
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>
          <InboxFilters
            view={view}
            setView={(v) => useInboxStore.getState().setView(v)}
            counts={{
              mine: conversations.filter((c) => c.assignedTo === currentUserId).length,
              unassigned: conversations.filter(isWaitingForAgent).length,
              ai: conversations.filter(isWithAi).length,
              mineNew: conversations.filter((c) => c.assignedTo === currentUserId && isNewStatus(c.status)).length,
            }}
            chips={assignedChips}
            toggleChip={(chip) => useInboxStore.getState().toggleAssignedChip(chip)}
          />
        </div>
        <div className="flex-1 overflow-y-auto divide-y divide-border-light dark:divide-border-dark">
          {filtered.length === 0 && (
            <div className="text-center py-12 text-muted-light dark:text-muted-dark">
              <p className="text-body">{t('لا توجد محادثات')}</p>
            </div>
          )}
          {filtered.map((conv) => {
            const contact = contacts.find((c) => c.id === conv.contactId);
            if (!contact) return null;
            const agent = conv.assignedTo ? agents.find((a) => a.id === conv.assignedTo) : null;
            const convChannel = channels.find((c) => c.id === conv.channelId);
            const isSelected = selectedId === conv.id;
            const isConvBookmarked = bookmarkedConvIds.has(conv.id);
            // Over the plan's conversation quota: shown blurred, and opening it
            // raises the limit notice instead.
            const locked = lockedConversationIds.has(conv.id);
            return (
              <button
                key={conv.id}
                onClick={() => {
                  if (locked) {
                    setPlanLimitOpen(true);
                    return;
                  }
                  setSelectedId(conv.id);
                  setShowChatMobile(true);
                }}
                // Not aria-disabled: the row is still actionable, it just
                // explains the lock instead of opening the conversation.
                title={locked ? t('انتهت حدود الباقة') : undefined}
                className={cn(
                  'w-full text-start flex gap-3 p-3 transition-colors hover:bg-bg-light dark:hover:bg-bg-dark',
                  isSelected && 'bg-primary/5',
                  // Children blur so the row itself keeps receiving the click.
                  locked && 'select-none [&>*]:blur-[3px] [&>*]:pointer-events-none'
                )}
              >
                <div className="relative flex-shrink-0">
                  <Avatar name={t(contact.name)} size="md" />
                  {convChannel && (
                    <span className="absolute -bottom-1 -end-1 ring-2 ring-white dark:ring-surface-dark rounded-lg">
                      <ChannelIcon type={convChannel.type} size={10} className="!h-5 !w-5" />
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <p className="text-body font-semibold truncate">{t(contact.name)}</p>
                      {isConvBookmarked && <Star className="h-3 w-3 text-warning fill-warning flex-shrink-0" />}
                      {conv.aiActive && (
                        <span
                          className="inline-flex items-center gap-0.5 px-1.5 h-4 rounded-full bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white text-[9px] font-bold flex-shrink-0"
                          title={t('المساعد الذكي يتعامل مع هذه المحادثة')}
                        >
                          <Bot className="h-2.5 w-2.5" />
                          AI
                        </span>
                      )}
                      {conv.aiHandedOff && !conv.aiActive && (
                        <span
                          className="inline-flex items-center gap-0.5 px-1.5 h-4 rounded-full bg-violet-50 dark:bg-violet-900/30 text-violet-600 dark:text-violet-300 text-[9px] font-bold flex-shrink-0 border border-violet-200 dark:border-violet-700"
                          title={t('تم تحويلها من المساعد الذكي')}
                        >
                          <Bot className="h-2.5 w-2.5" />
                          {t('محوّلة')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span className="text-[10px] text-muted-light dark:text-muted-dark">
                        {timeAgo(conv.lastMessageAt)}
                      </span>
                      {conv.status === 'open' ? (
                        <span className="h-2 w-2 rounded-full bg-primary" title={t('جديدة')} />
                      ) : conv.status === 'in_progress' ? (
                        <span className="h-2 w-2 rounded-full bg-warning" title={t('قيد المعالجة')} />
                      ) : (
                        <span className="h-2 w-2 rounded-full bg-success" title={t('مغلقة')} />
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <p className="text-small text-muted-light dark:text-muted-dark truncate flex-1">{t(conv.lastMessage)}</p>
                    {conv.sessionCount > 1 && (
                      <span className="text-[10px] font-medium text-muted-light dark:text-muted-dark flex items-center gap-0.5 flex-shrink-0" title={`${conv.sessionCount} جلسات`}>
                        <RotateCcw className="h-3 w-3" />{conv.sessionCount}
                      </span>
                    )}
                    {conv.unreadCount > 0 && (
                      <span className="bg-danger text-white text-[10px] font-bold rounded-full h-5 min-w-5 px-1.5 flex items-center justify-center flex-shrink-0">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Chat area */}
      <section
        className={cn(
          'flex-1 flex flex-col min-w-0 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card overflow-hidden',
          !showChatMobile && 'hidden lg:flex'
        )}
      >
        {selectedLocked ? (
          <div className="flex-1 flex items-center justify-center p-6 text-center">
            <div className="max-w-sm">
              <div className="h-16 w-16 mx-auto rounded-full bg-warning/10 flex items-center justify-center text-warning mb-4">
                <Lock className="h-7 w-7" />
              </div>
              <p className="text-h3 font-semibold">{t('هذه المحادثة محجوبة')}</p>
              <p className="text-body text-muted-light dark:text-muted-dark mt-1">
                انتهت حدود باقتك لهذا الشهر. المحادثة محفوظة ولن تضيع، وتُعرض
                كاملةً فور التجديد أو ترقية الباقة.
              </p>
              <button
                onClick={() => navigate('/billing')}
                className="mt-4 h-10 px-5 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium inline-flex items-center gap-2"
              >
                {t('الانتقال للباقات')}
              </button>
            </div>
          </div>
        ) : !selected || !selectedContact ? (
          <div className="flex-1 flex items-center justify-center p-6 text-center">
            <div>
              <div className="h-16 w-16 mx-auto rounded-full bg-primary/10 flex items-center justify-center text-primary mb-4">
                <Search className="h-7 w-7" />
              </div>
              <p className="text-h3 font-semibold">{t('اختر محادثة للبدء')}</p>
              <p className="text-body text-muted-light dark:text-muted-dark mt-1">
                {t('ابحث في القائمة على اليمين أو ابدأ محادثة جديدة')}
              </p>
              <button
                onClick={() => setNewConvOpen(true)}
                className="mt-4 h-10 px-5 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium inline-flex items-center gap-2"
              >
                <MessageSquarePlus className="h-4 w-4" />
                {t('محادثة جديدة')}
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Chat topbar */}
            <div className="h-[56px] flex items-center px-4 gap-3 border-b border-border-light dark:border-border-dark flex-shrink-0 bg-white dark:bg-surface-dark">
              {/* Mobile back */}
              <button
                onClick={() => setShowChatMobile(false)}
                className="lg:hidden text-muted-light dark:text-muted-dark p-1.5"
                aria-label={t('رجوع')}
              >
                <ArrowRight className="h-5 w-5" />
              </button>

              {/* Conversation list toggle (visible when collapsed) */}
              {conversationListCollapsed && (
                <button
                  onClick={toggleConversationList}
                  className="h-8 w-8 rounded-full hover:bg-bg-light dark:hover:bg-bg-dark hidden lg:flex items-center justify-center text-muted-light dark:text-muted-dark"
                  title={t('إظهار قائمة المحادثات')}
                  aria-label={t('إظهار قائمة المحادثات')}
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
              )}

              {/* Avatar + name + channel — click opens details if collapsed */}
              <button
                className="flex items-center gap-3 min-w-0 flex-shrink hover:opacity-80 transition-opacity"
                onClick={() => { if (detailsCollapsed) toggleDetails(); }}
              >
                <Avatar name={t(selectedContact.name)} size="sm" />
                <div className="min-w-0 text-start">
                  <p className="text-body font-bold truncate">{t(selectedContact.name)}</p>
                  {(() => {
                    const ch = channels.find((c) => c.id === selected.channelId);
                    return ch ? (
                      <div className="flex items-center gap-1 text-[11px] text-muted-light dark:text-muted-dark -mt-0.5">
                        <ChannelIcon type={ch.type} size={10} className="!h-3.5 !w-3.5" />
                        <span>{t(ch.name)}</span>
                        <span className="opacity-60">·</span>
                        <span className="opacity-60" dir="ltr">{ch.identifier}</span>
                      </div>
                    ) : null;
                  })()}
                </div>
              </button>

              {/* Spacer */}
              <div className="flex-1" />

              {/* Call button */}
              {selectedContact.phone && (
                <button
                  onClick={() => (callContact ? callContact(selectedContact.phone) : setCallModalOpen(true))}
                  className="h-8 w-8 rounded-full hover:bg-green-50 dark:hover:bg-green-900/20 flex items-center justify-center text-green-600 dark:text-green-400 transition-colors"
                  title={t('اتصال صوتي')}
                  aria-label={t('اتصال صوتي')}
                >
                  <Phone className="h-3.5 w-3.5" />
                </button>
              )}

              {/* Status pill */}
              <StatusDropdown
                status={selected.status}
                onChange={(s) => {
                  if (s === 'closed' && selected.status !== 'closed') {
                    closeConversation();
                    return;
                  }
                  if (s === 'open' && selected.status === 'closed') {
                    reopenConversation(selected.id);
                  } else {
                    setStatus(selected.id, s);
                  }
                  showToast(t('تم تحديث الحالة'), 'success');
                }}
              />

              {/* Details toggle — only show when details panel is collapsed */}
              {detailsCollapsed && (
                <button
                  onClick={toggleDetails}
                  className="h-8 w-8 rounded-full hover:bg-bg-light dark:hover:bg-bg-dark hidden xl:flex items-center justify-center text-muted-light dark:text-muted-dark"
                  title={t('إظهار التفاصيل')}
                  aria-label={t('إظهار لوحة التفاصيل')}
                >
                  <PanelRightOpen className="h-4 w-4" />
                </button>
              )}


              {/* More menu */}
              <div className="relative">
                <button
                  onClick={() => setMenuOpen((v) => !v)}
                  className="h-8 w-8 rounded-full hover:bg-bg-light dark:hover:bg-bg-dark flex items-center justify-center text-muted-light dark:text-muted-dark"
                  aria-label={t('المزيد')}
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
                {menuOpen && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                    <div className="absolute end-0 mt-1 w-56 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover py-1.5 z-20">
                      <MenuItem icon={<UserCog className="h-4 w-4" />} label={t('تحويل لموظف آخر')} onClick={() => { setTransferOpen(true); setMenuOpen(false); }} />
                      <MenuItem icon={<Star className={cn('h-4 w-4', isBookmarked && 'fill-warning text-warning')} />} label={isBookmarked ? t('إلغاء التمييز') : t('تمييز بنجمة')} onClick={() => { toggleBookmark(selected.id); showToast(isBookmarked ? t('تم إلغاء التمييز') : t('تم التمييز بنجمة'), 'success'); setMenuOpen(false); }} />
                      <MenuItem icon={<MessageSquarePlus className="h-4 w-4" />} label={t('محادثة جديدة')} onClick={() => { setNewConvOpen(true); setMenuOpen(false); }} />
                      <div className="h-px bg-border-light dark:bg-border-dark my-1" />
                      <MenuItem icon={<Download className="h-4 w-4" />} label={t('تحميل المحادثة (CSV)')} onClick={handleDownloadConv} />
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Messages + session index rail */}
            <div className="relative flex-1 flex min-h-0 bg-white dark:bg-surface-dark">
            <div
              ref={messagesScrollRef}
              onScroll={handleThreadScroll}
              className="relative flex-1 overflow-y-auto px-6 py-6 chat-scroll"
            >
              {selected.messages.map((m, i) => {
                const showDate =
                  i === 0 ||
                  new Date(selected.messages[i - 1].timestamp).toDateString() !==
                    new Date(m.timestamp).toDateString();
                const today = new Date().toDateString();
                const msgDate = new Date(m.timestamp).toDateString();
                const dateLabel = msgDate === today
                  ? t('اليوم')
                  : new Date(m.timestamp).toLocaleDateString('ar-OM-u-nu-latn', { day: 'numeric', month: 'long' });
                const agentForMsg = m.direction === 'out' ? (agents.find((a) => a.id === (selected.assignedTo ?? currentUserId))?.name ?? t('الوكيل')) : '';
                const cycleStart = sessionStarts.get(m.id);
                return (
                  <div key={m.id} data-msg-id={m.id}>
                    {cycleStart ? (
                      // Carries the date itself, so it replaces the plain date chip rather than stacking with it.
                      <div className="flex items-center gap-3 my-7">
                        <span className="flex-1 h-px bg-primary/25" />
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-primary/30 bg-primary/10 text-[11px] font-bold text-primary whitespace-nowrap">
                          <RotateCcw className="h-3.5 w-3.5" />
                          الدورة {cycleStart.index} · إعادة فتح · {dateLabel}
                          {cycleStart.inferred && t(' (تقديري)')}
                          {cycleStart.inferred && (
                            <InfoTip>{t('لم يُسجَّل وقت الإغلاق، فقدّرنا بداية الدورة من انقطاع أكثر من 24 ساعة بين الرسائل.')}</InfoTip>
                          )}
                        </span>
                        <span className="flex-1 h-px bg-primary/25" />
                      </div>
                    ) : showDate && (
                      <div className="text-center my-4">
                        <span className="inline-block text-[11px] px-3 py-1 rounded-full bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark">
                          {dateLabel}
                        </span>
                      </div>
                    )}
                    {ratingTokenOf(m) ? (
                      <RatingRequestCard token={ratingTokenOf(m)!} timestamp={m.timestamp} />
                    ) : (
                      <MessageBubble msg={m} contactName={t(selectedContact.name)} agentName={agentForMsg} onEdit={startEdit} isEditing={editingMessageId === m.id} />
                    )}
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
            <SessionRail sessions={sessions} activeIndex={activeSession} onJump={jumpToSession} />
            </div>

            {/* Input area */}
            {selected.status === 'closed' ? (
              <div className="border-t border-border-light dark:border-border-dark flex-shrink-0 bg-bg-light dark:bg-bg-dark">
                <div className="flex items-center justify-between px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-full bg-success/15 flex items-center justify-center">
                      <Lock className="h-4.5 w-4.5 text-success" />
                    </div>
                    <div>
                      <p className="text-body font-semibold">{t('تم إغلاق المحادثة')}</p>
                      <p className="text-small text-muted-light dark:text-muted-dark">{t('لا يمكن إرسال رسائل جديدة حتى يتم إعادة فتحها')}</p>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      const ok = await confirm({
                        title: t('إعادة فتح المحادثة؟'),
                        message: t('سيتم إعادة فتح المحادثة وستتمكن من إرسال واستقبال رسائل جديدة.'),
                        confirmText: t('إعادة فتح'),
                      });
                      if (ok) { reopenConversation(selected.id); showToast(t('تم إعادة فتح المحادثة'), 'success'); }
                    }}
                    className="h-9 px-4 rounded-full border border-primary text-primary text-small font-medium hover:bg-primary hover:text-white transition-colors flex items-center gap-2"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    {t('إعادة فتح')}
                  </button>
                </div>
              </div>
            ) : (
            <div
              className={cn(
                'border-t border-border-light dark:border-border-dark flex-shrink-0',
                inputMode === 'note' ? 'bg-warning/5' : 'bg-white dark:bg-surface-dark'
              )}
            >
              {editingMessageId && (
                <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-primary/5 dark:bg-primary/10 border border-primary/20 flex items-center gap-2">
                  <Edit2 className="h-3.5 w-3.5 text-primary flex-shrink-0" />
                  <span className="text-small font-medium">{t('تعديل الرسالة')}</span>
                  <InfoTip>{t('يتغيّر النص عندك فقط، ويبقى العميل يرى الرسالة الأصلية.')}</InfoTip>
                  <button
                    type="button"
                    onClick={cancelEdit}
                    title={t('إلغاء التعديل')}
                    className="ms-auto p-1 rounded-full text-muted-light dark:text-muted-dark hover:bg-current/10 hover:text-current transition-colors"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              {composerIsWhatsApp && selected && <ChatTemplatePanel conversation={selected} />}

              {showTemplates && (() => {
                const q = templateSearch.trim().toLowerCase();
                const filteredTemplates = q
                  ? templates.filter((t) => t.name.toLowerCase().includes(q) || t.body.toLowerCase().includes(q))
                  : templates;
                return (
                  <div className="mx-3 mt-3 p-2 rounded-card bg-bg-light dark:bg-bg-dark">
                    <div className="flex items-center justify-between mb-2 px-1">
                      <p className="text-small font-semibold">الردود السريعة ({filteredTemplates.length})</p>
                      <button onClick={() => { setShowTemplates(false); setTemplateSearch(''); }} className="text-muted-light dark:text-muted-dark p-1">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="relative mb-2">
                      <Search className="h-3.5 w-3.5 absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-light dark:text-muted-dark" />
                      <input
                        autoFocus
                        type="text"
                        value={templateSearch}
                        onChange={(e) => setTemplateSearch(e.target.value)}
                        placeholder={t('ابحث في الردود السريعة...')}
                        className="w-full h-8 ps-3 pe-8 rounded-lg bg-white dark:bg-surface-dark border border-transparent text-small focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div className="space-y-1 max-h-52 overflow-y-auto">
                      {filteredTemplates.length === 0 ? (
                        <p className="text-center text-small text-muted-light dark:text-muted-dark py-4">{t('لا توجد ردود مطابقة')}</p>
                      ) : (
                        filteredTemplates.map((t) => (
                          <button
                            key={t.id}
                            onClick={() => insertTemplate(t.body)}
                            className="w-full text-start p-2 rounded-lg hover:bg-white dark:hover:bg-surface-dark text-small"
                          >
                            <p className="font-medium">{t.name}</p>
                            <p className="text-muted-light dark:text-muted-dark text-[11px] truncate">{t.body}</p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                );
              })()}

              {recording ? (
                <VoiceRecorder
                  stream={recording.stream}
                  note={recording.note}
                  onSend={sendRecording}
                  onCancel={() => setRecording(null)}
                />
              ) : (
              <>
              {/* Textarea — one row at rest, grown to fit as you type */}
              <div className="px-4 pt-2.5">
                <textarea
                  ref={composeTextareaRef}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSend();
                    } else if (e.key === 'Escape' && editingMessageId) {
                      e.preventDefault();
                      cancelEdit();
                    }
                  }}
                  placeholder={inputMode === 'note' ? t('اكتب ملاحظة داخلية...') : t('اكتب ردك هنا...')}
                  rows={1}
                  style={{ maxHeight: COMPOSER_MAX_HEIGHT }}
                  className="w-full resize-none bg-transparent border-0 text-body focus:outline-none placeholder:text-muted-light dark:placeholder:text-muted-dark overflow-y-auto"
                />
              </div>

              {/* Bottom toolbar */}
              <div className="flex items-center justify-between px-3 py-2 relative">
                <div className="flex items-center gap-0.5 relative">
                  {/* Message vs note. Folded in here rather than given a row of its
                      own: it was 43px of height for two words, and the note tint
                      already colours the whole composer when it is active. */}
                  <div className="flex items-center p-0.5 rounded-full bg-bg-light dark:bg-bg-dark me-1.5">
                    <ModeBtn
                      active={inputMode === 'message'}
                      disabled={editingMsg?.type === 'note'}
                      activeClass="bg-primary text-white"
                      icon={<MessageSquare className="h-3.5 w-3.5" />}
                      label={t('رسالة')}
                      onClick={() => !editingMessageId && setInputMode('message')}
                    />
                    <ModeBtn
                      active={inputMode === 'note'}
                      disabled={editingMsg?.type === 'text'}
                      activeClass="bg-warning text-white"
                      icon={<StickyNote className="h-3.5 w-3.5" />}
                      label={t('ملاحظة')}
                      onClick={() => !editingMessageId && setInputMode('note')}
                    />
                  </div>
                  <InfoTip className="me-1.5 -ms-0.5">{t('الملاحظة داخلية لفريقك فقط، ولا تصل للعميل.')}</InfoTip>
                  {/* Zap, not Sparkles: every other Sparkles on this page means the AI
                      assistant, so quick replies read as an AI button. */}
                  <ToolBtn
                    icon={<Zap className="h-[18px] w-[18px]" />}
                    label={t('الردود السريعة')}
                    onClick={() => setShowTemplates((v) => !v)}
                  />
                  {composerIsWhatsApp && (
                    <ToolBtn
                      icon={<FlaskConical className="h-[18px] w-[18px]" />}
                      label={t('محاكاة رد العميل')}
                      onClick={() => selected && openChatTemplateSimulator(selected.id)}
                    />
                  )}
                  <ToolBtn
                    icon={<Smile className="h-[18px] w-[18px]" />}
                    label={t('رمز تعبيري')}
                    onClick={() => setShowEmoji((v) => !v)}
                  />
                  {/* Images go through here too — the picker accepts them, so a second
                      icon only asked the user to classify the file before choosing it. */}
                  <ToolBtn
                    icon={<Paperclip className="h-[18px] w-[18px]" />}
                    label={t('إرفاق صورة أو ملف')}
                    onClick={() => fileInputRef.current?.click()}
                  />
                  <ToolBtn
                    icon={<Mic className="h-[18px] w-[18px]" />}
                    label={t('تسجيل صوتي')}
                    onClick={startRecording}
                  />
                  {showEmoji && (
                    <EmojiPicker
                      onPick={(emoji) => { setDraft((d) => d + emoji); }}
                      onClose={() => setShowEmoji(false)}
                      align="start"
                    />
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {editingMessageId && (
                    <button
                      onClick={cancelEdit}
                      className="h-10 px-4 rounded-full text-small font-medium border border-border-light dark:border-border-dark text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark hover:text-current transition-colors"
                    >
                      {t('إلغاء')}
                    </button>
                  )}
                  <button
                    onClick={handleSend}
                    disabled={!draft.trim()}
                    className={cn(
                      'h-10 px-5 rounded-full text-small font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-white',
                      inputMode === 'note' ? 'bg-warning hover:opacity-90' : 'bg-primary hover:bg-primary-dark'
                    )}
                    style={{ color: '#fff' }}
                  >
                    {editingMessageId ? t('حفظ') : inputMode === 'note' ? t('حفظ') : t('إرسال')}
                    {!editingMessageId && <ArrowRight className="h-4 w-4 rotate-180" />}
                  </button>
                </div>
              </div>
              </>
              )}
            </div>
            )}
          </>
        )}
      </section>

      {/* Details panel — hidden while locked: it carries the contact's phone number. */}
      {selected && selectedContact && !selectedLocked && <DetailsPanel conversation={selected} />}

      {/* Transfer modal */}
      {selected && (
        <TransferModal
          open={transferOpen}
          onClose={() => setTransferOpen(false)}
          conversation={selected}
        />
      )}

      {/* Call modal */}
      {selected && selectedContact && (() => {
        const ch = channels.find((c) => c.id === selected.channelId);
        return (
          <Modal open={callModalOpen} onClose={() => { if (callState !== 'idle') endCall(); else setCallModalOpen(false); }} title={t('اتصال صوتي')} size="sm">
            <div className="flex flex-col items-center gap-5 py-3">
              <div className="relative">
                {callState !== 'idle' && (
                  <>
                    <span className="absolute inset-0 rounded-full border-2 border-primary animate-ping opacity-40" />
                    <span className="absolute -inset-1.5 rounded-full border-2 border-primary/30 animate-pulse" />
                    {callState === 'connected' && <span className="absolute -inset-3 rounded-full border border-primary/15 animate-pulse" style={{ animationDelay: '0.5s' }} />}
                  </>
                )}
                {callState === 'idle' && <span className="absolute -inset-1.5 rounded-full border-2 border-primary/20 animate-pulse" />}
                <Avatar name={t(selectedContact.name)} size="lg" />
              </div>
              <div className="text-center">
                <p className="text-h2 font-bold">{t(selectedContact.name)}</p>
                {selectedContact.phone && (
                  <p className="text-body text-muted-light dark:text-muted-dark mt-1" dir="ltr">{formatPhone(selectedContact.phone)}</p>
                )}
                {callState === 'calling' && (
                  <p className="text-body text-primary mt-2 animate-pulse font-medium">{t('جاري الاتصال...')}</p>
                )}
                {callState === 'connected' && (
                  <p className="text-body text-success mt-2 font-medium">{formatCallTime(callTimer)}</p>
                )}
              </div>
              {ch && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-btn bg-bg-light dark:bg-bg-dark">
                  <ChannelIcon type={ch.type} size={18} />
                  <div className="flex flex-col text-start">
                    <span className="text-small font-medium leading-tight">{t(ch.name)}</span>
                    <span className="text-small text-muted-light dark:text-muted-dark leading-tight" dir="ltr">{ch.identifier}</span>
                  </div>
                  <span className="h-2 w-2 rounded-full bg-success mr-auto" />
                </div>
              )}
            </div>
            <div className="flex gap-3 mt-5">
              {callState === 'idle' ? (
                <>
                  <button
                    onClick={() => setCallState('calling')}
                    className="flex-1 flex items-center justify-center gap-2 h-10 px-4 bg-primary hover:bg-primary-dark text-white font-medium rounded-btn transition-colors"
                  >
                    <Phone className="h-4 w-4" />
                    {t('ابدأ الاتصال')}
                  </button>
                  <button
                    onClick={() => setCallModalOpen(false)}
                    className="h-10 px-5 border border-border-light dark:border-border-dark rounded-btn hover:bg-bg-light dark:hover:bg-bg-dark transition-colors text-body font-medium"
                  >
                    {t('إلغاء')}
                  </button>
                </>
              ) : (
                <button
                  onClick={endCall}
                  className="flex-1 flex items-center justify-center gap-2 h-10 px-4 bg-danger hover:bg-red-600 text-white font-medium rounded-btn transition-colors"
                >
                  <PhoneOff className="h-4 w-4" />
                  {t('إنهاء الاتصال')}
                </button>
              )}
            </div>
          </Modal>
        );
      })()}

      {/* New conv modal */}
      <NewConversationModal open={newConvOpen} onClose={() => setNewConvOpen(false)} preselectedContact={selectedContact} />

      <PlanLimitModal open={planLimitOpen} onClose={() => setPlanLimitOpen(false)} />
    </div>
  );
}

function AgentSearchSelect({
  agents,
  departments,
  value,
  onChange,
}: {
  agents: { id: string; name: string; email: string; status: 'online' | 'busy' | 'offline'; departments: string[] }[];
  departments: { id: string; name: string }[];
  value: string;
  onChange: (id: string) => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const triggerRef = useRef<HTMLButtonElement>(null);
  const selected = agents.find((a) => a.id === value);
  const filtered = agents.filter((a) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return a.name.toLowerCase().includes(q) || a.email.toLowerCase().includes(q);
  });
  const statusLabel: Record<string, { label: string; cls: string }> = {
    online: { label: t('متاح'), cls: 'text-success' },
    busy: { label: t('مشغول'), cls: 'text-warning' },
    offline: { label: t('غير متصل'), cls: 'text-muted-light dark:text-muted-dark' },
  };

  const getDropdownStyle = (): React.CSSProperties => {
    if (!triggerRef.current) return {};
    const rect = triggerRef.current.getBoundingClientRect();
    return { position: 'fixed', top: rect.bottom + 4, left: rect.left, width: rect.width };
  };

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'w-full h-11 px-3 rounded-input bg-bg-light dark:bg-bg-dark border text-start flex items-center gap-2.5 transition-colors',
          open ? 'border-primary ring-2 ring-primary/10' : 'border-transparent hover:border-border-light dark:hover:border-border-dark',
        )}
      >
        {selected ? (
          <>
            <Avatar name={selected.name} size="xs" status={selected.status} />
            <div className="flex-1 min-w-0">
              <p className="text-small font-semibold truncate">{selected.name}</p>
              <p className="text-[10px] text-muted-light dark:text-muted-dark truncate">
                {departments.find((d) => selected.departments.includes(d.id))?.name ?? selected.email}
              </p>
            </div>
            <span className={cn('text-[10px] font-medium', statusLabel[selected.status].cls)}>{statusLabel[selected.status].label}</span>
          </>
        ) : (
          <span className="text-small text-muted-light dark:text-muted-dark flex-1">{t('اختر موظفاً...')}</span>
        )}
        <ChevronDown className={cn('h-4 w-4 text-muted-light dark:text-muted-dark transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => { setOpen(false); setQuery(''); }} />
          <div style={getDropdownStyle()} className="z-[61] bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover py-1.5">
            <div className="px-2 pb-1.5">
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('ابحث بالاسم أو البريد...')}
                className="w-full h-9 ps-3 pe-3 rounded-lg bg-bg-light dark:bg-bg-dark border border-transparent text-small focus:outline-none focus:border-primary"
              />
            </div>
            <div className="max-h-60 overflow-y-auto">
              {filtered.length === 0 ? (
                <p className="px-3 py-4 text-small text-muted-light dark:text-muted-dark text-center">{t('لا نتائج')}</p>
              ) : (
                filtered.map((a) => {
                  const dept = departments.find((d) => a.departments.includes(d.id));
                  const selectedRow = value === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => { onChange(a.id); setOpen(false); setQuery(''); }}
                      className={cn(
                        'w-full flex items-center gap-2.5 px-3 py-2 text-start transition-colors',
                        selectedRow ? 'bg-primary/5' : 'hover:bg-bg-light dark:hover:bg-bg-dark',
                      )}
                    >
                      <Avatar name={a.name} size="xs" status={a.status} />
                      <div className="flex-1 min-w-0">
                        <p className="text-small font-semibold truncate">{a.name}</p>
                        <p className="text-[10px] text-muted-light dark:text-muted-dark truncate">{dept?.name ?? a.email}</p>
                      </div>
                      <span className={cn('text-[10px] font-medium', statusLabel[a.status].cls)}>{statusLabel[a.status].label}</span>
                      {selectedRow && <Check className="h-3.5 w-3.5 text-primary flex-shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function TransferModal({ open, onClose, conversation }: { open: boolean; onClose: () => void; conversation: Conversation }): JSX.Element {
  const agents = useDataStore((s) => s.agents);
  const departments = useDataStore((s) => s.departments);
  const channels = useDataStore((s) => s.channels);
  const assign = useDataStore((s) => s.assignConversation);
  const sendMessage = useDataStore((s) => s.sendMessage);
  const showToast = useUIStore((s) => s.showToast);
  const [target, setTarget] = useState(conversation.assignedTo ?? '');
  const [note, setNote] = useState('');

  // Eligible agents = those who have access to this channel
  const channel = channels.find((c) => c.id === conversation.channelId);
  const eligibleAgents = channel
    ? agents.filter((a) => a.channels.includes(channel.id))
    : agents;

  const submit = (): void => {
    if (!target) {
      showToast(t('اختر موظفاً'), 'error');
      return;
    }
    assign(conversation.id, target);
    // Left in the thread as an internal note, where the new agent will read it.
    if (note.trim()) sendMessage(conversation.id, `${t('ملاحظة التحويل:')} ${note.trim()}`, 'note');
    const agent = agents.find((a) => a.id === target);
    showToast(`${t('تم تحويل المحادثة إلى')} ${t(agent?.name ?? '')}`, 'success');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('تحويل المحادثة')}
      size="md"
      footer={
        <>
          <button onClick={onClose} className="h-10 px-5 rounded-full border border-border-light dark:border-border-dark text-small font-medium hover:bg-bg-light dark:hover:bg-bg-dark">{t('إلغاء')}</button>
          <button onClick={submit} className="h-10 px-5 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium">{t('تحويل')}</button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="space-y-1.5">
          <label className="text-small font-medium text-muted-light dark:text-muted-dark">{t('حوّل إلى')}</label>
          <AgentSearchSelect
            agents={eligibleAgents}
            departments={departments}
            value={target}
            onChange={setTarget}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-small font-medium text-muted-light dark:text-muted-dark">{t('ملاحظة داخلية (اختياري)')}</label>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder={t('السبب أو تفاصيل للموظف...')}
            className="w-full px-3 py-2 rounded-input bg-bg-light dark:bg-bg-dark border border-transparent text-body focus:outline-none focus:border-primary"
          />
        </div>
      </div>
    </Modal>
  );
}

function NewConversationModal({ open, onClose, preselectedContact }: { open: boolean; onClose: () => void; preselectedContact?: Contact | null }): JSX.Element {
  const contacts = useDataStore((s) => s.contacts);
  const channels = useDataStore((s) => s.channels);
  const departments = useDataStore((s) => s.departments);
  const agents = useDataStore((s) => s.agents);
  const templates = useDataStore((s) => s.templates);
  const addContact = useDataStore((s) => s.addContact);
  const addConversation = useDataStore((s) => s.addConversation);
  const setSelectedId = useInboxStore((s) => s.setSelectedId);
  const showToast = useUIStore((s) => s.showToast);

  const connectedChannels = channels.filter((c) => c.status === 'connected');

  // Form state
  const [channelId, setChannelId] = useState<string>(connectedChannels[0]?.id ?? '');
  const [channelDropdownOpen, setChannelDropdownOpen] = useState(false);
  const [contactMode, setContactMode] = useState<'existing' | 'new'>('existing');
  const [existingContactId, setExistingContactId] = useState<string | null>(null);
  const [contactSearch, setContactSearch] = useState('');
  const [contactDropdownOpen, setContactDropdownOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [phoneCode, setPhoneCode] = useState('+972');
  const [departmentId, setDepartmentId] = useState<string>('');
  const [agentId, setAgentId] = useState<string>('');
  const [templateId, setTemplateId] = useState<string>('');
  const [message, setMessage] = useState('');

  const channel = channels.find((c) => c.id === channelId) ?? null;
  const existingContact = existingContactId ? contacts.find((c) => c.id === existingContactId) : null;
  const requiresTemplate = channel?.type === 'whatsapp';
  const template = templateId ? templates.find((t) => t.id === templateId) : null;

  // Filtered contacts for search
  const filteredContacts = contacts.filter((c) =>
    !contactSearch ||
    c.name.includes(contactSearch) ||
    c.phone.includes(contactSearch)
  ).slice(0, 8);

  // Reset state when modal opens
  useEffect(() => {
    if (!open) return;
    setChannelId(connectedChannels[0]?.id ?? '');
    setContactMode(preselectedContact ? 'existing' : 'existing');
    setExistingContactId(preselectedContact?.id ?? null);
    setContactSearch('');
    setContactDropdownOpen(false);
    setNewName('');
    setNewPhone('');
    setPhoneCode('+972');
    setDepartmentId('');
    setAgentId('');
    setTemplateId('');
    setMessage('');
  }, [open]);

  // Compute the message preview from template + contact name
  const contactName = contactMode === 'existing'
    ? existingContact?.name ?? ''
    : newName;
  const previewMessage = useMemo(() => {
    if (template) {
      return template.body
        .replace(/{{اسم_العميل}}/g, contactName || t('[اسم العميل]'))
        .replace(/{{التاريخ}}/g, new Date().toLocaleDateString('ar-OM-u-nu-latn'));
    }
    return message;
  }, [template, message, contactName]);

  // Sync message editable text whenever template changes
  useEffect(() => {
    if (template) {
      setMessage(previewMessage);
    }
  }, [templateId]);

  const validate = (): string | null => {
    if (!channelId) return t('اختر القناة المُرسلة');
    if (contactMode === 'existing' && !existingContactId) return t('اختر العميل');
    if (contactMode === 'new' && (!newName.trim() || !newPhone.trim())) return t('املأ اسم العميل والرقم');
    if (!previewMessage.trim()) return t('الرسالة فارغة');
    return null;
  };

  const submit = (): void => {
    const err = validate();
    if (err) { showToast(err, 'error'); return; }

    // Resolve or create the contact
    let contactId: string;
    let targetName: string;
    if (contactMode === 'existing' && existingContact) {
      contactId = existingContact.id;
      targetName = existingContact.name;
    } else {
      // Create new contact
      const fullPhone = phoneCode + newPhone.trim().replace(/^0+/, '');
      addContact({
        name: newName.trim(),
        phone: fullPhone,
        type: 'lead',
        notes: '',
        channels: channel?.type === 'whatsapp' ? ['whatsapp'] : undefined,
      });
      // After addContact, the new contact is at index 0 of contacts (prepended).
      // We pass the trimmed values into addConversation by reading freshly via store.
      const freshContacts = useDataStore.getState().contacts;
      contactId = freshContacts[0]?.id ?? '';
      targetName = newName.trim();
    }

    // Create the conversation with initial message
    const convId = addConversation({
      contactId,
      channelId,
      initialMessage: previewMessage.trim(),
      // «غير مُسند» means nobody, and «AI Agent» hands it to the AI — neither falls back to you.
      assignedTo: agentId && agentId !== '__ai__' ? agentId : null,
      aiActive: agentId === '__ai__',
      departmentId: departmentId || null,
    });

    // Switch to the new conversation
    setSelectedId(convId);

    showToast(`تم بدء المحادثة مع ${targetName} عبر ${channel?.name}`, 'success');
    onClose();
  };

  // Filtered agents: only those who have access to the selected channel
  const eligibleAgents = channelId
    ? agents.filter((a) => a.channels.includes(channelId))
    : agents;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={t('بدء محادثة جديدة')}
      side="start"
      width="w-[480px]"
    >
      <div className="space-y-5 pb-20">
        {/* Channel */}
        <Field label={t('القناة المرسلة')} required>
          {connectedChannels.length === 0 ? (
            <div className="p-3 rounded-lg bg-warning/10 text-warning text-small">
              {t('لا توجد قنوات متصلة. اذهب إلى صفحة القنوات لربط حساب.')}
            </div>
          ) : (
            <div className="relative">
              <button
                type="button"
                onClick={() => setChannelDropdownOpen((v) => !v)}
                className={cn(
                  'w-full h-10 ps-3 pe-9 rounded-lg bg-bg-light dark:bg-bg-dark border text-body flex items-center gap-2.5 text-start transition-colors',
                  channelDropdownOpen ? 'border-primary ring-2 ring-primary/20' : 'border-transparent'
                )}
              >
                {(() => {
                  const sel = connectedChannels.find((c) => c.id === channelId);
                  if (!sel) return <span className="text-muted-light dark:text-muted-dark">{t('اختر القناة')}</span>;
                  return (
                    <>
                      <ChannelIcon type={sel.type} size={10} className="!h-5 !w-5" />
                      <span className="truncate">{t(sel.name)}</span>
                      <span className="text-[11px] text-muted-light dark:text-muted-dark font-mono">{sel.identifier}</span>
                    </>
                  );
                })()}
                <ChevronDown className={cn('h-4 w-4 text-muted-light dark:text-muted-dark absolute end-3 top-1/2 -translate-y-1/2 transition-transform', channelDropdownOpen && 'rotate-180')} />
              </button>
              {channelDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setChannelDropdownOpen(false)} />
                  <div className="absolute top-full inset-x-0 mt-1 z-50 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-xl py-1 max-h-52 overflow-y-auto">
                    {connectedChannels.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => { setChannelId(c.id); setChannelDropdownOpen(false); }}
                        className={cn(
                          'flex items-center gap-2.5 w-full px-3 py-2.5 text-small hover:bg-primary/10 transition-colors',
                          channelId === c.id && 'bg-primary/10 text-primary font-semibold'
                        )}
                      >
                        <ChannelIcon type={c.type} size={10} className="!h-5 !w-5" />
                        <span className="flex-1 text-start truncate">{c.name}</span>
                        <span className="font-mono text-[11px] text-muted-light dark:text-muted-dark">{c.identifier}</span>
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </Field>

        {/* Contact */}
        <Field
          label={t('العميل')}
          required
          action={contactMode === 'existing' ? (
            <button
              type="button"
              onClick={() => setContactMode('new')}
              className="text-small font-medium text-primary hover:underline flex items-center gap-1"
            >
              <Plus className="h-3.5 w-3.5" /> {t('عميل جديد')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setContactMode('existing')}
              className="text-small font-medium text-primary hover:underline"
            >
              {t('← اختر من القائمة')}
            </button>
          )}
        >
          {contactMode === 'existing' ? (
            <div className="relative">
              <button
                type="button"
                onClick={() => setContactDropdownOpen((v) => !v)}
                className={cn(
                  'w-full h-10 ps-3 pe-3 rounded-lg bg-bg-light dark:bg-bg-dark border text-body focus:outline-none flex items-center justify-between gap-2',
                  contactDropdownOpen ? 'border-primary' : 'border-transparent hover:border-border-light dark:hover:border-border-dark'
                )}
              >
                {existingContact ? (
                  <span className="flex items-center gap-2 flex-1 min-w-0">
                    <Avatar name={t(existingContact.name)} size="xs" />
                    <span className="font-medium truncate">{t(existingContact.name)}</span>
                    <span className="text-[11px] text-muted-light dark:text-muted-dark font-mono" dir="ltr">{formatPhone(existingContact.phone)}</span>
                  </span>
                ) : (
                  <span className="text-muted-light dark:text-muted-dark">{t('اختر عميل...')}</span>
                )}
                <ChevronDown className={cn('h-4 w-4 text-muted-light dark:text-muted-dark transition-transform flex-shrink-0', contactDropdownOpen && 'rotate-180')} />
              </button>
              {contactDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setContactDropdownOpen(false)} />
                  <div className="absolute top-full mt-1 inset-x-0 z-20 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-lg shadow-card-hover overflow-hidden">
                    <div className="relative border-b border-border-light dark:border-border-dark">
                      <Search className="h-4 w-4 absolute end-3 top-1/2 -translate-y-1/2 text-muted-light dark:text-muted-dark" />
                      <input
                        type="text"
                        placeholder={t('ابحث بالاسم أو الرقم...')}
                        value={contactSearch}
                        onChange={(e) => setContactSearch(e.target.value)}
                        autoFocus
                        className="w-full h-10 ps-3 pe-9 bg-transparent text-body focus:outline-none"
                      />
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-border-light dark:divide-border-dark">
                      {filteredContacts.length === 0 ? (
                        <p className="p-4 text-small text-muted-light dark:text-muted-dark text-center">{t('لا نتائج')}</p>
                      ) : (
                        filteredContacts.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => { setExistingContactId(c.id); setContactDropdownOpen(false); setContactSearch(''); }}
                            className={cn(
                              'w-full flex items-center gap-3 p-2.5 text-start hover:bg-bg-light dark:hover:bg-bg-dark transition-colors',
                              existingContactId === c.id && 'bg-primary/5'
                            )}
                          >
                            <Avatar name={c.name} size="sm" />
                            <div className="flex-1 min-w-0">
                              <p className="text-body font-semibold truncate">{c.name}</p>
                              <p className="text-[11px] text-muted-light dark:text-muted-dark truncate font-mono" dir="ltr">{formatPhone(c.phone)}</p>
                            </div>
                            {existingContactId === c.id && <Check className="h-4 w-4 text-primary flex-shrink-0" />}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <Input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('اسم العميل (مثل: أحمد محمد)')}
              />
              <PhoneField
                countryCode={phoneCode}
                phone={newPhone}
                onCountryCodeChange={setPhoneCode}
                onPhoneChange={setNewPhone}
                placeholder="599 123 456"
              />
            </div>
          )}
        </Field>

        {/* Pre-assignment */}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('القسم')}>
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="w-full h-10 ps-3 pe-9 rounded-lg bg-bg-light dark:bg-bg-dark border border-transparent text-body focus:outline-none focus:border-primary"
            >
              <option value="">{t('بدون قسم')}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
          </Field>
          <Field label={t('المسؤول')}>
            <select
              value={agentId}
              onChange={(e) => setAgentId(e.target.value)}
              className="w-full h-10 ps-3 pe-9 rounded-lg bg-bg-light dark:bg-bg-dark border border-transparent text-body focus:outline-none focus:border-primary"
            >
              <option value="">{t('غير مُسند')}</option>
              <option value="__ai__">AI Agent (Default)</option>
              {eligibleAgents.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </Field>
        </div>

        {/* Template */}
        <Field
          label={t('رد جاهز')}
        >
          <select
            value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="w-full h-10 ps-3 pe-9 rounded-lg bg-bg-light dark:bg-bg-dark border border-transparent text-body focus:outline-none focus:border-primary"
          >
            <option value="">{t('بدون رد جاهز (نص حر)')}</option>
            {templates.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </Field>

        {/* Message preview */}
        <Field label={t('الرسالة')}>
          <textarea
            value={previewMessage}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            placeholder={t('مرحباً، أتواصل معك بخصوص...')}
            className="w-full px-3 py-2 rounded-lg bg-bg-light dark:bg-bg-dark border border-transparent text-body focus:outline-none focus:border-primary leading-relaxed"
          />
          {template && (
            <div className="mt-2 flex items-start gap-2 p-2 rounded-lg bg-info/5 border border-info/20">
              <Sparkles className="h-4 w-4 text-info flex-shrink-0 mt-0.5" />
              <p className="text-[11px] text-info">
                {t('تم تحميل الرد الجاهز — يمكنك تعديل النص قبل الإرسال.')}
              </p>
            </div>
          )}
        </Field>
      </div>
      <div className="absolute bottom-0 inset-x-0 px-5 py-3 bg-white dark:bg-surface-dark border-t border-border-light dark:border-border-dark flex items-center gap-2">
        <button onClick={submit} className="h-10 px-5 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium flex items-center gap-2" style={{ color: '#fff' }}>
          <Send className="h-4 w-4" /> {t('إرسال')}
        </button>
        <button onClick={onClose} className="h-10 px-5 rounded-full border border-border-light dark:border-border-dark text-small font-medium hover:bg-bg-light dark:hover:bg-bg-dark">
          {t('إلغاء')}
        </button>
      </div>
    </Drawer>
  );
}

function Field({
  label,
  hint,
  required,
  optional,
  action,
  children,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  optional?: boolean;
  action?: React.ReactNode;
  children: React.ReactNode;
}): JSX.Element {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-small font-medium">
          {label}
          {required && <span className="text-danger ms-0.5">*</span>}
          {optional && <span className="text-muted-light dark:text-muted-dark font-normal ms-1">{t('(اختياري)')}</span>}
        </label>
        {action}
      </div>
      {children}
      {hint && <p className="text-[11px] text-muted-light dark:text-muted-dark">{hint}</p>}
    </div>
  );
}

function DetailsPanel({ conversation }: { conversation: Conversation }): JSX.Element {
  const contacts = useDataStore((s) => s.contacts);
  const agents = useDataStore((s) => s.agents);
  const conversations = useDataStore((s) => s.conversations);
  const departments = useDataStore((s) => s.departments);
  const channels = useDataStore((s) => s.channels);
  const assign = useDataStore((s) => s.assignConversation);
  const setDepartment = useDataStore((s) => s.setConversationDepartment);
  const updateContact = useDataStore((s) => s.updateContact);
  const storeTags = useDataStore((s) => s.tags);
  const addTag = useDataStore((s) => s.addTag);
  const addContactTag = useDataStore((s) => s.addContactTag);
  const removeContactTag = useDataStore((s) => s.removeContactTag);
  const showToast = useUIStore((s) => s.showToast);
  const collapsed = useUIStore((s) => s.detailsCollapsed);
  const toggleDetails = useUIStore((s) => s.toggleDetails);
  const { has: hasPerm } = usePermission();
  const [externalOpen, setExternalOpen] = useState(false);
  const contact = contacts.find((c) => c.id === conversation.contactId);
  const [openAttrs, setOpenAttrs] = useState(true);
  const [openRecent, setOpenRecent] = useState(true);
  const [openTech, setOpenTech] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [addingTag, setAddingTag] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [editName, setEditName] = useState('');
  const [tagsOpen, setTagsOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);

  if (!contact) return <></>;
  const recent = conversations.filter((c) => c.contactId === contact.id && c.id !== conversation.id).slice(0, 3);
  const totalContactConvs = conversations.filter((c) => c.contactId === contact.id).length;
  const convChannel = channels.find((c) => c.id === conversation.channelId);

  if (collapsed) return <></>;

  const generateSummary = (): void => {
    // The summary is a request to the client's AI provider, so it needs a running assistant.
    if (!assistantRunning()) {
      showToast(t('المساعد الذكي متوقف — راجع إعدادات الذكاء الاصطناعي'), 'error');
      return;
    }
    setGenerating(true);
    setTimeout(() => {
      recordAIRequest('summary', 530);
      const last3 = conversation.messages.slice(-3).map(staffText).join(' ');
      setSummary(
        `محادثة مع ${contact.name} (${contactTypeLabel[contact.type]}). آخر طلب: ${last3.slice(0, 120)}${last3.length > 120 ? '...' : ''}`
      );
      setGenerating(false);
      showToast(t('تم توليد الملخص'), 'success');
    }, 700);
  };

  const handleCreateTag = (): void => {
    if (!newTag.trim()) { setAddingTag(false); return; }
    const tag = newTag.trim();
    addTag(tag);
    addContactTag(contact.id, tag);
    showToast(`تم إنشاء وإضافة الوسم: ${tag}`, 'success');
    setNewTag('');
    setAddingTag(false);
  };

  const handleSaveName = (): void => {
    if (editName.trim() && editName.trim() !== contact.name) {
      updateContact(contact.id, { name: editName.trim() });
      showToast(t('تم تحديث اسم العميل'), 'success');
    }
    setEditingName(false);
  };

  const allTags = storeTags;
  const contactTypeEntries: { type: import('@/types').ContactType; label: string }[] = [
    { type: 'visitor', label: t('زائر') },
    { type: 'lead', label: t('محتمل') },
    { type: 'customer', label: t('عميل') },
    { type: 'returning', label: t('عميل دائم') },
    { type: 'vip', label: 'VIP' },
    { type: 'company', label: t('شركة') },
  ];
  const currentCategory = t(contactTypeLabel[contact.type]);

  const aiAgentOption = { id: '__ai__', name: 'AI Agent (Default)' };
  const assigneeOptions = [aiAgentOption, ...agents.map((a) => ({ id: a.id, name: t(a.name) }))];

  const startedAt = conversation.messages[0]?.timestamp ?? conversation.lastMessageAt;
  const startedDate = new Date(startedAt);
  const startedFull = startedDate.toLocaleDateString(locale(), { year: 'numeric', month: 'long', day: 'numeric' }) + ' ' + startedDate.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' });
  const convIdNum = conversation.id.replace(/\D/g, '') || conversation.id;

  return (
    <aside className="w-[300px] flex-shrink-0 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card overflow-hidden hidden xl:flex flex-col">
      {/* Section header */}
      <div className="h-[56px] px-4 flex items-center justify-between border-b border-border-light dark:border-border-dark flex-shrink-0">
        <h2 className="text-h3 font-bold">{t('التفاصيل')}</h2>
        <button
          onClick={toggleDetails}
          title={t('طيّ التفاصيل')}
          className="h-8 w-8 rounded-lg hover:bg-bg-light dark:hover:bg-bg-dark flex items-center justify-center text-muted-light dark:text-muted-dark"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto">
      {/* Contact header */}
      <div className="p-5 flex flex-col items-center text-center border-b border-border-light dark:border-border-dark">
        <Avatar name={t(contact.name)} size="lg" />
        {editingName ? (
          <input
            autoFocus
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={handleSaveName}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSaveName(); if (e.key === 'Escape') setEditingName(false); }}
            className="text-h3 font-bold mt-3 text-center w-full bg-bg-light dark:bg-bg-dark border border-primary rounded-lg px-2 py-1 focus:outline-none"
          />
        ) : (
          <p
            className="text-h3 font-bold mt-3 group cursor-pointer inline-flex items-center gap-1.5"
            onClick={() => { setEditName(contact.name); setEditingName(true); }}
          >
            {t(contact.name)}
            <Edit2 className="h-3 w-3 text-muted-light dark:text-muted-dark opacity-0 group-hover:opacity-100 transition-opacity" />
          </p>
        )}
        <p className="text-small text-muted-light dark:text-muted-dark mt-0.5 flex items-center justify-center gap-1">
          <Phone className="h-3 w-3" />
          <span dir="ltr">{formatPhone(contact.phone)}</span>
        </p>
        <div className="flex items-center justify-center gap-3 mt-2 text-small text-muted-light dark:text-muted-dark">
          <span className="flex items-center gap-1" title={t('الدولة')}>
            <MapPin className="h-3 w-3" />
            {t('عُمان')}
          </span>
          <span className="flex items-center gap-1" title={t('الوقت المحلي للعميل')}>
            <ClockIcon className="h-3 w-3" />
            {new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}
            <span className="text-[10px] opacity-70">{t('محلي')}</span>
          </span>
        </div>
      </div>

      {/* Assignee/Group */}
      <div className="p-4 border-b border-border-light dark:border-border-dark space-y-3">
        <AssigneeRow
          label={t('الموظف المسؤول')}
          value={conversation.assignedTo}
          options={assigneeOptions}
          placeholder={t('غير مُسند')}
          onChange={(id) => { assign(conversation.id, id === '__ai__' ? null : id); showToast(id ? t('تم الإسناد') : t('تم إلغاء الإسناد'), 'success'); }}
          renderIndicator={(opt) => opt ? (
            opt.id === '__ai__' ? (
              <AiAvatar size="xs" />
            ) : <Avatar name={t(opt.name)} size="xs" />
          ) : <span className="h-5 w-5 rounded-full bg-bg-light dark:bg-bg-dark border border-dashed border-border-light dark:border-border-dark" />}
        />
        <AssigneeRow
          label={t('القسم')}
          value={conversation.departmentId}
          options={departments.map((d) => ({ id: d.id, name: t(d.name), color: d.color }))}
          placeholder={t('بدون قسم')}
          onChange={(id) => { setDepartment(conversation.id, id); showToast(t('تم تحديث القسم'), 'success'); }}
          renderIndicator={(opt) => opt ? (
            <span className="h-5 w-5 rounded-full flex-shrink-0" style={{ background: opt.color ?? '#9CA3AF' }} />
          ) : (
            <span className="h-5 w-5 rounded-full bg-bg-light dark:bg-bg-dark border border-dashed border-border-light dark:border-border-dark" />
          )}
        />
      </div>

      {/* External data — look up this customer's orders/invoices without leaving the conversation. */}
      {hasPerm('integrations.search') && (
        <div className="p-4 border-b border-border-light dark:border-border-dark">
          <button
            type="button"
            onClick={() => setExternalOpen(true)}
            className="w-full h-9 rounded-lg border border-border-light dark:border-border-dark text-small font-semibold inline-flex items-center justify-center gap-2 hover:bg-bg-light dark:hover:bg-bg-dark"
          >
            <Database className="h-4 w-4 text-primary" /> {t('البحث في البيانات الخارجية')}
          </button>
          <Drawer open={externalOpen} onClose={() => setExternalOpen(false)} title={t('البحث في البيانات الخارجية')}>
            <div className="p-5">
              <ExternalSearch initialValue={contact.phone} compact key={contact.id} />
            </div>
          </Drawer>
        </div>
      )}

      {/* Tags */}
      <div className="p-4 border-b border-border-light dark:border-border-dark">
        <div className="flex items-center justify-between mb-2">
          <p className="text-small text-muted-light dark:text-muted-dark flex items-center gap-1">
            {t('الوسوم')}
            <InfoTip>{t('الوسم يُحفظ على العميل، فيظهر على كل محادثاته.')}</InfoTip>
          </p>
          <button onClick={() => setAddingTag(true)} className="text-[11px] font-medium text-primary hover:underline flex items-center gap-0.5">
            <Plus className="h-3 w-3" /> {t('وسم جديد')}
          </button>
        </div>
        <div
          className="relative flex flex-wrap items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark cursor-pointer"
          onClick={() => { if (!tagsOpen) setTagsOpen(true); }}
        >
          {contact.tags.map((tag) => (
            <span key={tag} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/10 text-primary text-small">
              {t(tag)}
              <button
                onClick={(e) => { e.stopPropagation(); removeContactTag(contact.id, tag); showToast(`${t('تم إزالة')}: ${t(tag)}`, 'success'); }}
                className="hover:bg-primary/20 rounded-full p-0.5"
                aria-label={`${t('إزالة')} ${t(tag)}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
          {contact.tags.length === 0 && !tagsOpen && (
            <span className="text-small text-muted-light dark:text-muted-dark">{t('اختر وسم...')}</span>
          )}
          {tagsOpen && (() => {
            const available = allTags.filter((x) => !contact.tags.includes(x));
            return (
              <div className="absolute top-full mt-1 inset-x-0 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-lg shadow-card-hover py-1 z-20 max-h-40 overflow-y-auto">
                {available.length > 0 ? available.map((t) => (
                  <button key={t} onMouseDown={(e) => e.preventDefault()} onClick={(e) => { e.stopPropagation(); addContactTag(contact.id, t); showToast(`تم إضافة: ${t}`, 'success'); setTagsOpen(false); }} className="w-full px-3 py-1.5 text-small text-start hover:bg-bg-light dark:hover:bg-bg-dark">{t}</button>
                )) : (
                  <p className="px-3 py-1.5 text-small text-muted-light dark:text-muted-dark italic">{t('لا توجد وسوم متاحة')}</p>
                )}
              </div>
            );
          })()}
        </div>
        {tagsOpen && <div className="fixed inset-0 z-10" onClick={() => setTagsOpen(false)} />}
      </div>

      {/* Create new tag popup */}
      {addingTag && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => { setAddingTag(false); setNewTag(''); }}>
          <div className="bg-white dark:bg-surface-dark rounded-xl shadow-xl w-80 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-h3 font-bold mb-4 text-center">{t('إضافة وسم جديد')}</h3>
            <input
              autoFocus
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newTag.trim()) handleCreateTag();
                if (e.key === 'Escape') { setAddingTag(false); setNewTag(''); }
              }}
              placeholder={t('اسم الوسم...')}
              className="w-full h-10 px-3 rounded-lg border border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark text-body focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 mb-4"
            />
            <div className="flex gap-2">
              <button
                onClick={handleCreateTag}
                disabled={!newTag.trim()}
                className="flex-1 h-10 rounded-lg bg-primary hover:bg-primary-dark text-white font-medium text-body transition-colors disabled:opacity-50"
              >
                {t('إضافة')}
              </button>
              <button
                onClick={() => { setAddingTag(false); setNewTag(''); }}
                className="flex-1 h-10 rounded-lg border border-border-light dark:border-border-dark text-body font-medium hover:bg-bg-light dark:hover:bg-bg-dark transition-colors"
              >
                {t('إلغاء')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Categories */}
      <div className="p-4 border-b border-border-light dark:border-border-dark">
        <div className="flex items-center justify-between mb-2">
          <p className="text-small text-muted-light dark:text-muted-dark flex items-center gap-1">
            {t('التصنيف')}
            <ContactTypeTip />
          </p>
          <button onClick={() => setAddingCategory(true)} className="text-[11px] font-medium text-primary hover:underline flex items-center gap-0.5">
            <Plus className="h-3 w-3" /> {t('تصنيف جديد')}
          </button>
        </div>
        <div className="relative">
          <button
            onClick={() => setCategoriesOpen((v) => !v)}
            className="w-full h-8 ps-3 pe-2 rounded-lg bg-bg-light dark:bg-bg-dark text-small flex items-center justify-between hover:border-border-light dark:hover:border-border-dark border border-transparent"
          >
            <span className="font-medium">{currentCategory}</span>
            <ChevronDown className={cn('h-3.5 w-3.5 text-muted-light dark:text-muted-dark transition-transform', categoriesOpen && 'rotate-180')} />
          </button>
          {categoriesOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setCategoriesOpen(false)} />
              <div className="absolute top-full mt-1 inset-x-0 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-lg shadow-card-hover py-1 z-20">
                {contactTypeEntries.map((entry) => (
                  <button key={entry.type} onClick={() => { updateContact(contact.id, { type: entry.type }); setCategoriesOpen(false); showToast(`تم تعيين التصنيف: ${entry.label}`, 'success'); }} className="w-full flex items-center gap-2 px-3 py-2 text-small hover:bg-bg-light dark:hover:bg-bg-dark text-start">
                    <span className="flex-1">{entry.label}</span>
                    {entry.label === currentCategory && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create new category popup */}
      {addingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40" onClick={() => { setAddingCategory(false); setNewCategory(''); }}>
          <div className="bg-white dark:bg-surface-dark rounded-xl shadow-xl w-80 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-h3 font-bold mb-4 text-center">{t('إضافة تصنيف جديد')}</h3>
            <input
              autoFocus
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Entert(' && newCategory.trim()) { showToast(`${t('تم إضافة التصنيف')}: ${newCategory.trim()}`, 'success'); setAddingCategory(false); setNewCategory(''); }
                if (e.key === 'Escape') { setAddingCategory(false); setNewCategory(''); }
              }}
              placeholder={t('اسم التصنيف...')}
              className="w-full h-10 px-3 rounded-lg border border-border-light dark:border-border-dark bg-bg-light dark:bg-bg-dark text-body focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 mb-4"
            />
            <div className="flex gap-2">
              <button
                onClick={() => { if (newCategory.trim()) { showToast(`تم إضافة التصنيف: ${newCategory.trim()}`, 'success'); setAddingCategory(false); setNewCategory(''); } }}
                disabled={!newCategory.trim()}
                className="flex-1 h-10 rounded-lg bg-primary hover:bg-primary-dark text-white font-medium text-body transition-colors disabled:opacity-50"
              >
                {t('إضافة')}
              </button>
              <button
                onClick={() => { setAddingCategory(false); setNewCategory(''); }}
                className="flex-1 h-10 rounded-lg border border-border-light dark:border-border-dark text-body font-medium hover:bg-bg-light dark:hover:bg-bg-dark transition-colors"
              >
                {t('إلغاء')}
              </button>
            </div>
          </div>
        </div>
      )}

      <Collapsible open={openAttrs} onToggle={() => setOpenAttrs((v) => !v)} title={t('خصائص المحادثة')}>
        <Attr label={t('المعرّف')} value={`#${convIdNum.padStart(4, '0')}`} />
        <Attr label={t('بدأت')} value={startedFull} />
        <Attr
          label={t('القناة')}
          value={t(convChannel?.name ?? 'غير محدد')}
          icon={convChannel ? <ChannelIcon type={convChannel.type} size={10} className="!h-3.5 !w-3.5" /> : undefined}
        />
        {conversation.sessionCount > 1 && (
          <Attr
            label={t('الجلسات')}
            hint={t('كل مرة تُغلق فيها المحادثة ويرجع العميل يكتب، تبدأ جلسة جديدة.')}
            value={`${conversation.sessionCount} جلسات`}
          />
        )}
      </Collapsible>

      <Collapsible open={openRecent} onToggle={() => setOpenRecent((v) => !v)} title={`${t('محادثات أخرى')} (${totalContactConvs - 1})`}>
        {recent.length === 0 ? (
          <p className="text-small text-muted-light dark:text-muted-dark italic px-1">{t('لا محادثات أخرى')}</p>
        ) : (
          <>
            {recent.map((c) => {
              const ch = channels.find((x) => x.id === c.channelId);
              return (
                <button key={c.id} onClick={() => useInboxStore.getState().setSelectedId(c.id)} className="w-full text-start p-2 rounded-lg bg-bg-light dark:bg-bg-dark mb-1.5 text-small hover:bg-border-light dark:hover:bg-border-dark transition-colors">
                  <p className="line-clamp-1 font-medium">{t(c.lastMessage)}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    {ch && <ChannelIcon type={ch.type} size={10} className="!h-3 !w-3" />}
                    <span className="text-muted-light dark:text-muted-dark text-[11px]">{timeAgo(c.lastMessageAt)}</span>
                  </div>
                </button>
              );
            })}
            {totalContactConvs - 1 > 3 && (
              <button className="w-full text-center text-[11px] text-primary hover:underline mt-1">عرض الكل ({totalContactConvs - 1})</button>
            )}
          </>
        )}
      </Collapsible>

      <Collapsible open={openTech} onToggle={() => setOpenTech((v) => !v)} title={t('معلومات تقنية')}>
        <Attr label="IP" value="156.220.45.12" icon={<Globe className="h-3 w-3" />} />
        <Attr label={t('نظام التشغيل')} value="Android 14" icon={<Monitor className="h-3 w-3" />} />
      </Collapsible>

      <div className="p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-small font-semibold">{t('ملخص المحادثة')}</p>
          <Sparkles className="h-4 w-4 text-primary" />
        </div>
        {summary ? (
          <div className="p-3 rounded-lg bg-primary/5 border border-primary/20 text-small leading-relaxed">
            {summary}
          </div>
        ) : (
          <button
            onClick={generateSummary}
            disabled={generating}
            className="w-full h-9 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {generating ? (
              <span className="h-4 w-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                {t('توليد ملخص')}
              </>
            )}
          </button>
        )}
      </div>
      </div>
    </aside>
  );
}

function Collapsible({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: React.ReactNode }): JSX.Element {
  return (
    <div className="border-b border-border-light dark:border-border-dark">
      <button onClick={onToggle} className="w-full flex items-center justify-between p-4 text-small font-semibold hover:bg-bg-light dark:hover:bg-bg-dark transition-colors">
        <span>{title}</span>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
      {open && <div className="px-4 pb-4 space-y-1.5">{children}</div>}
    </div>
  );
}

function Attr({ label, value, valueColor, icon, tooltip, hint }: { label: string; value: string; valueColor?: string; icon?: React.ReactNode; tooltip?: string; hint?: string }): JSX.Element {
  return (
    <div className="flex items-center justify-between text-small">
      <span className="text-muted-light dark:text-muted-dark flex items-center gap-1">
        {label}
        {hint && <InfoTip>{hint}</InfoTip>}
      </span>
      {tooltip ? (
        <span className="relative group font-medium truncate ms-2 flex items-center gap-1.5 cursor-default">
          {icon}{value}
          <span className="pointer-events-none absolute bottom-full mb-1.5 end-0 whitespace-nowrap rounded-md bg-[#1e293b] text-white text-[11px] px-2.5 py-1 opacity-0 group-hover:opacity-100 transition-opacity shadow-lg z-30">
            {tooltip}
          </span>
        </span>
      ) : (
        <span className={cn('font-medium truncate ms-2 flex items-center gap-1.5', valueColor)}>{icon}{value}</span>
      )}
    </div>
  );
}

function MenuItem({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }): JSX.Element {
  return (
    <button onClick={onClick} className="w-full flex items-center gap-2.5 px-3 py-2 text-body hover:bg-bg-light dark:hover:bg-bg-dark text-start">
      <span className="text-muted-light dark:text-muted-dark">{icon}</span>
      {label}
    </button>
  );
}

function AssigneeRow<T extends { id: string; name: string; color?: string }>({
  label,
  value,
  options,
  placeholder,
  onChange,
  renderIndicator,
}: {
  label: string;
  value: string | null;
  options: T[];
  placeholder: string;
  onChange: (id: string | null) => void;
  renderIndicator: (opt: T | null) => React.ReactNode;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const current = value ? options.find((o) => o.id === value) ?? null : null;

  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-small text-muted-light dark:text-muted-dark flex-shrink-0">{label}</span>
      <div className="relative">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 px-1 py-0.5 rounded-md hover:bg-bg-light dark:hover:bg-bg-dark transition-colors max-w-[180px]"
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          {renderIndicator(current)}
          <span className={cn(
            'text-small font-semibold truncate',
            !current && 'text-muted-light dark:text-muted-dark font-normal'
          )}>
            {current?.name ?? placeholder}
          </span>
          <ChevronDown className="h-3 w-3 text-muted-light dark:text-muted-dark opacity-60 flex-shrink-0" />
        </button>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <div className="absolute end-0 mt-1 w-56 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover py-1 z-20 max-h-60 overflow-y-auto">
              <button
                onClick={() => { onChange(null); setOpen(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-small hover:bg-bg-light dark:hover:bg-bg-dark text-start"
              >
                {renderIndicator(null)}
                <span className="flex-1 text-muted-light dark:text-muted-dark">{placeholder}</span>
                {!current && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
              <div className="h-px bg-border-light dark:bg-border-dark my-1" />
              {options.map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => { onChange(opt.id); setOpen(false); }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-small hover:bg-bg-light dark:hover:bg-bg-dark text-start"
                >
                  {renderIndicator(opt)}
                  <span className="flex-1 font-medium truncate">{t(opt.name)}</span>
                  {current?.id === opt.id && <Check className="h-3.5 w-3.5 text-primary" />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StatusDropdown({
  status,
  onChange,
}: {
  status: ConversationStatus;
  onChange: (s: ConversationStatus) => void;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const options: { value: ConversationStatus; label: string; dotColor: string }[] = [
    { value: 'open', label: t('جديدة'), dotColor: 'bg-primary' },
    { value: 'in_progress', label: t('قيد المعالجة'), dotColor: 'bg-warning' },
    { value: 'closed', label: t('مغلقة'), dotColor: 'bg-success' },
  ];
  const current = options.find((o) => o.value === status) ?? options[0];
  const triggerClass =
    status === 'closed'
      ? 'bg-success/15 text-success'
      : status === 'in_progress'
      ? 'bg-warning/15 text-warning'
      : 'bg-primary/15 text-primary';

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'h-8 ps-3 pe-2 rounded-full text-small font-medium flex items-center gap-1.5 transition-colors',
          triggerClass
        )}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {current.label}
        <ChevronDown className="h-3.5 w-3.5 opacity-80" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            role="listbox"
            className="absolute end-0 mt-1 w-40 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover py-1 z-20"
          >
            {options.map((opt) => (
              <button
                key={opt.value}
                role="option"
                aria-selected={opt.value === status}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={cn(
                  'w-full flex items-center gap-2 px-3 py-2 text-small text-start hover:bg-bg-light dark:hover:bg-bg-dark transition-colors',
                  opt.value === status && 'font-semibold'
                )}
              >
                <span className={cn('h-2 w-2 rounded-full flex-shrink-0', opt.dotColor)} />
                <span className="flex-1">{opt.label}</span>
                {opt.value === status && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function InboxFilterButton({
  selectedChannelId,
  setSelectedChannelId,
  selectedDepartmentId,
  setSelectedDepartmentId,
  channels,
  departments,
}: {
  selectedChannelId: string | null;
  setSelectedChannelId: (id: string | null) => void;
  selectedDepartmentId: string | null;
  setSelectedDepartmentId: (id: string | null) => void;
  channels: Channel[];
  departments: Department[];
}): JSX.Element {
  const [filterOpen, setFilterOpen] = useState(false);
  const filterActive = !!selectedChannelId || !!selectedDepartmentId;
  const activeFilterCount = (selectedChannelId ? 1 : 0) + (selectedDepartmentId ? 1 : 0);

  return (
    <>
      <button
        onClick={() => setFilterOpen(true)}
        className={cn(
          'h-[26px] w-[26px] rounded-md flex items-center justify-center transition-colors relative flex-shrink-0',
          filterActive
            ? 'bg-primary/10 text-primary'
            : 'text-muted-light dark:text-muted-dark hover:bg-white dark:hover:bg-surface-dark'
        )}
        aria-expanded={filterOpen}
        title={t('فلترة')}
      >
        <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} />
        {filterActive && (
          <span className="absolute -top-0.5 -end-0.5 h-3.5 min-w-3.5 px-1 bg-primary text-white text-[9px] font-bold rounded-full flex items-center justify-center">
            {activeFilterCount}
          </span>
        )}
      </button>
      <FilterDrawer
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        channels={channels}
        departments={departments}
        selectedChannelId={selectedChannelId}
        selectedDepartmentId={selectedDepartmentId}
        onApply={(ch, dep) => { setSelectedChannelId(ch); setSelectedDepartmentId(dep); setFilterOpen(false); }}
      />
    </>
  );
}

function InboxSortButton(): JSX.Element {
  const [sortOpen, setSortOpen] = useState(false);
  const [sortKey, setSortKey] = useState<'recent' | 'oldest' | 'unread'>('recent');
  return (
    <div className="relative">
      <button
        onClick={() => setSortOpen((v) => !v)}
        className="h-[26px] w-[26px] rounded-md flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-white dark:hover:bg-surface-dark transition-colors flex-shrink-0"
        aria-haspopup="menu"
        aria-expanded={sortOpen}
        title={{ recent: t('الأحدث أولاً'), oldest: t('الأقدم أولاً'), unread: t('غير المقروءة أولاً') }[sortKey]}
      >
        <ArrowDownUp className="h-3.5 w-3.5" strokeWidth={1.75} />
      </button>
      {sortOpen && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setSortOpen(false)} />
          <div className="absolute end-0 mt-1 w-44 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover py-1 z-20">
            {(['recent', 'oldest', 'unread'] as const).map((k) => (
              <button
                key={k}
                onClick={() => { setSortKey(k); setSortOpen(false); }}
                className="w-full flex items-center gap-2 px-3 py-2 text-small hover:bg-bg-light dark:hover:bg-bg-dark text-start"
              >
                <span className="flex-1">{ { recent: t('الأحدث أولاً'), oldest: t('الأقدم أولاً'), unread: t('غير المقروءة أولاً') }[k] }</span>
                {sortKey === k && <Check className="h-3.5 w-3.5 text-primary" />}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** The AI is answering it and no agent has taken it yet. */
function isWithAi(c: Conversation): boolean {
  return !!c.aiActive && c.assignedTo === null;
}

/** Nobody has it: no agent, and the AI is not answering (never on, or it handed off). */
function isWaitingForAgent(c: Conversation): boolean {
  return c.assignedTo === null && !c.aiActive;
}

/** «جديدة» covers a fresh conversation and one the customer reopened. */
function isNewStatus(status: ConversationStatus): boolean {
  return status === 'open' || status === 'new';
}

/**
 * Status chips widen (new OR in progress…); «مميزة» narrows (…AND starred).
 * No chip on = every conversation assigned to me.
 */
function matchesAssignedChips(c: Conversation, chips: AssignedChip[], starred: Set<string>): boolean {
  const statuses = chips.filter((x) => x !== 'starred');
  if (statuses.length > 0) {
    const hit = statuses.some((x) => (x === 'new' ? isNewStatus(c.status) : c.status === x));
    if (!hit) return false;
  }
  if (chips.includes('starred') && !starred.has(c.id)) return false;
  return true;
}

/**
 * Tabs for whose conversations, and — under «المسندة لي» only — chips for
 * their state. Numbers appear only where work is waiting: on the two tabs
 * that hold it and on «جديدة»; «الكل» carries none.
 */
function InboxFilters({
  view,
  setView,
  counts,
  chips,
  toggleChip,
}: {
  view: InboxView;
  setView: (v: InboxView) => void;
  counts: { mine: number; unassigned: number; ai: number; mineNew: number };
  chips: AssignedChip[];
  toggleChip: (chip: AssignedChip) => void;
}): JSX.Element {
  // Views outside these four (VIP, today) come from elsewhere; «الكل» stands in for them here.
  const activeTab: InboxView = view === 'mine' || view === 'unassigned' || view === 'ai' ? view : 'all';
  const tabs: { key: InboxView; label: string; count: number | null; icon?: JSX.Element }[] = [
    { key: 'all', label: t('الكل'), count: null },
    { key: 'mine', label: t('المسندة لي'), count: counts.mine },
    { key: 'unassigned', label: t('غير مسندة'), count: counts.unassigned },
    { key: 'ai', label: 'AI', count: counts.ai, icon: <Bot className="h-3.5 w-3.5" /> },
  ];
  const chipItems: { key: AssignedChip; label: string; badge?: number; icon?: JSX.Element }[] = [
    { key: 'new', label: t('جديدة'), badge: counts.mineNew },
    { key: 'in_progress', label: t('قيد المعالجة') },
    { key: 'closed', label: t('مغلقة') },
    { key: 'starred', label: t('مميزة'), icon: <Star className="h-3 w-3" strokeWidth={2.2} /> },
  ];

  return (
    <div>
      <div role="tablist" className="flex -mx-3 px-2 border-b border-border-light dark:border-border-dark">
        {tabs.map((tab) => {
          const on = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              role="tab"
              aria-selected={on}
              onClick={() => setView(tab.key)}
              className={cn(
                // Each tab as wide as its label: four equal tabs leave «المسندة لي» too narrow.
                'flex-auto h-9 px-1.5 -mb-px border-b-2 flex items-center justify-center gap-1 text-[13px] font-semibold transition-colors whitespace-nowrap',
                on
                  ? 'border-primary text-primary dark:text-[#60A5FA] dark:border-[#60A5FA]'
                  : 'border-transparent text-muted-light dark:text-muted-dark hover:text-current'
              )}
            >
              {tab.icon}
              {tab.label}
              {tab.count !== null && tab.count > 0 && (
                <span
                  className={cn(
                    'min-w-[18px] h-[18px] px-1.5 rounded-full text-[10.5px] font-bold tabular-nums inline-flex items-center justify-center',
                    on ? 'bg-primary text-white' : 'bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark'
                  )}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === 'mine' && (
        <div className="flex gap-1 pt-2.5">
          {chipItems.map((chip) => {
            const on = chips.includes(chip.key);
            return (
              <button
                key={chip.key}
                aria-pressed={on}
                onClick={() => toggleChip(chip.key)}
                className={cn(
                  'flex-auto h-7 px-1.5 rounded-full border text-[11.5px] font-semibold flex items-center justify-center gap-1 whitespace-nowrap transition-colors',
                  on
                    ? 'border-primary bg-primary/10 text-primary dark:text-[#60A5FA] dark:border-[#60A5FA]'
                    : 'border-border-light dark:border-border-dark text-[#374151] dark:text-[#D1D5DB] hover:bg-bg-light dark:hover:bg-bg-dark'
                )}
              >
                {chip.icon}
                {chip.label}
                {chip.badge ? (
                  <span className="min-w-[16px] h-4 px-1 rounded-full bg-primary text-white text-[10px] font-bold tabular-nums inline-flex items-center justify-center">
                    {chip.badge}
                  </span>
                ) : null}
                {/* After the label, so in RTL the tick sits on its left. */}
                {on && <Check className="h-3 w-3 flex-shrink-0" strokeWidth={3} />}
              </button>
            );
          })}
        </div>
      )}

      {activeTab === 'unassigned' && (
        <p className="pt-2.5 text-[11.5px] leading-snug text-muted-light dark:text-muted-dark">
          {t('بانتظار موظف يستلمها — لا يرد عليها أحد الآن.')}
        </p>
      )}

      {activeTab === 'ai' && (
        <p className="pt-2.5 text-[11.5px] leading-snug text-muted-light dark:text-muted-dark">
          {t('يرد عليها الـ AI الآن، وتنتقل لـ «غير مسندة» عند التحويل لموظف.')}
        </p>
      )}
    </div>
  );
}

function FilterDrawer({
  open,
  onClose,
  channels,
  departments,
  selectedChannelId,
  selectedDepartmentId,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  channels: Channel[];
  departments: Department[];
  selectedChannelId: string | null;
  selectedDepartmentId: string | null;
  onApply: (channelId: string | null, departmentId: string | null) => void;
}): JSX.Element {
  const [tmpChannel, setTmpChannel] = useState<string | null>(selectedChannelId);
  const [tmpDept, setTmpDept] = useState<string | null>(selectedDepartmentId);

  useEffect(() => {
    if (open) {
      setTmpChannel(selectedChannelId);
      setTmpDept(selectedDepartmentId);
    }
  }, [open, selectedChannelId, selectedDepartmentId]);

  const hasChanges = tmpChannel !== selectedChannelId || tmpDept !== selectedDepartmentId;
  const hasAnyFilter = !!tmpChannel || !!tmpDept;

  return (
    <Drawer open={open} onClose={onClose} title={t('تصفية')} side="start" width="w-[360px]">
      <div className="flex flex-col h-full">
        <div className="flex-1 space-y-6 overflow-y-auto">
          <FilterPanel
            title={t('القناة')}
            options={channels.map((c) => ({ id: c.id, label: t(c.name), indicator: <ChannelIcon type={c.type} size={10} className="!h-4 !w-4" /> }))}
            selectedId={tmpChannel}
            onSelect={setTmpChannel}
            allLabel="كل القنوات"
          />
          <FilterPanel
            title={t('القسم')}
            options={departments.map((d) => ({ id: d.id, label: d.name, indicator: <span className="h-2.5 w-2.5 rounded-full flex-shrink-0" style={{ background: d.color }} /> }))}
            selectedId={tmpDept}
            onSelect={setTmpDept}
            allLabel="كل الأقسام"
          />
        </div>
        <div className="flex items-center gap-2 pt-4 mt-4 border-t border-border-light dark:border-border-dark">
          <button
            onClick={() => { setTmpChannel(null); setTmpDept(null); }}
            disabled={!hasAnyFilter}
            className="flex-1 h-10 rounded-full border border-border-light dark:border-border-dark text-small font-medium hover:bg-bg-light dark:hover:bg-bg-dark transition-colors disabled:opacity-40 disabled:pointer-events-none"
          >
            {t('إعادة تعيين')}
          </button>
          <button
            onClick={() => onApply(tmpChannel, tmpDept)}
            className="flex-1 h-10 rounded-full bg-primary hover:bg-primary-dark text-white text-small font-medium transition-colors"
          >
            {t('تطبيق')}
          </button>
        </div>
      </div>
    </Drawer>
  );
}

function FilterPanel({
  title,
  options,
  selectedId,
  onSelect,
  allLabel,
}: {
  title: string;
  options: { id: string; label: string; indicator: React.ReactNode }[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  allLabel: string;
}): JSX.Element {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === selectedId);

  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-light dark:text-muted-dark mb-2">
        {title}
      </p>
      <div className="relative">
        <button
          onClick={() => setOpen((v) => !v)}
          className={cn(
            'w-full flex items-center gap-2.5 px-3 h-10 rounded-input border text-small text-start transition-colors',
            selectedId
              ? 'border-primary bg-primary/5 text-primary font-medium'
              : 'border-border-light dark:border-border-dark bg-white dark:bg-surface-dark hover:border-primary/40'
          )}
        >
          {selected ? (
            <>
              <span className="flex-shrink-0 flex items-center justify-center">{selected.indicator}</span>
              <span className="flex-1 truncate">{selected.label}</span>
            </>
          ) : (
            <span className="flex-1 truncate text-muted-light dark:text-muted-dark">{allLabel}</span>
          )}
          <ChevronDown className={cn('h-3.5 w-3.5 flex-shrink-0 opacity-60 transition-transform', open && 'rotate-180')} />
        </button>
        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <div className="absolute start-0 end-0 mt-1 bg-white dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-card shadow-card-hover py-1 z-20 max-h-[240px] overflow-y-auto">
              <button
                onClick={() => { onSelect(null); setOpen(false); }}
                className={cn(
                  'w-full flex items-center gap-2.5 px-3 h-9 text-small text-start transition-colors',
                  selectedId === null ? 'bg-primary/10 text-primary font-semibold' : 'hover:bg-bg-light dark:hover:bg-bg-dark'
                )}
              >
                <span className="flex-1 truncate">{allLabel}</span>
                {selectedId === null && <Check className="h-3.5 w-3.5 text-primary flex-shrink-0" />}
              </button>
              {options.map((o) => (
                <button
                  key={o.id}
                  onClick={() => { onSelect(o.id); setOpen(false); }}
                  className={cn(
                    'w-full flex items-center gap-2.5 px-3 h-9 text-small text-start transition-colors',
                    selectedId === o.id ? 'bg-primary/10 text-primary font-semibold' : 'hover:bg-bg-light dark:hover:bg-bg-dark'
                  )}
                >
                  <span className="flex-shrink-0 flex items-center justify-center">{o.indicator}</span>
                  <span className="flex-1 truncate">{o.label}</span>
                  {selectedId === o.id && <Check className="h-3.5 w-3.5 text-primary flex-shrink-0" />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * One half of the message/note switch in the composer toolbar.
 *
 * The active side keeps its icon and drops its word: which mode you are in is
 * already said by the highlight and by the tint across the whole composer, so the
 * label worth the width is the other one — the mode you can switch to. The word
 * stays in `aria-label` either way, since a screen reader gets neither the colour
 * nor the tint.
 */
function ModeBtn({
  active,
  disabled,
  activeClass,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  disabled?: boolean;
  activeClass: string;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      aria-label={label}
      title={label}
      className={cn(
        'h-7 rounded-full text-small font-semibold inline-flex items-center',
        'transition-[background-color,color,padding] duration-300 ease-out',
        active ? `px-2.5 ${activeClass}` : 'px-3 text-muted-light dark:text-muted-dark hover:text-current',
        disabled && 'opacity-40 cursor-not-allowed hover:text-muted-light dark:hover:text-muted-dark',
      )}
    >
      {icon}
      {/*
        The label stays mounted and collapses instead of unmounting. A width of `auto`
        is not animatable, so mounting it made both pills jump; a 1fr→0fr grid track is,
        and it takes the label's own width with it.
      */}
      <span
        aria-hidden={active}
        className={cn(
          'grid transition-[grid-template-columns,opacity] duration-300 ease-out',
          active ? 'grid-cols-[0fr] opacity-0' : 'grid-cols-[1fr] opacity-100',
        )}
      >
        <span className="overflow-hidden whitespace-nowrap ps-1.5">{label}</span>
      </span>
    </button>
  );
}

function ToolBtn({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick?: () => void }): JSX.Element {
  return (
    <button
      onClick={onClick}
      className="h-9 w-9 rounded-full flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark hover:text-primary transition-colors"
      title={label}
      aria-label={label}
      type="button"
    >
      {icon}
    </button>
  );
}

const EDIT_WINDOW_MINUTES = 30;

/**
 * The rating request as staff see it. The customer receives the text with the
 * link; here it is only an event, with no link — an agent holding a clickable
 * link could rate their own conversation, and a stray click would spend the
 * customer's single-use rating.
 *
 * Messages sent before the token was stored on the message are recognised by
 * the link in their text.
 */
const RATING_LINK = /\/rate\/\?t=([\w-]+)/;

function ratingTokenOf(msg: Conversation['messages'][number]): string | null {
  if (msg.ratingToken) return msg.ratingToken;
  if (msg.direction !== 'out' || msg.type !== 'text') return null;
  return RATING_LINK.exec(msg.content)?.[1] ?? null;
}

/** Message text as staff may see it: the rating link is swapped for its event label. */
function staffText(msg: Conversation['messages'][number]): string {
  return ratingTokenOf(msg) ? RATING_SENT_PREVIEW : msg.content;
}

function RatingRequestCard({ token, timestamp }: { token: string; timestamp: string }): JSX.Element {
  const rating = useRatingStore((s) => s.ratings.find((r) => r.token === token));
  const expired = Boolean(rating && !rating.submittedAt && new Date(rating.expiresAt).getTime() < Date.now());

  const status = rating?.submittedAt
    ? {
        label: rating.ratingConversation != null ? `${t('قيّم')} ★${rating.ratingConversation}` : t('قيّم'),
        cls: 'bg-success/15 text-[#047857] dark:text-success',
      }
    : expired
      ? { label: t('انتهت صلاحيته'), cls: 'bg-bg-light dark:bg-bg-dark text-muted-light dark:text-muted-dark' }
      : { label: t('بانتظار التقييم'), cls: 'bg-warning/15 text-[#B45309] dark:text-warning' };

  return (
    <div className="flex justify-center mb-5">
      <div className="inline-flex items-center gap-2.5 flex-wrap justify-center px-3.5 py-2 rounded-full border border-border-light dark:border-border-dark bg-white dark:bg-surface-dark shadow-sm text-small">
        <span className="h-6 w-6 rounded-full bg-warning/15 text-warning flex items-center justify-center flex-shrink-0">
          <Star className="h-3.5 w-3.5" />
        </span>
        <span className="font-semibold">{t('أُرسل طلب التقييم للعميل')}</span>
        <span className="text-[11px] text-muted-light dark:text-muted-dark tabular-nums">{timeAgo(timestamp)}</span>
        <span className={cn('text-[11px] font-bold px-2 py-0.5 rounded-full', status.cls)}>{status.label}</span>
      </div>
    </div>
  );
}

function MessageBubble({
  msg,
  contactName,
  agentName,
  onEdit,
  isEditing,
}: {
  msg: Conversation['messages'][number];
  contactName: string;
  agentName: string;
  onEdit: (msg: Conversation['messages'][number]) => void;
  isEditing: boolean;
}): JSX.Element {
  const isOut = msg.direction === 'out';
  const isNote = msg.type === 'note' || msg.isInternalNote === true;
  const isAI = isOut && msg.sender === 'ai';
  const name = isOut ? (isAI ? t('المساعد الذكي') : agentName) : contactName;
  const dateLabel = timeAgo(msg.timestamp);

  // Only outgoing text/note messages sent by the human agent within window are editable
  const isTextLike = msg.type === 'text' || msg.type === 'note';
  const ageMinutes = (Date.now() - new Date(msg.timestamp).getTime()) / 60000;
  const canEdit = isOut && !isAI && isTextLike && ageMinutes < EDIT_WINDOW_MINUTES;
  const isEdited = Boolean(msg.editedAt);

  const headerMutedClass = 'text-muted-light dark:text-muted-dark';

  return (
    <div className={cn('group flex gap-3 mb-5', isOut && 'flex-row-reverse')}>
      <div className="flex-shrink-0 pt-1">
        {isAI ? (
          <AiAvatar size="sm" className="ring-2 ring-white dark:ring-surface-dark" />
        ) : (
          <Avatar name={name} size="sm" />
        )}
      </div>
      <div className={cn('flex-1 min-w-0 flex flex-col', isOut ? 'items-end' : 'items-start')}>
        {/*
          The 85% cap lives on this row, not on the bubble: the bubble's own parent
          shrinks to fit its content, so a percentage there resolves against a width
          the content itself decided and constrains nothing. A single unbroken run of
          characters then stretched the row past the column and clipped.
        */}
        <div className={cn('flex items-center gap-1.5 max-w-[85%] min-w-0', isOut && 'flex-row-reverse')}>
          <div
            className={cn(
              'min-w-0 px-3 py-1.5 text-body transition-all',
              isNote
                ? 'bg-warning/15 text-current border border-warning/30 rounded-2xl rounded-tl-sm'
                : isAI
                  ? 'bg-violet-100 dark:bg-violet-950/40 border border-violet-200/60 dark:border-violet-800/40 rounded-2xl rounded-tl-sm'
                  : isOut
                    ? 'bg-primary/15 dark:bg-primary/20 border border-primary/20 dark:border-primary/30 rounded-2xl rounded-tl-sm'
                    : 'bg-bg-light dark:bg-bg-dark border border-border-light dark:border-border-dark rounded-2xl rounded-tr-sm',
              isEditing && 'ring-2 ring-primary/60 ring-offset-2 ring-offset-white dark:ring-offset-surface-dark'
            )}
          >
            {msg.type === 'voice' ? (
              <VoicePlayer src={msg.mediaUrl} duration={msg.content} transcription={msg.transcription} transcribing={msg.transcribing} />
            ) : msg.type === 'image' ? (
              <div className="flex items-center gap-2 min-w-0"><ImageIcon className="h-4 w-4 flex-shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{msg.content}</span></div>
            ) : msg.type === 'document' ? (
              <div className="flex items-center gap-2 min-w-0"><FileText className="h-4 w-4 flex-shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{msg.content}</span></div>
            ) : (
              // `anywhere` rather than `break-word`: only the former lowers the
              // element's min-content width, which is what lets the bubble shrink
              // instead of the long word pushing it wide and overflowing.
              <>
                {msg.chatTemplate && (
                  <span className="mb-0.5 flex items-center gap-1 text-[10.5px] font-bold text-primary">
                    <Workflow className="h-3 w-3" />{t('قالب:')} {msg.chatTemplate.name}
                  </span>
                )}
                {msg.chatTemplate?.image && (
                  <img src={msg.chatTemplate.image} alt="" className="mb-1.5 max-h-40 w-full max-w-[240px] rounded-lg object-cover" />
                )}
                <p className="whitespace-pre-wrap [overflow-wrap:anywhere] leading-relaxed">{t(msg.content)}</p>
                {msg.chatTemplate?.options && msg.chatTemplate.options.length > 0 && (
                  <p className="mt-1 text-[11px] text-muted-light dark:text-muted-dark [overflow-wrap:anywhere]">
                    {t('الخيارات:')} {msg.chatTemplate.options.join(' · ')}
                  </p>
                )}
              </>
            )}
            <div className={cn('flex items-center gap-1.5 text-[10px] mt-1', headerMutedClass)}>
              {isOut ? (
                <>
                  <span className="tabular-nums">{dateLabel}</span>
                  {isEdited && <span title={t('عُدّلت الرسالة')}>{t('· معدّلة')}</span>}
                  {isAI && <Bot className="h-3 w-3" />}
                  <span>· {name}</span>
                </>
              ) : (
                <>
                  <span>{name}</span>
                  <span className="tabular-nums">· {dateLabel}</span>
                  {isEdited && <span title={t('عُدّلت الرسالة')}>{t('· معدّلة')}</span>}
                </>
              )}
            </div>
          </div>
          {canEdit && !isEditing && (
            <button
              type="button"
              onClick={() => onEdit(msg)}
              title={t('تعديل الرسالة')}
              className="opacity-0 group-hover:opacity-100 focus:opacity-100 h-7 w-7 rounded-full flex items-center justify-center text-muted-light dark:text-muted-dark hover:bg-bg-light dark:hover:bg-bg-dark hover:text-current transition-all"
            >
              <Edit2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const WAVE_BARS = [3,5,8,4,7,10,6,9,4,7,5,8,11,6,3,7,9,5,8,4,6,10,7,5,3,8,6,9,4,7];

function VoicePlayer({ src, duration, transcription, transcribing }: { src?: string; duration: string; transcription?: string; transcribing?: boolean }): JSX.Element {
  const audioRef = useRef<HTMLAudioElement>(null);
  const simRef = useRef<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  const parseDuration = (d: string) => {
    const parts = d.split(':').map(Number);
    return parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0] || 10;
  };

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => {
      if (audio.duration && isFinite(audio.duration)) setProgress((audio.currentTime / audio.duration) * 100);
    };
    const onEnd = () => { setPlaying(false); setProgress(0); };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnd);
    return () => { audio.removeEventListener('timeupdate', onTime); audio.removeEventListener('ended', onEnd); };
  }, []);

  useEffect(() => () => { if (simRef.current) cancelAnimationFrame(simRef.current); }, []);

  const toggle = () => {
    if (src) {
      const audio = audioRef.current;
      if (!audio) return;
      if (playing) { audio.pause(); setPlaying(false); }
      else { audio.play().catch(() => setPlaying(false)); setPlaying(true); }
    } else {
      if (playing) {
        if (simRef.current) cancelAnimationFrame(simRef.current);
        simRef.current = null;
        setPlaying(false);
      } else {
        setPlaying(true);
        setProgress(0);
        const totalMs = parseDuration(duration) * 1000;
        const start = performance.now();
        const tick = (now: number) => {
          const elapsed = now - start;
          const pct = Math.min((elapsed / totalMs) * 100, 100);
          setProgress(pct);
          if (pct < 100) simRef.current = requestAnimationFrame(tick);
          else { setPlaying(false); setProgress(0); simRef.current = null; }
        };
        simRef.current = requestAnimationFrame(tick);
      }
    }
  };

  const barCount = WAVE_BARS.length;
  const playedBars = Math.round((progress / 100) * barCount);

  return (
    <div className="flex flex-col gap-2 min-w-[220px]">
      <div className="flex items-center gap-3">
        {src && <audio ref={audioRef} src={src} preload="metadata" />}
        <button
          type="button"
          onClick={toggle}
          className={cn(
            'h-9 w-9 rounded-full flex items-center justify-center transition-colors flex-shrink-0',
            'bg-primary text-white hover:bg-primary-dark shadow-sm',
          )}
        >
          {playing ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ms-0.5" />}
        </button>
        <div className="flex-1 flex flex-col gap-1.5">
          <div className="flex items-end gap-[2px] h-[18px]">
            {WAVE_BARS.map((h, i) => (
              <div
                key={i}
                className={cn(
                  'w-[3px] rounded-full transition-colors duration-150',
                  i < playedBars ? 'bg-primary' : 'bg-muted-light/30 dark:bg-muted-dark/30',
                )}
                style={{ height: `${h * 1.6}px` }}
              />
            ))}
          </div>
          <span className="text-[11px] text-muted-light dark:text-muted-dark tabular-nums flex items-center gap-1">
            <Mic className="h-3 w-3" />
            {duration}
          </span>
        </div>
      </div>
      {transcribing && (
        <div className="flex items-center gap-1.5 text-[11px] text-violet-600 dark:text-violet-400">
          <Sparkles className="h-3 w-3 animate-pulse" />
          <span>{t('جاري تحويل الصوت إلى نص...')}</span>
        </div>
      )}
      {transcription && !transcribing && (
        <div className="bg-violet-50 dark:bg-violet-950/30 border border-violet-200/50 dark:border-violet-800/30 rounded-lg px-2.5 py-1.5 text-[12px] leading-relaxed">
          <div className="flex items-center gap-1 text-violet-600 dark:text-violet-400 text-[10px] font-medium mb-0.5">
            <Sparkles className="h-2.5 w-2.5" />
            {t('نص مُحوّل بالذكاء الاصطناعي')}
          </div>
          <p className="text-current">{transcription}</p>
        </div>
      )}
    </div>
  );
}
