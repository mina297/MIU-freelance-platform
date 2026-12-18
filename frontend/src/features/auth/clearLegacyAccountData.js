const legacyKeys = [
  "miu.demo-accounts.v1",
  "miu-m5-profile-edits-v1",
  "miu-m5-portfolio-overrides-v1",
  "miu.freelancer-settings.v1",
];
// User-requested removal only: never read/import old identities or credentials.
// Leave language, appearance and other modules' data alone.
export function clearLegacyAccountData(browser = globalThis.window) {
  for (const kind of ["localStorage", "sessionStorage"]) {
    try {
      for (const key of legacyKeys) browser?.[kind]?.removeItem(key);
    } catch {
      /* Browser may block storage; remote authentication still works. */
    }
  }
}
