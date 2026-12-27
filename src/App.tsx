import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from '@components/layout/AppShell';
import { ProtectedRoute } from '@components/layout/ProtectedRoute';
import { AdminShell } from '@components/admin/AdminShell';
import '@/store/useAiAgentsStore';
import { getAppMode } from '@/utils/mode';

// Client-side pages
const Login = lazy(() => import('@pages/Login'));
const SignUp = lazy(() => import('@pages/SignUp'));
const ForgotPassword = lazy(() => import('@pages/ForgotPassword'));
const ResetPassword = lazy(() => import('@pages/ResetPassword'));
const Overview = lazy(() => import('@pages/Overview'));
const Inbox = lazy(() => import('@pages/Inbox'));
const Contacts = lazy(() => import('@pages/Contacts'));
const Campaigns = lazy(() => import('@pages/Campaigns'));
const CampaignTemplates = lazy(() => import('@pages/CampaignTemplates'));
const Team = lazy(() => import('@pages/Team'));
const AgentDetail = lazy(() => import('@pages/AgentDetail'));
const Roles = lazy(() => import('@pages/Roles'));
const AiAgentEditor = lazy(() => import('@/pages/AiAgentEditor'));
const Channels = lazy(() => import('@pages/Channels'));
const ChannelDetail = lazy(() => import('@pages/ChannelDetail'));
const Departments = lazy(() => import('@pages/Departments'));
const Reports = lazy(() => import('@pages/Reports'));
const Settings = lazy(() => import('@pages/Settings'));
const Subscribe = lazy(() => import('@pages/Subscribe'));
const AIBalanceCheckout = lazy(() => import('@pages/AIBalanceCheckout'));
const Billing = lazy(() => import('@pages/Billing'));
const Referral = lazy(() => import('@pages/Referral'));
const Numbers = lazy(() => import('@pages/Numbers'));
const IvrEditor = lazy(() => import('@/pages/IvrEditor'));
const NumbersCheckout = lazy(() => import('@pages/NumbersCheckout'));
const NumbersBuy = lazy(() => import('@pages/NumbersBuy'));
const NumberDetail = lazy(() => import('@pages/NumberDetail'));
const Developers = lazy(() => import('@pages/Developers'));
const Integrations = lazy(() => import('@pages/Integrations'));
const IntegrationDetail = lazy(() => import('@pages/IntegrationDetail'));
const IntegrationWizard = lazy(() => import('@pages/IntegrationWizard'));
const Assistant = lazy(() => import('@pages/Assistant'));
const ChatTemplates = lazy(() => import('@pages/ChatTemplates'));
const ChatTemplateEditor = lazy(() => import('@pages/ChatTemplateEditor'));
const Notifications = lazy(() => import('@pages/Notifications'));
const AISettings = lazy(() => import('@pages/AISettings'));
const KnowledgeBase = lazy(() => import('@pages/KnowledgeBase'));
const Feedback = lazy(() => import('@pages/Feedback'));
const RatingPublic = lazy(() => import('@pages/RatingPublic'));

// Admin pages
const AdminDashboard = lazy(() => import('@pages/admin/Dashboard'));
const AdminClients = lazy(() => import('@pages/admin/Clients'));
const AdminPlans = lazy(() => import('@pages/admin/Plans'));
const AdminPlanRequests = lazy(() => import('@pages/admin/PlanRequests'));
const AdminFinance = lazy(() => import('@pages/admin/Finance'));
const AdminPayments = lazy(() => import('@pages/admin/Payments'));
const AdminReports = lazy(() => import('@pages/admin/Reports'));
const AdminSettings = lazy(() => import('@pages/admin/Settings'));

function PageLoader(): JSX.Element {
  return (
    <div className="flex items-center justify-center h-screen p-12">
      <div className="h-10 w-10 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </div>
  );
}

export default function App(): JSX.Element {
  const mode = getAppMode();

  if (mode === 'admin') {
    return (
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route
            element={
              <ProtectedRoute>
                <AdminShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<AdminDashboard />} />
            <Route path="/clients" element={<AdminClients />} />
            <Route path="/plans" element={<AdminPlans />} />
            <Route path="/plan-requests" element={<AdminPlanRequests />} />
            <Route path="/finance" element={<AdminFinance />} />
            <Route path="/payments" element={<AdminPayments />} />
            <Route path="/reports" element={<AdminReports />} />
            <Route path="/settings" element={<AdminSettings />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </Suspense>
    );
  }

  // Client mode
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/feedback/:token" element={<RatingPublic />} />
        <Route path="/rate" element={<RatingPublic />} />
        <Route
          element={
            <ProtectedRoute>
              <AppShell />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/overview" replace />} />
          <Route path="/inbox" element={<Inbox />} />
          <Route path="/overview" element={<Overview />} />
          <Route path="/contacts" element={<Contacts />} />
          <Route path="/channels" element={<Channels />} />
          <Route path="/channels/:type" element={<ChannelDetail />} />
          <Route path="/departments" element={<Departments />} />
          <Route path="/campaigns" element={<Campaigns />} />
          <Route path="/campaigns/templates" element={<CampaignTemplates />} />
          <Route path="/saved-replies" element={<Navigate to="/settings?tab=savedReplies" replace />} />
          <Route path="/templates" element={<Navigate to="/settings?tab=savedReplies" replace />} />
          <Route path="/team" element={<Team />} />
          <Route path="/team/roles" element={<Roles />} />
          <Route path="/team/ai/:id" element={<AiAgentEditor />} />
          <Route path="/team/:agentId" element={<AgentDetail />} />
          <Route path="/numbers" element={<Numbers />} />
          <Route path="/numbers/ivr/:id" element={<IvrEditor />} />
          <Route path="/numbers/checkout" element={<NumbersCheckout />} />
          <Route path="/numbers/buy" element={<NumbersBuy />} />
          <Route path="/numbers/:id" element={<NumberDetail />} />
          <Route path="/integrations" element={<Integrations />} />
          <Route path="/integrations/new" element={<IntegrationWizard />} />
          <Route path="/integrations/:id" element={<IntegrationDetail />} />
          <Route path="/integrations/:id/edit" element={<IntegrationWizard />} />
          <Route path="/widget" element={<Navigate to="/channels/widget" replace />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/subscribe" element={<Subscribe />} />
          <Route path="/ai-settings/checkout" element={<AIBalanceCheckout />} />
          <Route path="/billing" element={<Billing />} />
          <Route path="/referral" element={<Referral />} />
          <Route path="/developers" element={<Developers />} />
          <Route path="/assistant" element={<Assistant />} />
          <Route path="/chat-templates" element={<ChatTemplates />} />
          <Route path="/chat-templates/:id" element={<ChatTemplateEditor />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/ai-settings" element={<AISettings />} />
          <Route path="/ai-balance" element={<Navigate to="/ai-settings?tab=usage&source=balance" replace />} />
          <Route path="/knowledge-base" element={<KnowledgeBase />} />
          <Route path="/feedback" element={<Feedback />} />
          <Route path="/rating" element={<Navigate to="/reports#ratings" replace />} />
          <Route path="/tags" element={<Navigate to="/settings?tab=tags" replace />} />
          <Route path="*" element={<Navigate to="/overview" replace />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
