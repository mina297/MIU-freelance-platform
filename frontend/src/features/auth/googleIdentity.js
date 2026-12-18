// Public OAuth client ID (not a secret). Google sign-in stays off when it is empty.
export const GOOGLE_CLIENT_ID = import.meta.env?.VITE_GOOGLE_CLIENT_ID ?? "";

let loading;
export function loadGoogleIdentity() {
  if (typeof window === "undefined")
    return Promise.reject(new Error("unavailable"));
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () =>
      window.google?.accounts?.id
        ? resolve(window.google)
        : reject(new Error("unavailable"));
    script.onerror = () => {
      loading = undefined;
      reject(new Error("unavailable"));
    };
    document.head.append(script);
  });
  return loading;
}
