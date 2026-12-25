import {
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { AuthContext } from "../../contexts/AuthContext.js";
import { ApplicationShellContext } from "../../components/navigation/NavigationContext.js";
import { ownsProfile } from "./utils/profileOwnership.js";
import { reviewClientAllowed, reviewStore } from "../reviews/reviewStore.js";
import ReviewFormModal from "../reviews/components/ReviewFormModal.jsx";
import CompletedJobsSection from "./components/CompletedJobsSection.jsx";
import PortfolioSection from "./components/PortfolioSection.jsx";
import ProfileHeader from "./components/ProfileHeader.jsx";
import StudentProfileOverview, {
  SkillsCard,
  EducationCard,
  ExperienceCard,
} from "./components/StudentProfileOverview.jsx";
import "./studentProfile.css";
import {
  ProfileLoadingState,
  ProfileNotFoundState,
} from "./components/ProfileStates.jsx";
import ProfileTabs from "./components/ProfileTabs.jsx";
import ReviewsSection from "./components/ReviewsSection.jsx";
import { DEFAULT_STUDENT_PROFILE_ID } from "./constants.js";
import { useStudentProfile } from "./hooks/useStudentProfile.js";
import FreelancerSettings from "./FreelancerSettings.jsx";
import { publicProfileVisibility } from "./freelancerSettingsModel.js";
import { isServerProfileId } from "./utils/remoteStudentProfile.js";
import { usePublicStudentSummary } from "./hooks/usePublicStudentSummary.js";
import { fetchStudentReviews, toProfileRatingSummary } from "./api/studentSummaryApi.js";
import { useProfileRobots } from "./hooks/useProfileRobots.js";

/** Student profile overview, portfolio, qualifications and review tabs. */
export default function StudentProfilePage({
  studentId = DEFAULT_STUDENT_PROFILE_ID,
  viewerMode = "visitor",
  initialTabId = "about",
  onContact,
  onEditProfile,
  onViewPublicProfile,
  onLeaveReview,
  simulateDelay = true,
  settingsSection,
  onSettingsSectionChange,
  onBackToProfile,
}) {
  const auth = useContext(AuthContext);
  const { t } = useLanguage();
  const shellRef = useRef(null);
  const wasSettingsOpen = useRef(false);
  const Content = useContext(ApplicationShellContext) ? "main" : "div";
  useSyncExternalStore(
    reviewStore.subscribe,
    reviewStore.getSnapshot,
    reviewStore.getSnapshot,
  );
  const [activeTabId, setActiveTabId] = useState(initialTabId || "about");
  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [reviewRefreshKey, setReviewRefreshKey] = useState(0);
  const [settingsVisited, setSettingsVisited] = useState(
    Boolean(settingsSection),
  );
  const {
    status,
    data,
    error: refreshError,
  } = useStudentProfile(studentId, {
    simulateDelay,
    refreshKey: reviewRefreshKey,
    own:
      viewerMode === "owner" &&
      ownsProfile(auth?.session, studentId, "student"),
  });
  const isOwner =
    viewerMode === "owner" && ownsProfile(auth?.session, studentId, "student");
  // Server profiles get their rating from the public summary (real reviews); demo
  // profiles keep their local rating. Until it loads, the stored zero is shown.
  const summary = usePublicStudentSummary(studentId, {
    enabled: isServerProfileId(studentId),
  });
  const publicReviews = usePublicStudentSummary(studentId, {
    enabled: isServerProfileId(studentId) && activeTabId === "reviews",
    fetcher: fetchStudentReviews,
  });
  useProfileRobots(!isOwner && data?.profile?.searchIndexable === true);
  const settingsOpen = isOwner && Boolean(settingsSection);
  useEffect(() => {
    if (settingsOpen)
      shellRef.current?.querySelector("[data-settings-title]")?.focus();
    else if (wasSettingsOpen.current)
      shellRef.current
        ?.querySelector(".profile-hero__actions button:last-child")
        ?.focus();
    wasSettingsOpen.current = settingsOpen;
  }, [settingsOpen]);

  if (status === "loading") {
    return (
      <Content className="w-full bg-surface-page px-5 py-8 sm:px-8 md:px-[120px] md:pb-16 md:pt-8">
        <ProfileLoadingState />
      </Content>
    );
  }

  if (status === "error")
    return (
      <Content className="p-6">
        <p role="alert">{t("Could not load your profile. Try again later.")}</p>
        <button
          type="button"
          className="profile-action"
          onClick={() => setReviewRefreshKey((key) => key + 1)}
        >
          {t("Retry")}
        </button>
      </Content>
    );

  if (status === "not_found" || !data) {
    return (
      <Content className="w-full bg-surface-page px-5 py-8 sm:px-8 md:px-[120px] md:pb-16 md:pt-8">
        <ProfileNotFoundState studentId={studentId} />
      </Content>
    );
  }

  const {
    profile: originalProfile,
    portfolioItems,
    reviews,
    completedProjects,
  } = data;
  const visibility = isServerProfileId(studentId)
    ? {
        publicProfile: true,
        showRate: true,
        showOnline: true,
        showContact: true,
        clientMessages:
          originalProfile.allowClientMessages && Boolean(onContact),
      }
    : publicProfileVisibility(studentId);
  if (!isOwner && !visibility.publicProfile) {
    return (
      <Content className="student-profile-page">
        <div className="student-profile-shell">
          <p role="status">
            {t("This profile is private in this local preview.")}
          </p>
        </div>
      </Content>
    );
  }
  const ratedProfile =
    summary.status === "ready"
      ? {
          ...originalProfile,
          ratingSummary: toProfileRatingSummary(summary.data.ratingSummary),
        }
      : originalProfile;
  const profile = isOwner
    ? ratedProfile
    : {
        ...ratedProfile,
        rateEGP: visibility.showRate ? ratedProfile.rateEGP : null,
        availability: visibility.showOnline ? ratedProfile.availability : "",
        links: visibility.showContact ? ratedProfile.links : [],
      };

  function handleLeaveReview() {
    if (onLeaveReview) {
      onLeaveReview();
      return;
    }
    setReviewModalOpen(true);
  }

  return (
    <Content className="student-profile-page">
      <div className="student-profile-shell" ref={shellRef}>
        {refreshError && (
          <p role="alert" className="settings-error">
            {t(
              "Could not refresh your profile. Showing previously loaded data.",
            )}{" "}
            <button
              type="button"
              className="profile-text-action"
              onClick={() => setReviewRefreshKey((key) => key + 1)}
            >
              {t("Retry")}
            </button>
          </p>
        )}
        {!settingsOpen && (
          <ProfileHeader
            profile={profile}
            onViewPublicProfile={isOwner ? onViewPublicProfile : undefined}
            onEditProfile={
              isOwner
                ? () => {
                    setSettingsVisited(true);
                    onEditProfile?.();
                  }
                : undefined
            }
            onContact={
              isOwner || !visibility.clientMessages
                ? undefined
                : (onContact ??
                  (() => {
                    window.alert(
                      "Contact is a mock integration callback. Messaging is owned by other modules.",
                    );
                  }))
            }
            contactLabel={isOwner ? "Owner view" : "Contact"}
          />
        )}

        {isOwner &&
          onSettingsSectionChange &&
          (settingsVisited || settingsOpen) && (
            <div hidden={!settingsOpen}>
              <FreelancerSettings
                profile={profile}
                section={settingsSection || "account"}
                onSectionChange={onSettingsSectionChange}
                onBack={() => {
                  setSettingsVisited(true);
                  onBackToProfile?.();
                }}
                onProfileSaved={() => setReviewRefreshKey((key) => key + 1)}
              />
            </div>
          )}
        <div hidden={settingsOpen} key={reviewRefreshKey}>
          <div className="student-profile-tabs">
            <ProfileTabs
              activeTabId={activeTabId}
              onTabSelect={setActiveTabId}
            />
          </div>
          {activeTabId === "about" && (
            <div
              role="tabpanel"
              id="profile-panel-about"
              aria-labelledby="profile-tab-about"
            >
              <StudentProfileOverview
                profile={profile}
                studentId={studentId}
                isOwner={isOwner}
                reviews={reviews}
                onSelectTab={setActiveTabId}
              />
            </div>
          )}
          {activeTabId === "skills" && (
            <div
              role="tabpanel"
              id="profile-panel-skills"
              aria-labelledby="profile-tab-skills"
            >
              <SkillsCard skills={profile.skills} />
            </div>
          )}
          {activeTabId === "experience" && (
            <div
              role="tabpanel"
              id="profile-panel-experience"
              aria-labelledby="profile-tab-experience"
            >
              <ExperienceCard profile={profile} />
            </div>
          )}
          {activeTabId === "education" && (
            <div
              role="tabpanel"
              id="profile-panel-education"
              aria-labelledby="profile-tab-education"
            >
              <EducationCard profile={profile} />
            </div>
          )}

          {activeTabId === "portfolio" ? (
            <div
              role="tabpanel"
              id="profile-panel-portfolio"
              aria-labelledby="profile-tab-portfolio"
            >
              <PortfolioSection
                key={studentId}
                studentId={studentId}
                items={portfolioItems}
                isOwner={isOwner}
              />
            </div>
          ) : null}

          {activeTabId === "reviews" ? (
            <div
              role="tabpanel"
              id="profile-panel-reviews"
              aria-labelledby="profile-tab-reviews"
            >
              <ReviewsSection
                ratingSummary={profile.ratingSummary}
                reviews={publicReviews.data ?? reviews}
                status={publicReviews.status}
                isOwner={isOwner}
                onLeaveReview={
                  !isOwner && reviewClientAllowed(auth?.session)
                    ? handleLeaveReview
                    : undefined
                }
              />
            </div>
          ) : null}

          {activeTabId === "completed-jobs" ? (
            <div
              role="tabpanel"
              id="profile-panel-completed-jobs"
              aria-labelledby="profile-tab-completed-jobs"
            >
              <CompletedJobsSection
                projects={completedProjects}
                isOwner={isOwner}
              />
            </div>
          ) : null}
        </div>
      </div>

      <ReviewFormModal
        open={reviewModalOpen}
        onClose={() => setReviewModalOpen(false)}
        defaultStudentId={studentId}
        onSuccess={() => setReviewRefreshKey((key) => key + 1)}
        onViewReview={() => {
          setReviewRefreshKey((key) => key + 1);
          setActiveTabId("reviews");
        }}
      />
    </Content>
  );
}
