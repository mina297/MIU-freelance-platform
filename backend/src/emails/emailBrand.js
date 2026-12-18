const { readFileSync, statSync } = require("node:fs");
const path = require("node:path");

// Matches frontend/src/styles/brand-palette.css and frontend/src/theme/theme.css.
const EMAIL_BRAND = Object.freeze({
  name: "MIU Freelance",
  colors: Object.freeze({ primary: "#c0001a", canvas: "#faf9f7", surface: "#ffffff",
    subtle: "#f5f4f2", text: "#242326", secondaryText: "#605e62", divider: "#e2dfdf" }),
});
const LOGO_CONTENT_ID = "miu-freelance-logo";
const DEFAULT_LOGO_PATH = path.resolve(__dirname, "../../../frontend/src/assets/figma/miu-anniversary-logo.png");

// Loaded once per mailer instance from an existing local asset; no network image
// fetch, public URL, tracking pixel or request-controlled path is involved.
function loadEmailLogo(logoPath = DEFAULT_LOGO_PATH) {
  try {
    const file = statSync(logoPath);
    if (!file.isFile() || file.size > 128 * 1024) return null;
    const content = readFileSync(logoPath);
    if (content.length > 128 * 1024 || !content.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return null;
    return { filename: "miu-logo.png", content: content.toString("base64"),
      content_type: "image/png", content_id: LOGO_CONTENT_ID };
  } catch {
    // Text branding and the reset link remain available in standalone deployments.
    return null;
  }
}
module.exports = { EMAIL_BRAND, LOGO_CONTENT_ID, DEFAULT_LOGO_PATH, loadEmailLogo };
