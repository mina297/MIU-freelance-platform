import SafeImage from "../../features/profiles/components/SafeImage.jsx";
import { useSyncExternalStore } from "react";
import {
  isServerProfileId,
  serverProfileRevision,
} from "../../features/profiles/utils/remoteStudentProfile.js";
import { getStudentProfileById } from "../../features/profiles/utils/getStudentProfile.js";
import { getClientProfileById } from "../../features/profiles/utils/getClientProfile.js";

/** Reuse the owner's saved profile photo, with initials for missing images. */
export default function AccountAvatar({ user }) {
  const revision = useSyncExternalStore(
    serverProfileRevision.subscribe,
    serverProfileRevision.getSnapshot,
    serverProfileRevision.getSnapshot,
  );
  const remote =
    isServerProfileId(user.id) && ["student", "client"].includes(user.role);
  const profile = remote
    ? null
    : user.role === "student"
      ? getStudentProfileById(user.id)?.profile
      : user.role === "client"
        ? getClientProfileById(user.id)?.profile
        : null;
  const image = remote
    ? `/api/v1/profiles/${encodeURIComponent(user.id)}/image?v=${revision}`
    : profile?.profileImage;
  const name = profile?.displayName || user.displayName || "";
  // The Super Admin keeps its established two-letter "SA" mark.
  const initials =
    user.role === "super_admin"
      ? name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((word) => word.slice(0, 1))
          .join("")
          .toUpperCase() || "SA"
      : name.trim().slice(0, 1).toUpperCase();
  return (
    <span className="application-avatar" aria-hidden="true">
      <SafeImage
        key={`${user.id}-${image || ""}`}
        src={image}
        alt=""
        className="application-avatar__image"
        placeholderClassName="application-avatar__initial"
        placeholderLabel={initials}
        width={36}
        height={36}
      />
    </span>
  );
}
