import assert from "node:assert/strict";
import test from "node:test";
import {
  deleteRemotePortfolioItem,
  fetchPublicPortfolio,
  savePortfolioItem,
  toUiItem,
} from "../utils/remotePortfolio.js";

const item = {
  title: "Brand kit",
  category: "Branding",
  summary: "A complete brand kit for a campus club.",
  monthLabel: "May 2026",
  description: "",
  tools: ["Figma"],
};

function mockFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    const body = handler(url, init);
    return { ok: body.ok !== false, json: async () => body };
  };
  return calls;
}

test("toUiItem maps server fields and image url", () => {
  const ui = toUiItem({ id: "1", ...item, imageUrl: "/api/v1/portfolio/1/image" }, "s1", 7);
  assert.equal(ui.imageSrc, "/api/v1/portfolio/1/image?v=7");
  assert.deepEqual(ui.tools, ["Figma"]);
  assert.equal(toUiItem({ id: "2", ...item, imageUrl: null }, "s1").imageSrc, null);
});

test("savePortfolioItem creates then uploads the image", async () => {
  const calls = mockFetch((url) => ({ ok: true, item: { id: "new-id" }, url }));
  const file = new Blob([new Uint8Array(4)], { type: "image/png" });
  const result = await savePortfolioItem({ ...item, imageFile: file });
  assert.equal(result.ok, true);
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[1].init.method, "PUT");
  assert.match(calls[1].url, /new-id\/image$/);
});

test("savePortfolioItem rejects unsupported image types before sending", async () => {
  const calls = mockFetch(() => ({ ok: true }));
  const file = new Blob(["x"], { type: "image/svg+xml" });
  const result = await savePortfolioItem({ ...item, imageFile: file });
  assert.equal(result.ok, false);
  assert.equal(calls.length, 0);
});

test("a failed image upload keeps the created item id", async () => {
  mockFetch((url, init) =>
    init.method === "PUT" ? { ok: false, errors: { image: "Too large" } } : { ok: true, item: { id: "x" } },
  );
  const file = new Blob(["x"], { type: "image/png" });
  const result = await savePortfolioItem({ ...item, imageFile: file });
  assert.equal(result.ok, false);
  assert.equal(result.imageFailed, true);
});

test("public portfolio of an unpublished profile is just empty", async () => {
  mockFetch(() => ({ ok: false, errors: { form: "Not found" } }));
  assert.deepEqual(await fetchPublicPortfolio("abc"), { ok: true, items: [] });
});

test("network failure returns a safe error", async () => {
  globalThis.fetch = async () => {
    throw new Error("offline");
  };
  assert.equal((await deleteRemotePortfolioItem("x")).ok, false);
});
