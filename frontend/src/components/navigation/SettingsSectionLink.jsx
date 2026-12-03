import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useLanguage } from "../../i18n/LanguageContext.js";

const HOVER_CLOSE_DELAY_MS = 150;

/** A normal destination plus a hover/click disclosure for its page headings. */
export default function SettingsSectionLink({
  to,
  active,
  onNavigate,
  linkClassName,
  section,
  label,
  icon: Icon,
  headings,
}) {
  const { t, language } = useLanguage();
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const timer = useRef(null);
  const focusFirst = useRef(false);
  const id = useId();
  function cancelClose() {
    clearTimeout(timer.current);
  }
  function close() {
    cancelClose();
    setOpen(false);
  }
  function leave(event) {
    if (event.pointerType !== "mouse") return;
    if (
      event.relatedTarget instanceof Node &&
      (root.current?.contains(event.relatedTarget) ||
        panel.current?.contains(event.relatedTarget))
    )
      return;
    cancelClose();
    timer.current = setTimeout(() => {
      if (
        !root.current?.contains(document.activeElement) &&
        !panel.current?.contains(document.activeElement)
      )
        setOpen(false);
    }, HOVER_CLOSE_DELAY_MS);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    if (focusFirst.current) {
      panel.current?.querySelector("a")?.focus({ preventScroll: true });
      focusFirst.current = false;
    }
    function outside(event) {
      if (
        !root.current?.contains(event.target) &&
        !panel.current?.contains(event.target)
      )
        setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open]);
  function keyboard(event) {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      event.preventDefault();
      close();
      trigger.current?.focus();
    }
    if (event.key === "ArrowDown" && !panel.current?.contains(event.target)) {
      event.preventDefault();
      if (open) panel.current?.querySelector("a")?.focus();
      else {
        focusFirst.current = true;
        setOpen(true);
      }
    }
  }
  const content = open && (
    <div
      ref={panel}
      id={id}
      className="settings-heading-menu"
      dir={language === "ar" ? "rtl" : "ltr"}
      onPointerEnter={cancelClose}
      onPointerLeave={leave}
      onKeyDown={keyboard}
    >
      <nav aria-label={t(label)}>
        {headings.map(({ id: headingId, label: title }) => (
          <Link
            key={headingId}
            to={`${to}#${headingId}`}
            onClick={() => {
              close();
              onNavigate?.();
            }}
          >
            {t(title)}
          </Link>
        ))}
      </nav>
    </div>
  );
  return (
    <div
      ref={root}
      className="settings-section-link"
      data-settings-parent={section}
      onKeyDown={keyboard}
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") {
          cancelClose();
          setOpen(true);
        }
      }}
      onPointerLeave={leave}
    >
      <Link
        ref={trigger}
        to={to}
        aria-current={active ? "page" : undefined}
        aria-expanded={open}
        aria-controls={id}
        data-settings-section={section}
        title={t(label)}
        className={linkClassName}
        onClick={(event) => {
          if (
            event.nativeEvent.pointerType === "touch" ||
            window.matchMedia("(hover: none) and (pointer: coarse)").matches
          ) {
            event.preventDefault();
            cancelClose();
            setOpen((current) => !current);
            return;
          }
          close();
          onNavigate?.();
        }}
      >
        <Icon size={21} aria-hidden="true" />
        <span>{t(label)}</span>
      </Link>
      {content}
    </div>
  );
}
