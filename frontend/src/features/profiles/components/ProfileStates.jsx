import { RefreshCw, UserRoundX, WifiOff } from "lucide-react";
import { useLanguage } from "../../../i18n/LanguageContext.js";
/**
 * Loading / empty / not-found states for profile pages.
 */

export function ProfileLoadingState() {
  const { t } = useLanguage();

  return (
    <div
      className="flex w-full flex-col gap-6"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">{t("Loading profile")}</span>
      <div className="h-4 w-48 animate-pulse rounded bg-border-soft" />
      <div className="h-[180px] w-full animate-pulse rounded-panel bg-border-soft" />
      <div className="h-12 w-full animate-pulse rounded bg-border-soft" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="h-72 animate-pulse rounded-panel bg-border-soft" />
        <div className="h-72 animate-pulse rounded-panel bg-border-soft" />
      </div>
    </div>
  );
}

export function ProfileNotFoundState({ studentId }) {
  const { t } = useLanguage();

  return (
    <div
      className="rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-8 text-center shadow-[var(--shadow-panel)]"
      role="alert"
    >
      <h2 className="text-xl font-semibold text-miu-black">
        {t("Profile not found")}
      </h2>
      <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
        {t("No student profile matches")}
        {studentId ? (
          <>
            {" "}
            <span className="font-medium text-miu-black">{studentId}</span>
          </>
        ) : (
          t(" the requested ID")
        )}
        {t(". Check the ID or try a demo profile such as")}{" "}
        <span className="font-medium text-miu-black">{t("student_001")}</span>{" "}
        {t("or")}{" "}
        <span className="font-medium text-miu-black">{t("student_002")}</span>.
      </p>
    </div>
  );
}

export function ProfileEmptyState({ message = "Nothing to show yet." }) {
  return (
    <div className="rounded-panel border border-dashed border-border-soft bg-[var(--theme-surface,#fff)] p-8 text-center">
      <p className="text-sm text-ink-secondary">{message}</p>
    </div>
  );
}

const STATE_CARD =
  "mx-auto flex w-full max-w-[640px] flex-col items-center gap-3 rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-8 text-center shadow-[var(--shadow-panel)]";
const STATE_ICON =
  "mb-1 flex size-14 items-center justify-center rounded-full bg-[var(--profile-soft,#fbeff1)] text-[var(--theme-accent,var(--color-miu-red))]";

/** Shown for a missing or unpublished profile. Never reveals which, or echoes the ID. */
export function ProfileUnavailableState({ onBack }) {
  const { t } = useLanguage();

  return (
    <div className={STATE_CARD} role="alert" data-profile-state="unavailable">
      <span className={STATE_ICON} aria-hidden="true">
        <UserRoundX className="size-7" />
      </span>
      <h2 className="text-xl font-semibold text-miu-black">
        {t("Profile unavailable")}
      </h2>
      <p className="max-w-[46ch] text-sm leading-relaxed text-ink-secondary">
        {t(
          "This student profile is not available. It may not exist or may not be public.",
        )}
      </p>
      {onBack ? (
        <button
          type="button"
          className="profile-action profile-action--primary mt-2"
          onClick={onBack}
        >
          {t("Browse freelancers")}
        </button>
      ) : null}
    </div>
  );
}

/** Shown when the request itself failed, with a retry. */
export function ProfileRequestFailedState({ onRetry }) {
  const { t } = useLanguage();

  return (
    <div className={STATE_CARD} role="alert" data-profile-state="error">
      <span className={STATE_ICON} aria-hidden="true">
        <WifiOff className="size-7" />
      </span>
      <h2 className="text-xl font-semibold text-miu-black">
        {t("We couldn't load this profile")}
      </h2>
      <p className="max-w-[46ch] text-sm leading-relaxed text-ink-secondary">
        {t("Check your connection and try again.")}
      </p>
      {onRetry ? (
        <button
          type="button"
          className="profile-action profile-action--primary mt-2"
          onClick={onRetry}
        >
          <RefreshCw size={17} aria-hidden="true" />
          {t("Try again")}
        </button>
      ) : null}
    </div>
  );
}
