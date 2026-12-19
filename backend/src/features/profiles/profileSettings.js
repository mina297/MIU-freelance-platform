const { NOTIFICATION_KEYS } = require("../../modules/communication/notifications");
const shape = {
  notifications: Object.fromEntries(NOTIFICATION_KEYS.map(key => [key, "boolean"])),
  account: { username: "text", phone: "text", country: "text", city: "text", dateOfBirth: "text" },
  privacy: Object.fromEntries(["publicProfile", "showRate", "showOnline", "showLastActive", "showContact", "clientMessages", "searchEngines"].map(k => [k, "boolean"])),
  preferences: { language: "text", appearance: "text", timeZone: "text", dateFormat: "text", emailCommunication: "boolean" },
};
function validateSettings(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  for (const [section, fields] of Object.entries(value)) {
    if (!Object.hasOwn(shape, section) || !fields || typeof fields !== "object" || Array.isArray(fields)) return false;
    for (const [key, field] of Object.entries(fields)) {
      if (!Object.hasOwn(shape[section], key)) return false;
      if (shape[section][key] === "boolean" ? typeof field !== "boolean" : typeof field !== "string" || field.length > 500) return false;
    }
    if (section === "account") {
      if (fields.username && !/^[a-zA-Z0-9_]{3,30}$/.test(fields.username)) return false;
      if (fields.phone && !/^\+?[\d ()-]{7,20}$/.test(fields.phone)) return false;
      if (fields.dateOfBirth) {
        const date = new Date(`${fields.dateOfBirth}T00:00:00Z`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fields.dateOfBirth) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== fields.dateOfBirth || date > new Date() || date.getUTCFullYear() < 1900) return false;
      }
    }
    if (section === "preferences") {
      if (!['en', 'ar'].includes(fields.language) || !['light', 'dark', 'system'].includes(fields.appearance) ||
          !['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD'].includes(fields.dateFormat)) return false;
      try { new Intl.DateTimeFormat('en', { timeZone: fields.timeZone }).format(); } catch { return false; }
    }
  }
  return true;
}
module.exports = { validateSettings };
