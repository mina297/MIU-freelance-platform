import { useLanguage } from "../../i18n/LanguageContext.js";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useAuth } from "../../hooks/useAuth.js";
import RemoteProfilePage from "./RemoteProfilePage.jsx";
import NewReviewPage from "../reviews/NewReviewPage.jsx";
import HelpCenterPage from "../help/HelpCenterPage.jsx";
import HelpArticlePage from "../help/HelpArticlePage.jsx";

export function MyProfileRoute() {
  return <RemoteProfilePage own />;
}
export function StudentProfileRoute({ own = false }) {
  const { studentId } = useParams();
  return (
    <RemoteProfilePage
      key={studentId}
      own={own}
      profileId={studentId}
      expectedRole="STUDENT"
    />
  );
}
export function ClientProfileRoute({ own = false }) {
  const { clientId } = useParams();
  return (
    <RemoteProfilePage
      key={clientId}
      own={own}
      profileId={clientId}
      expectedRole="CLIENT"
    />
  );
}
export function ProfileEditRoute() {
  return <RemoteProfilePage own editing />;
}
export function NewReviewRoute() {
  const { t } = useLanguage();

  const navigate = useNavigate();
  const { session } = useAuth();
  const [params] = useSearchParams();
  return (
    <section className="p-5">
      <h1 className="text-2xl font-bold">{t("Review completed work")}</h1>
      <Link
        to="/client/orders"
        className="inline-flex min-h-11 items-center text-[var(--theme-accent,var(--color-miu-red))] underline"
      >
        {t("My orders")}
      </Link>
      <NewReviewPage
        key={`${session.user.id}:${params.toString()}`}
        studentId={params.get("studentId") || undefined}
        orderId={params.get("orderId") || undefined}
        onBack={() => navigate("/client/orders")}
        onViewReview={(review) =>
          navigate(`/students/${review.targetStudentId}?tab=reviews`)
        }
      />
    </section>
  );
}
export function HelpCenterRoute() {
  const navigate = useNavigate();
  return (
    <HelpCenterPage
      onOpenArticle={(slug) => navigate(`/help/${slug}`)}
      onContactSupport={() => navigate("/support/contact")}
    />
  );
}
export function HelpArticleRoute() {
  const { articleSlug } = useParams();
  const navigate = useNavigate();
  return (
    <HelpArticlePage
      articleSlug={articleSlug}
      onBack={() => navigate("/help")}
      onContactSupport={() => navigate("/support/contact")}
    />
  );
}
