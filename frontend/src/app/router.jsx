import AppErrorBoundary from "../components/feedback/AppErrorBoundary.jsx";
import StandaloneLayout from "../layouts/StandaloneLayout.jsx";
import NavigationProvider from "../components/navigation/NavigationProvider.jsx";
import ApplicationNavigation from "../components/navigation/ApplicationNavigation.jsx";
import { useEffect } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import {
  Link,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
  useLocation,
  useSearchParams,
  matchRoutes,
  Outlet,
} from "react-router-dom";
import StudentDashboard from "../features/dashboards/student/StudentDashboard.jsx";
import ProtectedRoute from "../features/auth/ProtectedRoute.jsx";
import ClientDashboard from "../features/dashboards/client/ClientDashboard.jsx";
import ProjectsCatalogue from "../features/projects/ProjectsCatalogue.jsx";
import ProjectDetails from "../features/projects/ProjectDetails.jsx";
import ProjectCreate from "../features/projects/ProjectCreate.jsx";
import ClientProjects from "../features/projects/ClientProjects.jsx";
import ProposalEntry from "../features/proposals/ProposalEntry.jsx";
import ClientProposals from "../features/proposals/ClientProposals.jsx";
import StudentProposals from "../features/proposals/StudentProposals.jsx";
import StudentProposalEdit from "../features/proposals/StudentProposalEdit.jsx";
import OrderSummary from "../features/orders/OrderSummary.jsx";
import OrdersList from "../features/orders/OrdersList.jsx";
import NotificationsPage from "../features/communication/NotificationsPage.jsx";
import FreelancersCatalogue from "../features/freelancers/FreelancersCatalogue.jsx";
import {
  StudentProfileRoute,
  ClientProfileRoute,
  ProfileEditRoute,
  MyProfileRoute,
  NewReviewRoute,
  HelpCenterRoute,
  HelpArticleRoute,
} from "../features/profiles/Member5Routes.jsx";
import SupportContactPage from "../features/help/SupportContactPage.jsx";
import Recommendations from "../features/recommendations/Recommendations.jsx";
import ServicesCatalogue from "../features/services/ServicesCatalogue.jsx";
import ServiceDetails from "../features/services/ServiceDetails.jsx";
import StudentServices from "../features/services/StudentServices.jsx";
import ServiceForm from "../features/services/ServiceForm.jsx";
import ServiceOrder from "../features/services/ServiceOrder.jsx";
import AppLayout from "../layouts/AppLayout.jsx";
import AuthLayout from "../layouts/AuthLayout.jsx";
import AdminLayout from "../layouts/AdminLayout.jsx";
import { routeConfig } from "./routeConfig.js";
import SuperAdminDashboard from "../features/dashboards/governance/SuperAdminDashboard.jsx";
import LoginPage from "../features/auth/LoginPage.jsx";
import RoleSelectionPage from "../features/auth/RoleSelectionPage.jsx";
import RegisterPage from "../features/auth/RegisterPage.jsx";
import ProfileSetupPage from "../features/profiles/ProfileSetupPage.jsx";
import ProfileWorkPage from "../features/profiles/ProfileWorkPage.jsx";
import ForgotPasswordPage from "../features/auth/ForgotPasswordPage.jsx";
import ResetPasswordPage from "../features/auth/ResetPasswordPage.jsx";
import PublicWebsite from "./PublicWebsite.jsx";
import { publicDestinations } from "./publicDestinations.js";
import LandingPage from "../features/public/LandingPage.jsx";
import AboutPage from "../features/public/AboutPage.jsx";
import HowItWorksPage from "../features/public/HowItWorksPage.jsx";
import HowItWorksSection from "../features/public/components/HowItWorksSection.jsx";
import TermsPage from "../features/public/TermsPage.jsx";
import PrivacyPage from "../features/public/PrivacyPage.jsx";
import LoadingDemoPage from "../features/public/LoadingDemoPage.jsx";
import ErrorDemoPage from "../features/public/ErrorDemoPage.jsx";
import VerifyPage from "../features/verification/VerifyPage.jsx";
import VerifyStatusPage from "../features/verification/VerifyStatusPage.jsx";
import CommitteeVerificationPage from "../features/verification/CommitteeVerificationPage.jsx";
import PaymentsPage from "../features/payments/PaymentsPage.jsx";
import PaymentDetailPage from "../features/payments/PaymentDetailPage.jsx";
import StripeCheckoutPage from "../features/payments/StripeCheckoutPage.jsx";

const layouts = {
  onboarding: <Outlet />,
  standalone: <StandaloneLayout />,
  public: <PublicWebsite />,
  auth: <AuthLayout />,
  app: <AppLayout />,
  admin: <AdminLayout />,
};

function ProjectsCatalogueRoute() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  return (
    <ProjectsCatalogue
      initialCategoryId={params.get("category") ?? ""}
      initialQuery={params.get("q") ?? ""}
      onOpenProject={(projectId) => navigate(`/projects/${projectId}`)}
      onCreateProject={() => navigate("/client/projects/new")}
    />
  );
}

function ProjectDetailsRoute() {
  const navigate = useNavigate();
  const { projectId } = useParams();

  useEffect(() => {
    window.scrollTo(0, 0);
    document.getElementById("project-details-heading")?.focus();
  }, [projectId]);

  return (
    <ProjectDetails
      projectId={projectId}
      onPropose={() => navigate(`/projects/${projectId}/propose`)}
      onBack={() => navigate("/projects")}
    />
  );
}

const featurePages = {
  "/profile/setup/work": <ProfileWorkPage />,
  "/profile/setup": <ProfileSetupPage />,
  "/SuperAdmin": <SuperAdminDashboard />,
  "/admin": <SuperAdminDashboard />,
  "/verify/pending": <VerifyStatusPage />,
  "/verify": <VerifyPage />,
  "/committee/verification": <CommitteeVerificationPage />,
  "/payments": <PaymentsPage />,
  "/payments/:orderId": <PaymentDetailPage />,
  "/payments/:orderId/checkout": <StripeCheckoutPage />,
  "/client/dashboard": <ClientDashboard />,
  "/student/dashboard": <StudentDashboard />,
  "/students/:studentId": <StudentProfileRoute />,
  "/clients/:clientId": <ClientProfileRoute />,
  "/profile/edit": <ProfileEditRoute />,
  "/profile": <MyProfileRoute />,
  "/reviews/new": <NewReviewRoute />,
  "/help": <HelpCenterRoute />,
  "/help/:articleSlug": <HelpArticleRoute />,
  "/support/contact": <SupportContactPage />,
  "/": <LandingPage />,
  "/freelancers": <FreelancersCatalogue />,
  "/recommendations": <Recommendations />,
  "/services": <ServicesCatalogue />,
  "/services/:serviceId": <ServiceDetails />,
  "/services/:serviceId/order": <ServiceOrder />,
  "/student/services": <StudentServices />,
  "/student/services/new": <ServiceForm />,
  "/student/services/:serviceId/edit": <ServiceForm />,
  "/about": <AboutPage destinations={publicDestinations} />,
  "/how-it-works": (
    <HowItWorksPage
      destinations={publicDestinations}
      howItWorks={<HowItWorksSection />}
    />
  ),
  "/terms": (
    <TermsPage
      destinations={publicDestinations}
      agreementAnchor="user-agreement"
    />
  ),
  "/privacy": <PrivacyPage destinations={publicDestinations} />,
  "/loading-demo": <LoadingDemoPage />,
  "/error-demo": <ErrorDemoPage />,
  "/projects/:projectId/propose": <ProposalEntry />,
  "/student/proposals": <StudentProposals />,
  "/student/proposals/:proposalId/edit": <StudentProposalEdit />,
  "/projects": <ProjectsCatalogueRoute />,
  "/client/projects/new": <ProjectCreate />,
  "/client/projects": <ClientProjects />,
  "/client/projects/:projectId/proposals": <ClientProposals />,
  "/orders/:orderId": <OrderSummary />,
  "/client/orders": <OrdersList role="client" />,
  "/student/orders": <OrdersList role="student" />,
  "/notifications": <NotificationsPage />,
  "/client/projects/:projectId/edit": <ProjectCreate />,
  "/projects/:projectId": <ProjectDetailsRoute />,
  "/login": <LoginPage />,
  "/register/role": <RoleSelectionPage />,
  "/register": <RegisterPage />,
  "/forgot-password": <ForgotPasswordPage />,
  "/reset-password": <ResetPasswordPage />,
};

// Old checkout / escrow / client-payments addresses now lead to the one Payments & escrow page.
function LegacyOrderPaymentRedirect() {
  const { orderId } = useParams();
  return <Navigate replace to={`/payments/${encodeURIComponent(orderId)}`} />;
}
const LEGACY_PAYMENT_PATHS = ["/client/payments", "/client/payments/overview", "/Checkout", "/checkout"];

function RouteRecovery({ path }) {
  const { t } = useLanguage();
  const { state } = useLocation();

  if (!["/access-denied", "/session-expired", "*"].includes(path)) return null;
  return (
    <div className="mt-5 flex flex-wrap gap-4">
      <Link className="underline underline-offset-4" to="/">
        {t("Home")}
      </Link>
      {path === "/session-expired" && (
        <Link className="underline underline-offset-4" to="/login" state={state}>
          {t("Sign in")}
        </Link>
      )}
      <Link className="underline underline-offset-4" to="/help">
        {t("Help Center")}
      </Link>
    </div>
  );
}

export default function AppRouter() {
  const { t } = useLanguage();
  const { pathname } = useLocation();
  useEffect(() => {
    const title =
      matchRoutes(routeConfig, pathname)?.at(-1)?.route.title ??
      "Page not found";
    document.title = `${t(title)} | MIU Freelance`;
  }, [pathname, t]);
  return (
    <NavigationProvider><ApplicationNavigation><Routes>
      {Object.entries(layouts).map(([layout, element]) => (
        <Route key={layout} element={element}>
          {routeConfig
            .filter((route) => route.layout === layout)
            .map((route) => (
              <Route
                key={route.path}
                path={route.path}
                caseSensitive={route.caseSensitive}
                element={
                  <ProtectedRoute route={route}>
                    <AppErrorBoundary>{featurePages[route.path] ?? (
                      <section className="premium-route-placeholder space-y-3">
                        <h1 className="text-2xl font-bold">{t(route.title)}</h1>
                        <p>
                          {t(
                            route.message ??
                              "Planned feature — routing placeholder only. This screen does not implement the feature workflow.",
                          )}
                        </p>
                        <RouteRecovery path={route.path} />
                      </section>
                    )}</AppErrorBoundary>
                  </ProtectedRoute>
                }
              />
            ))}
        </Route>
      ))}
      {LEGACY_PAYMENT_PATHS.map((path) => (
        <Route key={path} path={path} element={<Navigate replace to="/payments" />} />
      ))}
      {["/checkout/:orderId", "/escrow/:orderId"].map((path) => (
        <Route key={path} path={path} element={<LegacyOrderPaymentRedirect />} />
      ))}
    </Routes></ApplicationNavigation></NavigationProvider>
  );
}
