import { Component } from "react";
import { useLocation } from "react-router-dom";
import { useLanguage } from "../../i18n/LanguageContext.js";
import ErrorState from "./ErrorState.jsx";

class Boundary extends Component {
  state = { failed: false, path: this.props.path };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  // Opening another page clears the failure without remounting healthy pages.
  static getDerivedStateFromProps({ path }, state) {
    return path === state.path ? null : { failed: false, path };
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/** One page that fails to render shows a recoverable message, not a blank site. */
export default function AppErrorBoundary({ children }) {
  const { t } = useLanguage();
  const { pathname } = useLocation();
  return (
    <Boundary
      path={pathname}
      fallback={
        <main className="mx-auto grid min-h-[60vh] max-w-xl place-items-center px-5">
          <ErrorState
            announce
            title={t("This page could not be displayed")}
            description={t("Reload the page, or go back to the home page.")}
            onRetry={() => window.location.reload()}
            retryLabel={t("Reload page")}
          />
          <a className="underline underline-offset-4" href="/">
            {t("Home")}
          </a>
        </main>
      }
    >
      {children}
    </Boundary>
  );
}
