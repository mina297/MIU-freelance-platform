import { useLanguage } from "../../../i18n/LanguageContext.js";
import { BadgeCheck } from "lucide-react";
import { getRatingAriaLabel, getStarDisplay } from "../utils/ratingDisplay.js";
import SafeImage from "./SafeImage.jsx";

/** Compact user card for lists and tickets (not the full profile header). */
export default function UserSummaryCard({
  displayName = "Unknown user",
  headline = "",
  roleLabel = "",
  profileImage = null,
  profileImageAlt = "",
  verified = false,
  ratingSummary = null,
  onSelect,
  className = "",
}) {
  const { t, language } = useLanguage();

  const name = String(displayName || "Unknown user").trim() || "Unknown user";
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  const subtitle = headline || roleLabel || "MIU Freelance member";
  const showRating =
    ratingSummary &&
    Number.isFinite(Number(ratingSummary.average)) &&
    Number(ratingSummary.count) > 0;
  const stars = showRating
    ? getStarDisplay(Number(ratingSummary.average))
    : null;

  const content = (
    <>
      <div className="relative size-12 shrink-0 overflow-hidden rounded-full bg-surface-muted ring-1 ring-[color:var(--theme-border,#e5e7eb)] sm:size-14">
        <SafeImage
          key={profileImage || name}
          src={profileImage}
          alt={profileImageAlt || `Photo of ${name}`}
          className="size-full object-cover"
          width={56}
          height={56}
          placeholderClassName="flex size-full items-center justify-center bg-miu-red-tint text-sm font-semibold text-[var(--theme-accent,var(--color-miu-red))]"
          placeholderLabel={initials || "?"}
        />
      </div>

      <div className="min-w-0 flex-1 text-start">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate text-sm font-semibold text-miu-black sm:text-base">
            {name}
          </p>
          {verified ? (
            <BadgeCheck
              className="size-4 shrink-0 text-[var(--theme-accent,var(--color-miu-red))]"
              aria-label={t("Verified")}
            />
          ) : null}
        </div>
        <p className="truncate text-xs text-ink-secondary sm:text-sm">
          {subtitle}
        </p>
        {showRating && stars ? (
          <p
            className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-secondary"
            aria-label={t(
              getRatingAriaLabel(
                Number(ratingSummary.average),
                Number(ratingSummary.count),
                language,
              ),
            )}
          >
            <span className="text-star" aria-hidden="true">
              {"★".repeat(stars.filled)}
              <span className="text-[color:var(--theme-border)]">{"★".repeat(stars.empty)}</span>
            </span>
            <span className="font-medium text-miu-black">{stars.label}</span>
            <span>({Number(ratingSummary.count)})</span>
          </p>
        ) : null}
      </div>
    </>
  );

  const baseClass = `flex w-full items-center gap-3 rounded-panel border border-border-soft bg-[var(--theme-surface,#fff)] p-3 shadow-[0px_4px_12px_0px_rgba(17,17,17,0.04)] sm:gap-4 sm:p-4 ${className}`;

  if (typeof onSelect === "function") {
    return (
      <button
        type="button"
        onClick={onSelect}
        className={`${baseClass} text-start transition hover:border-miu-red/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red`}
      >
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}
