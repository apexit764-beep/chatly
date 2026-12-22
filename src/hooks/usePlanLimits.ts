import { useMemo } from 'react';
import { useDataStore } from '@/store/useDataStore';
import { useAdminStore } from '@/store/useAdminStore';
import { billableRequests, useDeveloperStore } from '@/store/useDeveloperStore';
// ⚠️ مؤقّت — وضع تصوير الفيديو
import { VIDEO_DEMO } from '@/config/videoDemo';
import { runningChannels, seatedAgents } from '@/utils/planDowngrade';
import type { Conversation } from '@/types';
import { aiAgentLimit } from '@/utils/aiAgents';

const CURRENT_CLIENT_ID = 'client_1';

export interface PlanLimitState {
  /** بلغ عدد المحادثات حصة الباقة */
  conversationsReached: boolean;
  /** بلغ عدد الحسابات المربوطة حد الباقة */
  channelsReached: boolean;
  /** بلغ عدد الموظفين حد الباقة */
  agentsReached: boolean;
  /** الموظفون الأذكياء: المستخدم والحد (`-1` بلا حد) وبلوغه */
  aiAgentsUsed: number;
  aiAgentsLimit: number;
  aiAgentsReached: boolean;
  /** المحادثات التي تجاوزت الحصة — تُقفل بصرياً في صندوق الوارد */
  lockedConversationIds: Set<string>;
  /** رسائل التحقق المُستهلكة من الحصة هذا الشهر — المفاتيح الحقيقية فقط */
  otpUsed: number;
  /** حصة الباقة من رسائل التحقق: `-1` بلا حد، و`0` لا تتضمّن الخدمة */
  otpLimit: number;
  /** بلغ استهلاك رسائل التحقق حصة الباقة */
  otpReached: boolean;
}

/** `-1` في الباقة يعني بلا حد، فلا يُبلَغ أبداً. */
const reached = (count: number, limit: number): boolean => limit !== -1 && count >= limit;

/** بداية المحادثة: أول رسالة فيها، وإلا آخر نشاط لها. */
const startedAt = (c: Conversation): number =>
  new Date(c.messages[0]?.timestamp ?? c.lastMessageAt).getTime();

const monthsBetween = (from: Date, to: Date): number =>
  (to.getFullYear() - from.getFullYear()) * 12 + (to.getMonth() - from.getMonth());

/**
 * بداية نافذة الحصة الشهرية الجارية.
 *
 * حصة المحادثات شهرية، بينما دورة الاشتراك قد تكون سنوية، فلا تصلح
 * `currentPeriodStart` وحدها: في اشتراك سنوي تبقى بعيدة أحد عشر شهراً.
 * لذا تُقدَّم بداية الدورة شهراً شهراً حتى آخر موعد مرّ — محسوبةً من الأصل
 * في كل مرة لا بتراكم الإضافة، حتى لا ينزلق اليوم مع اختلاف أطوال الشهور.
 */
function quotaWindowStart(periodStart: string): number {
  const start = new Date(periodStart);
  const now = new Date();
  if (Number.isNaN(start.getTime()) || start >= now) return start.getTime();

  const advanced = (months: number): Date => {
    const d = new Date(start);
    d.setMonth(start.getMonth() + months);
    return d;
  };
  let n = monthsBetween(start, now);
  // لم يحِن بعدُ يومُ التجديد من هذا الشهر، فالنافذة الجارية هي السابقة.
  if (advanced(n) > now) n -= 1;
  return advanced(n).getTime();
}

/**
 * حدود الباقة مقابل الاستهلاك الفعلي.
 *
 * الاستهلاك يُقرأ من البيانات الحقيقية (المحادثات والحسابات والموظفون) لا من
 * العدادات المخزّنة في سجل العميل، لأن ما يراه المستخدم ويضيف إليه هو الأول.
 */
export function usePlanLimits(): PlanLimitState {
  const conversations = useDataStore((s) => s.conversations);
  const channels = useDataStore((s) => s.channels);
  const agents = useDataStore((s) => s.agents);
  const clients = useAdminStore((s) => s.clients);
  const plans = useAdminStore((s) => s.plans);
  const subscriptions = useAdminStore((s) => s.subscriptions);
  const otpRequests = useDeveloperStore((s) => s.requests);

  return useMemo(() => {
    const client = clients.find((c) => c.id === CURRENT_CLIENT_ID);
    const plan = plans.find((p) => p.id === client?.planId);
    if (!plan) {
      return {
        conversationsReached: false,
        channelsReached: false,
        agentsReached: false,
        aiAgentsUsed: 0,
        aiAgentsLimit: 0,
        aiAgentsReached: true,
        lockedConversationIds: new Set<string>(),
        otpUsed: 0,
        otpLimit: 0,
        otpReached: false,
      };
    }

    const convLimit = plan.limits.conversations;

    // حصة المحادثات شهرية وتُصفَّر مع كل دورة، فلا يُحتسب إلا ما بدأ داخل
    // النافذة الجارية. بغير اشتراك تُحتسب كلها، إبقاءً على سلوك ما قبل الدورات.
    const sub =
      subscriptions.find((s) => s.clientId === CURRENT_CLIENT_ID && s.status === 'active') ??
      subscriptions.find((s) => s.clientId === CURRENT_CLIENT_ID);
    const windowStart = sub ? quotaWindowStart(sub.currentPeriodStart) : -Infinity;
    const inWindow = conversations.filter((c) => startedAt(c) >= windowStart);

    // الأقدم يبقى مفتوحاً والزائد عن الحصة يُقفل، فالقفل يقع على الجديد.
    const overQuota =
      convLimit === -1
        ? []
        : [...inWindow].sort((a, b) => startedAt(a) - startedAt(b)).slice(convLimit);

    // حصة رسائل التحقق شهرية كحصة المحادثات، فتُقرأ في النافذة نفسها. ولا
    // يُحتسب إلا ما جاء من مفتاح حقيقي: المفاتيح التجريبية مجانية.
    const otpLimit = plan.limits.otpMessages;
    const otpUsed = billableRequests(otpRequests, windowStart).length;

    return {
      conversationsReached: reached(inWindow.length, convLimit),
      // ⚠️ مؤقّت — وضع تصوير الفيديو: البيانات التجريبية تحمل ٨ قنوات بينما
      // حدّ الباقة ٣، فكل ربط جديد يصطدم بنافذة «انتهت حدود الباقة» ويقطع
      // اللقطة. يُرفع الحاجز أثناء التصوير فقط. انظر src/config/videoDemo.ts
      channelsReached: VIDEO_DEMO ? false : reached(runningChannels(channels).length, plan.limits.channels),
      // Staff and channels a downgrade stopped hold no seat until an upgrade brings them back.
      agentsReached: reached(seatedAgents(agents).length, plan.limits.agents),
      aiAgentsUsed: agents.filter((a) => a.isAi).length,
      aiAgentsLimit: aiAgentLimit(plan),
      aiAgentsReached: reached(agents.filter((a) => a.isAi).length, aiAgentLimit(plan)),
      lockedConversationIds: new Set(overQuota.map((c) => c.id)),
      otpUsed,
      otpLimit,
      // باقة بلا خدمة (`0`) مبلوغةٌ دائماً — لا حصة فيها أصلاً.
      otpReached: otpLimit === 0 || reached(otpUsed, otpLimit),
    };
  }, [conversations, channels, agents, clients, plans, subscriptions, otpRequests]);
}
