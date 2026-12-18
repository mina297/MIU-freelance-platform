import { useSyncExternalStore } from "react";
import { useLanguage } from "../../../i18n/LanguageContext.js";
import Toast from "../../../components/ui/Toast.jsx";
import Button from "../../../components/ui/Button.jsx";
import { saveNotices } from "../utils/saveNotices.js";

/** Shows a failed background save, with Retry, on whichever page the user is on. */
export default function SaveNoticeHost() {
  const { t } = useLanguage();
  const notice = useSyncExternalStore(
    saveNotices.subscribe,
    saveNotices.getSnapshot,
    saveNotices.getSnapshot,
  );
  if (!notice) return null;
  return (
    <div className="fixed bottom-4 right-4 z-50 grid max-w-[420px] gap-2">
      <Toast
        variant="error"
        announcement="assertive"
        message={notice.message}
        onDismiss={saveNotices.clear}
      />
      {notice.retry && (
        <Button
          variant="outline"
          onClick={() => {
            saveNotices.clear();
            notice.retry();
          }}
        >
          {t("Retry")}
        </Button>
      )}
    </div>
  );
}
