import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { IconSidebar } from './IconSidebar';
import { SectionSidebar } from './SectionSidebar';
import { TopHeader } from './TopHeader';
import { OnboardingModal } from '@components/onboarding/OnboardingModal';
import { Toast } from '@components/ui';
import { SupportChat } from '@components/support/SupportChat';
import { AssistantPanel } from '@components/assistant/AssistantPanel';
import { SubscriptionExpiredModal } from '@components/billing/SubscriptionExpiredModal';
import { TrialExpiredModal } from '@components/billing/TrialExpiredModal';
import { TrialBanner } from '@components/billing/TrialBanner';
import { useUIStore } from '@/store/useUIStore';
import { useLiveSimulator } from '@/hooks/useLiveSimulator';
import { useAiQuestionsTimer } from '@/hooks/useAiQuestionsTimer';
import { PhonePush } from '@components/aiQuestions/PhonePush';
import { CustomerChatPanel } from '@components/aiQuestions/CustomerChatPanel';
import { InternalCallWidget } from '@components/internalCalls/InternalCallWidget';
import { useAutoClose } from '@/hooks/useAutoClose';
import { useScheduledCampaigns } from '@/hooks/useScheduledCampaigns';
import { usePlanChangeScheduler } from '@/hooks/usePlanChangeScheduler';
import { getAppMode } from '@/utils/mode';
import { useEffect } from 'react';
import { useAuthStore } from '@/store/useAuthStore';
import { useDataStore } from '@/store/useDataStore';
import { usePermission } from '@/hooks/usePermission';
import { Footer } from './Footer';

export function AppShell(): JSX.Element {
  const location = useLocation();
  const isInbox = location.pathname.startsWith('/inbox');
  // Pages that size themselves to the window (a chat composer pinned to the bottom)
  // instead of scrolling inside <main>.
  const fillsViewport = isInbox || location.pathname.startsWith('/assistant');
  // «المطورين» console of its own: opened from the header, full width, no sidebars.
  const devConsole = location.pathname.startsWith('/developers');
  const inboxFocus = useUIStore((s) => s.inboxFocus);
  // Focus mode only applies on the inbox page
  const focused = isInbox && inboxFocus;
  // Drives live activity (new messages, notifications, AI replies)
  useLiveSimulator();
  // «أسئلة تحتاج إجابة»: hands a waiting conversation to a person once its wait runs out
  useAiQuestionsTimer();
  // Closes idle conversations after the auto-close period in Settings › Conversations
  useAutoClose();
  // Sends due scheduled campaigns, failing those whose template is no longer approved
  useScheduledCampaigns();
  // Reminds before a scheduled downgrade and carries it out on the day
  usePlanChangeScheduler();
  // The signed-in staff member is "me" across the panel (assigned to me, closed by me).
  const agentId = useAuthStore((s) => s.user?.agentId);
  useEffect(() => {
    useDataStore.setState({ currentUserId: agentId ?? 'a1' });
  }, [agentId]);
  // The trial and subscription are the account owner's business, not every seat's.
  const { has } = usePermission();
  return (
    <div className="flex flex-col h-screen overflow-hidden bg-bg-light dark:bg-bg-dark text-[14px] text-[#111827] dark:text-[#F1F5F9]">
      <div className="flex flex-1 min-h-0">
        {!focused && !devConsole && <IconSidebar />}
        {!focused && !devConsole && <SectionSidebar />}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {!focused && <TopHeader />}
          <main className={fillsViewport ? 'flex-1 overflow-hidden min-h-0 flex flex-col' : 'flex-1 overflow-y-auto overflow-x-hidden'}>
            {/* داخل المحتوى أعلى عنوان الصفحة، خارج انتقال الصفحات فلا يومض
                مع كل تنقّل. هامشه بحشو الصفحات نفسه، وحشو الصفحة العلويّ هو
                الفاصل بينه وبين العنوان. */}
            {getAppMode() === 'client' && has('billing.view') && <TrialBanner className={isInbox ? 'px-2 pt-2' : 'px-4 lg:px-6 pt-4 lg:pt-6'} />}
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className={fillsViewport ? 'flex-1 min-h-0' : 'h-full'}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </main>
          {!isInbox && getAppMode() === 'client' && <Footer />}
        </div>
      </div>
      <PhonePush />
      <CustomerChatPanel />
      <InternalCallWidget />
      {/* Setting up the company is the owner's job, not every seat's. */}
      {has('settings.edit') && <OnboardingModal />}
      <Toast />
      {getAppMode() === 'client' && <AssistantPanel />}
      {/* The assistant page is itself a chat; a second floating bot over its composer only confuses. */}
      {getAppMode() === 'client' && !fillsViewport && <SupportChat />}
      {getAppMode() === 'client' && <SubscriptionExpiredModal />}
      {getAppMode() === 'client' && <TrialExpiredModal />}
    </div>
  );
}
