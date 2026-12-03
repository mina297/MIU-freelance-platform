// Isolated real-browser regression, using the same dependency-free CDP approach
// as check-theme-colors.mjs. Run: node scripts/check-freelancer-settings.mjs <chrome.exe> [base URL]
import { spawn } from "node:child_process";
import { mkdir, mkdtemp, writeFile, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";

const base = process.argv[3] ?? "http://127.0.0.1:5173";
const output = resolve("artifacts/freelancer-settings");
await mkdir(output, { recursive: true });
async function writeFixture(path, content) {
  if ((await readFile(path, "utf8").catch(() => "")) !== content)
    await writeFile(path, content);
}
await writeFixture(
  `${output}/fixture.html`,
  '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><div id="root"></div><script type="module" src="./fixture.js"></script></body></html>',
);
await writeFixture(
  `${output}/fixture.js`,
  `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter,useNavigate} from 'react-router-dom';
import '/src/index.css';
import ThemeProvider from '/src/theme/ThemeProvider.jsx';
import {useTheme} from '/src/theme/ThemeContext.js';
import AuthProvider from '/src/contexts/AuthProvider.jsx';
import {useAuth} from '/src/hooks/useAuth.js';
import AppRouter from '/src/app/router.jsx';
localStorage.setItem('miu.navigation-layout','side');
function Review(){const auth=useAuth(),theme=useTheme(),navigate=useNavigate(); React.useLayoutEffect(()=>{window.settingsTest={auth,theme,navigate};},[auth,theme,navigate]);return React.createElement(AppRouter);}
createRoot(document.getElementById('root')).render(React.createElement(ThemeProvider,null,React.createElement(MemoryRouter,{initialEntries:['/profile']},React.createElement(AuthProvider,null,React.createElement(Review)))));
`,
);
const chrome = spawn(
  process.argv[2],
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${await mkdtemp(resolve(tmpdir(), "miu-settings-"))}`,
    "--disable-extensions",
    "--no-first-run",
    "--no-default-browser-check",
    "about:blank",
  ],
  { windowsHide: true },
);
let socket;
const errors = [];
try {
  const endpoint = await new Promise((res, rej) => {
    let log = "";
    const timeout = setTimeout(
      () => rej(new Error("Chrome startup timed out")),
      15000,
    );
    chrome.stderr.on("data", (chunk) => {
      log += chunk;
      const match = log.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timeout);
        res(match[1]);
      }
    });
    chrome.on("error", rej);
  });
  socket = new WebSocket(endpoint);
  await new Promise((res) =>
    socket.addEventListener("open", res, { once: true }),
  );
  let sequence = 0;
  const pending = new Map();
  let fileChooser;
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(event.data);
    if (message.method === "Page.fileChooserOpened")
      fileChooser = message.params;
    if (message.method === "Runtime.exceptionThrown")
      errors.push(message.params.exceptionDetails.text);
    if (!pending.has(message.id)) return;
    const { res, rej, timeout } = pending.get(message.id);
    clearTimeout(timeout);
    pending.delete(message.id);
    if (message.error) rej(new Error(message.error.message));
    else res(message.result);
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((res, rej) => {
      const id = ++sequence;
      const timeout = setTimeout(() => {
        pending.delete(id);
        rej(new Error(`CDP timeout: ${method}`));
      }, 20000);
      pending.set(id, { res, rej, timeout });
      socket.send(JSON.stringify({ id, method, params, sessionId }));
    });
  const { targetId } = await send("Target.createTarget", {
    url: "about:blank",
  });
  const { sessionId } = await send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  const call = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => {
    const result = await call("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails)
      throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const wait = async (expression) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return;
      await new Promise((res) => setTimeout(res, 100));
    }
    throw new Error(
      `Timed out: ${expression}; page: ${await evaluate("document.body.innerText.slice(0,1000)")}; runtime: ${JSON.stringify(errors)}`,
    );
  };
  const settle = () =>
    evaluate(
      "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
    );
  const click = async (selector) => {
    await openEditorFor(selector);
    if (
      !(await evaluate(
        `Boolean(document.querySelector(${JSON.stringify(selector)}))`,
      ))
    )
      throw new Error(
        `Missing ${selector}: ${await evaluate("document.body.innerText.slice(0,1800)")}; session ${await evaluate("JSON.stringify(settingsTest.auth.session)")}`,
      );
    await evaluate(
      `document.querySelector(${JSON.stringify(selector)}).click()`,
    );
    await settle();
  };
  const input = async (selector, value) => {
    await openEditorFor(selector);
    await evaluate(
      `(()=>{const node=document.querySelector(${JSON.stringify(selector)});const proto=node.tagName==='SELECT'?HTMLSelectElement.prototype:node.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(node,${JSON.stringify(value)});node.dispatchEvent(new Event(node.tagName==='SELECT'?'change':'input',{bubbles:true}));})()`,
    );
    await settle();
  };
  async function openEditorFor(selector) {
    await evaluate(
      `(()=>{const node=document.querySelector(${JSON.stringify(selector)});if(node?.closest('fieldset[disabled]')) (node.closest('form')?.querySelector('.settings-edit-button') || node.closest('.settings-card')?.querySelector('.settings-edit-button'))?.click();})()`,
    );
    await settle();
  }
  const selectTab = async (id) => {
    if (await evaluate("innerWidth<1280")) {
      await click(".application-navigation__mobile-toggle");
      await wait(
        "Boolean(document.querySelector('.application-drawer[open]'))",
      );
      await click(`.application-drawer a[data-settings-section="${id}"]`);
    } else
      await click(
        `.application-navigation__links a[data-settings-section="${id}"]`,
      );
    await wait(
      `document.querySelector('.application-navigation__links a[data-settings-section="${id}"]')?.getAttribute('aria-current')==='page'`,
    );
  };
  const submit = async (selector) => {
    await evaluate(
      `document.querySelector(${JSON.stringify(selector)}).requestSubmit()`,
    );
    await settle();
  };
  const navigate = async (path) => {
    await evaluate(`settingsTest.navigate(${JSON.stringify(path)})`);
    await settle();
  };
  const screenshot = async (name) => {
    const { data } = await call("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: false,
    });
    await writeFile(`${output}/${name}.png`, Buffer.from(data, "base64"));
  };
  await call("Runtime.enable");
  await call("Page.enable");
  await call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await call("Page.navigate", {
    url: `${base}/artifacts/freelancer-settings/fixture.html`,
  });
  await wait("Boolean(window.settingsTest)");
  await wait("Boolean(document.querySelector('.auth-card'))");
  await evaluate("settingsTest.auth.startDemoSession('student_001')");
  await settle();
  await navigate("/profile");
  await wait("Boolean(document.querySelector('.profile-hero__actions'))");
  assert.equal(
    await evaluate("Boolean(document.querySelector('.freelancer-settings'))"),
    false,
  );
  const navigation = await evaluate(
    "Array.from(document.querySelectorAll('.application-navigation__links a'),node=>node.getAttribute('href'))",
  );
  await click(".profile-hero__actions button:last-child");
  await wait("Boolean(document.querySelector('.freelancer-settings'))");
  await wait(
    "document.querySelectorAll('.application-navigation__links [data-settings-section]').length===8",
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.application-navigation__links [data-settings-section]').length",
    ),
    8,
  );
  assert.equal(
    await evaluate(
      "document.querySelector('.application-navigation__links [data-settings-section=account]').getAttribute('aria-current')",
    ),
    "page",
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.freelancer-settings [role=tablist][aria-label=\"Settings sections\"]').length",
    ),
    0,
  );
  const notificationHover = await evaluate(
    "(()=>{const rect=document.querySelector('.application-navigation__links .settings-section-link[data-settings-parent=notifications] > a').getBoundingClientRect();return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};})()",
  );
  await call("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    ...notificationHover,
  });
  await wait(
    "document.querySelectorAll('.application-navigation .settings-heading-menu a').length===5",
  );
  assert.ok(
    await evaluate(
      "(()=>{const link=document.querySelector('.application-navigation__links .settings-section-link[data-settings-parent=notifications] > a').getBoundingClientRect();const panel=document.querySelector('.application-navigation .settings-heading-menu').getBoundingClientRect();return panel.top>=link.bottom && panel.right<=document.querySelector('.application-navigation').getBoundingClientRect().right+1;})()",
    ),
    "headings expand underneath Notifications inside the rail",
  );
  await screenshot("notification-headings-below");
  await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 700, y: 8 });
  await evaluate("new Promise(resolve=>setTimeout(resolve,50))");
  assert.equal(
    await evaluate(
      "document.querySelector('.application-navigation__links [data-settings-section=notifications]').getAttribute('aria-expanded')",
    ),
    "true",
    "brief pointer departures must not close the list",
  );
  await call("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    ...notificationHover,
  });
  await evaluate("new Promise(resolve=>setTimeout(resolve,450))");
  assert.equal(
    await evaluate(
      "document.querySelector('.application-navigation__links [data-settings-section=notifications]').getAttribute('aria-expanded')",
    ),
    "true",
    "returning to the list cancels the pending close",
  );
  await call("Input.dispatchMouseEvent", { type: "mouseMoved", x: 700, y: 8 });
  await wait(
    "document.querySelector('.application-navigation__links [data-settings-section=notifications]').getAttribute('aria-expanded')==='false'",
  );
  const notificationReenter = await evaluate(
    "(()=>{const rect=document.querySelector('.application-navigation__links [data-settings-section=notifications]').getBoundingClientRect();return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};})()",
  );
  await call("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    ...notificationReenter,
  });
  await wait(
    "document.querySelectorAll('.application-navigation .settings-heading-menu a').length===5",
  );
  await click(
    '.application-navigation .settings-heading-menu a[href$="#notification-orders"]',
  );
  await wait("document.activeElement?.id==='notification-orders'");
  await selectTab("account");
  await evaluate(
    "document.querySelector('.application-navigation__links .settings-section-link[data-settings-parent=notifications] > a').focus()",
  );
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "ArrowDown",
    code: "ArrowDown",
  });
  await call("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "ArrowDown",
    code: "ArrowDown",
  });
  await wait(
    "document.activeElement?.getAttribute('href')?.endsWith('#notification-projects')",
  );
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
  });
  await call("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
  });
  await wait(
    "document.querySelector('.application-navigation__links .settings-section-link[data-settings-parent=notifications] > a').getAttribute('aria-expanded')==='false'",
  );
  const headingCases = await evaluate(
    "(async()=> (await import('/src/features/profiles/freelancerSettingsModel.js')).settingsSectionHeadings)()",
  );
  for (const [section, headings] of Object.entries(headingCases)) {
    if (headings.length === 1) {
      assert.equal(
        await evaluate(
          `document.querySelector('.application-navigation__links [data-settings-section="${section}"]').hasAttribute('aria-expanded')`,
        ),
        false,
        `${section} stays a plain link`,
      );
      continue;
    }
    for (const heading of headings) {
      await call("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: 700,
        y: 8,
      });
      await evaluate("document.querySelector('[data-settings-title]').focus()");
      await settle();
      const anchor = await evaluate(
        `(()=>{const node=document.querySelector('.application-navigation__links [data-settings-section="${section}"]');node.scrollIntoView({block:'nearest'});const rect=node.getBoundingClientRect();return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};})()`,
      );
      await call("Input.dispatchMouseEvent", { type: "mouseMoved", ...anchor });
      await wait(
        `document.querySelectorAll('.application-navigation__links .settings-section-link[data-settings-parent="${section}"] .settings-heading-menu a').length===${headings.length}`,
      );
      await click(
        `.application-navigation__links .settings-section-link[data-settings-parent="${section}"] .settings-heading-menu a[href$="#${heading.id}"]`,
      );
      await wait(`document.activeElement?.id==='${heading.id}'`);
    }
  }
  await selectTab("account");
  assert.equal(
    await evaluate(
      "document.querySelector('.settings-account').firstElementChild.id",
    ),
    "account-completion",
  );
  assert.equal(
    await evaluate(
      "Boolean(document.querySelector('#professional-completion'))",
    ),
    false,
  );
  const completionPoint = await evaluate(
    "(()=>{const r=document.querySelector('#account-completion').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()",
  );
  await call("Input.dispatchMouseEvent", {
    type: "mouseMoved",
    ...completionPoint,
  });
  await wait("!document.querySelector('.settings-completion-details').hidden");
  assert.equal(
    await evaluate(
      "document.querySelectorAll('.settings-completion-details li').length",
    ),
    12,
  );
  assert.ok(
    await evaluate(
      "document.querySelectorAll('.settings-completion-details li[data-complete=true]').length>0 && document.querySelectorAll('.settings-completion-details li[data-complete=false]').length>0",
    ),
  );
  await screenshot("profile-completion-checklist");
  assert.ok(
    await evaluate(
      "(()=>{const card=document.querySelector('#account-completion').getBoundingClientRect(); const panel=document.querySelector('.settings-completion-details').getBoundingClientRect();return Math.abs(card.right-panel.right)<3;})()",
    ),
    "checklist aligns to the right",
  );
  assert.equal(
    await evaluate(
      "getComputedStyle(document.querySelector('.settings-completion-details')).scrollbarWidth",
    ),
    "none",
  );
  await click(".settings-completion-card__next");
  await wait("document.activeElement?.id==='account-phone'");
  assert.equal(
    await evaluate("document.querySelector('#account-phone').readOnly"),
    false,
  );
  await click("#account-contact .settings-actions button[type=button]");
  await evaluate(
    "document.querySelector('.settings-completion-card h3 button').focus()",
  );
  await click(".settings-completion-card h3 button");
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Escape",
    code: "Escape",
  });
  await call("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Escape",
    code: "Escape",
  });
  await wait("document.querySelector('.settings-completion-details').hidden");
  assert.equal(
    await evaluate(
      "document.querySelector('.account-photo-picker__camera').disabled",
    ),
    false,
  );
  await call("Page.setInterceptFileChooserDialog", { enabled: true });
  await call("Runtime.evaluate", {
    expression:
      "document.querySelector('.account-photo-picker__camera').click()",
    userGesture: true,
  });
  await settle();
  assert.ok(
    fileChooser?.backendNodeId,
    "camera opens the native file chooser directly from viewing mode",
  );
  assert.ok(
    await evaluate(
      "Boolean(document.querySelector('.settings-account-header-actions'))",
    ),
    "camera enters edit mode",
  );
  const testPhoto = resolve(output, "camera-test.png");
  await writeFile(
    testPhoto,
    Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=",
      "base64",
    ),
  );
  await call("DOM.setFileInputFiles", {
    backendNodeId: fileChooser.backendNodeId,
    files: [testPhoto],
  });
  await wait(
    "document.querySelector('.account-photo-picker__image')?.src.startsWith('data:image/png')",
  );
  await click(".settings-account-header-actions button[type=button]");
  assert.ok(
    await evaluate(
      "Boolean(document.querySelector('.account-photo-picker__row > .settings-edit-button'))",
    ),
  );
  await call("Page.setInterceptFileChooserDialog", { enabled: false });
  await input("#firstName", "Settings");
  await call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 650,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate(
    "document.querySelector('.application-navigation__links [data-settings-section=management]').focus()",
  );
  await settle();
  assert.equal(
    await evaluate(
      "getComputedStyle(document.querySelector('.application-navigation__links')).scrollbarWidth",
    ),
    "none",
  );
  assert.ok(
    await evaluate(
      "(()=>{const nav=document.querySelector('.application-navigation__links').getBoundingClientRect(); const link=document.querySelector('.application-navigation__links [data-settings-section=management]').getBoundingClientRect();return link.bottom<=nav.bottom+1 && link.top>=nav.top-1;})()",
    ),
    "last settings destination remains reachable on short screens",
  );
  await screenshot("sidebar-settings-short");
  await call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await input("#lastName", "Student");
  await submit("#profile-panel-account .settings-profile-editor form");
  await wait(
    "JSON.parse(localStorage.getItem('miu-m5-profile-edits-v1')).student_001.displayName==='Settings Student'",
  );
  await input("#firstName", "");
  await submit("#profile-panel-account .settings-profile-editor form");
  assert.equal(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu-m5-profile-edits-v1')).student_001.displayName",
    ),
    "Settings Student",
  );
  await click(
    "#profile-panel-account .settings-account-header-actions button[type=button]",
  );
  assert.equal(
    await evaluate("document.querySelector('#firstName').value"),
    "Settings",
  );
  await selectTab("professional");
  await input("#headline", "Interface designer");
  await input(
    "#shortBio",
    "Fictional design profile for the settings browser regression.",
  );
  await input("#skillsText", "Figma, React");
  await input("#availability", "Available for work");
  await input("#experience", "Fictional student design project");
  await input("#fieldOfStudy", "Computer Science");
  await submit("#profile-panel-professional .settings-profile-editor form");
  await wait(
    "JSON.parse(localStorage.getItem('miu-m5-profile-edits-v1')).student_001.headline==='Interface designer'",
  );
  assert.equal(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu-m5-profile-edits-v1')).student_001.displayName",
    ),
    "Settings Student",
    "professional save must not overwrite account edits",
  );
  await input("#headline", "Unsaved headline");
  await selectTab("notifications");
  await selectTab("professional");
  assert.equal(
    await evaluate("document.querySelector('#headline').value"),
    "Unsaved headline",
  );
  await click(
    "#profile-panel-professional .settings-profile-editor form > div:last-child button[type=button]",
  );
  assert.equal(
    await evaluate("document.querySelector('#headline').value"),
    "Interface designer",
  );
  await selectTab("notifications");
  await click("#profile-panel-notifications input");
  await selectTab("privacy");
  await selectTab("notifications");
  assert.equal(
    await evaluate(
      "document.querySelector('#profile-panel-notifications input').checked",
    ),
    false,
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('#profile-panel-notifications button').length",
    ),
    0,
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('#profile-panel-notifications .settings-switch-control').length",
    ),
    14,
  );
  assert.ok(
    await evaluate(
      "Array.from(document.querySelectorAll('#profile-panel-notifications .settings-switch-control')).every(node=>getComputedStyle(node).appearance==='none' && node.getBoundingClientRect().width===44 && Boolean(document.getElementById(node.getAttribute('aria-describedby'))?.textContent))",
    ),
  );
  await screenshot("notifications-switches-light");
  assert.equal(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu.freelancer-settings.v1')).student_001.notifications['New matching projects']",
    ),
    false,
  );
  await evaluate(
    "window.realSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='miu.freelancer-settings.v1')throw new Error('Test storage full');return realSetItem.call(this,key,value)}",
  );
  await click("#profile-panel-notifications input");
  assert.equal(
    await evaluate(
      "document.querySelector('#profile-panel-notifications input').checked",
    ),
    false,
    "failed autosave retains the saved toggle value",
  );
  assert.ok(
    await evaluate(
      "document.querySelector('#profile-panel-notifications [role=alert]')?.textContent.includes('Test storage full')",
    ),
  );
  assert.equal(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu.freelancer-settings.v1')).student_001.notifications['New matching projects']",
    ),
    false,
  );
  await evaluate("Storage.prototype.setItem=window.realSetItem");
  await selectTab("privacy");
  await click("#profile-panel-privacy input");
  await navigate("/students/student_001?view=public");
  await wait(
    "document.body.textContent.includes('This profile is private in this local preview.')",
  );
  await navigate("/profile?settings=payments");
  await wait(
    "Boolean(document.querySelector('[data-settings-section=payments]'))",
  );
  await click("#profile-panel-payments .settings-method button");
  await click("#profile-panel-payments .settings-switch-control");
  assert.equal(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu.freelancer-settings.v1')).student_001.payments.transactionNotifications",
    ),
    false,
  );
  assert.deepEqual(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu.freelancer-settings.v1')).student_001.payments.methods",
    ),
    [],
    "saving a switch must not publish draft payment methods",
  );
  await input("#profile-panel-payments form .miu-field select", "sample-card");
  await submit("#profile-panel-payments form");
  assert.deepEqual(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu.freelancer-settings.v1')).student_001.payments.methods",
    ),
    ["sample-card"],
  );
  await click("#profile-panel-payments .settings-method button");
  await wait("Boolean(document.querySelector('dialog[open]'))");
  await click("dialog[open] .miu-modal__actions button:last-child");
  await submit("#profile-panel-payments form");
  assert.equal(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu.freelancer-settings.v1')).student_001.payments.preferred",
    ),
    "",
  );
  await selectTab("security");
  await click("#profile-panel-security .settings-security-preferences input");
  assert.equal(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu.freelancer-settings.v1')).student_001.security.twoFactor",
    ),
    true,
  );
  assert.ok(
    await evaluate(
      "Array.from(document.querySelectorAll('.settings-switch-control')).every(node=>!node.closest('form') && node.closest('.settings-card').querySelectorAll('button').length===0)",
    ),
    "all switches save independently without Save/Cancel buttons",
  );
  await click("#profile-panel-security .settings-password-reveal");
  assert.equal(
    await evaluate(
      "document.querySelector('#profile-panel-security input[autocomplete=current-password]').type",
    ),
    "text",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('#profile-panel-security input[autocomplete=new-password]').type",
    ),
    "password",
  );
  await click("#profile-panel-security .settings-password-reveal");
  const passwordInputs =
    "#profile-panel-security .settings-card:first-child input";
  await input(`${passwordInputs}:nth-of-type(1)`, "MiuDemo2026!");
  // Shared Field wrappers own each input, so locate password controls by autocomplete.
  await input(
    '#profile-panel-security input[autocomplete="current-password"]',
    "MiuDemo2026!",
  );
  await input(
    '#profile-panel-security input[autocomplete="new-password"]',
    "ChangedSettings456!",
  );
  await evaluate(
    "(()=>{const nodes=document.querySelectorAll('#profile-panel-security input[autocomplete=\"new-password\"]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(nodes[1],'ChangedSettings456!');nodes[1].dispatchEvent(new Event('input',{bubbles:true}));})()",
  );
  await settle();
  await submit("#profile-panel-security form");
  await wait(
    "document.querySelector('#profile-panel-security [role=status]')?.textContent.includes('Local demo password changed')",
  );
  assert.equal(
    await evaluate(
      "document.querySelector('#profile-panel-security input[autocomplete=\"current-password\"]').value",
    ),
    "",
  );
  await selectTab("preferences");
  await evaluate(
    "(()=>{const node=document.querySelectorAll('#profile-panel-preferences select')[1];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(node,'system');node.dispatchEvent(new Event('change',{bubbles:true}));})()",
  );
  await settle();
  await click("#profile-panel-preferences .settings-switch-control");
  assert.equal(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu.freelancer-settings.v1')).student_001.preferences.emailCommunication",
    ),
    false,
  );
  assert.equal(
    await evaluate("settingsTest.theme.appearance"),
    "light",
    "email switch must not apply the draft appearance",
  );
  assert.equal(
    await evaluate(
      "document.querySelectorAll('#profile-panel-preferences select')[1].value",
    ),
    "system",
    "email switch must preserve draft appearance",
  );
  await settle();
  await submit("#profile-panel-preferences form");
  await call("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "dark" }],
  });
  await wait("document.documentElement.dataset.theme==='dark'");
  await call("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-color-scheme", value: "light" }],
  });
  await wait("document.documentElement.dataset.theme==='light'");
  for (const width of [1440, 390]) {
    await call("Emulation.setDeviceMetricsOverride", {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 500,
    });
    for (const id of [
      "account",
      "professional",
      "security",
      "notifications",
      "privacy",
      "payments",
      "preferences",
      "management",
    ]) {
      await selectTab(id);
      assert.ok(
        await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),
        `${id} English at ${width}px has no overflow`,
      );
    }
    await selectTab("account");
    await screenshot(`account-light-en-${width}`);
    assert.equal(
      await evaluate("Boolean(document.querySelector('#profile-tab-contact'))"),
      false,
    );
    assert.equal(
      await evaluate("document.querySelector('#profile-panel-contact').hidden"),
      false,
    );
    assert.equal(
      await evaluate("document.querySelector('#account-email').readOnly"),
      true,
    );
    assert.equal(
      await evaluate(
        "Boolean(document.querySelector('#account-contact .settings-actions'))",
      ),
      false,
    );
    await click(".settings-contact-edit");
    assert.equal(
      await evaluate(
        "document.querySelector('#account-email').readOnly || document.querySelector('#account-phone').readOnly",
      ),
      false,
    );
    const previousPhone = await evaluate(
      "document.querySelector('#account-phone').value",
    );
    await input("#account-phone", "+201000000001");
    await click("#account-contact .settings-actions button[type=button]");
    assert.equal(
      await evaluate("document.querySelector('#account-phone').value"),
      previousPhone,
    );
    if (width === 1440) {
      await click(".settings-contact-edit");
      await input("#account-email", "contact.request@miuegypt.edu.eg");
      await input("#account-phone", "+201000000002");
      await submit("#account-contact form");
      assert.equal(
        await evaluate("document.querySelector('#account-email').readOnly"),
        true,
      );
      assert.equal(
        await evaluate("document.querySelector('#account-email').value"),
        "contact.request@miuegypt.edu.eg",
      );
      assert.equal(
        await evaluate(
          "Boolean(document.querySelector('#account-contact .settings-actions'))",
        ),
        false,
      );
    }
    assert.ok(
      await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),
      "contact tab fits viewport",
    );
    await screenshot(`account-contact-light-en-${width}`);
    await selectTab("notifications");
    await screenshot(`notifications-light-en-${width}`);
    if (width === 390) {
      await click(".application-navigation__mobile-toggle");
      await wait(
        "Boolean(document.querySelector('.application-drawer[open]'))",
      );
      await evaluate(
        "document.querySelector('.application-drawer .settings-section-link[data-settings-parent=notifications] > a').dispatchEvent(new PointerEvent('click',{bubbles:true,cancelable:true,pointerType:'touch'}))",
      );
      await wait(
        "document.querySelectorAll('.application-drawer .settings-heading-menu a').length===5",
      );
      await click(
        '.application-drawer .settings-heading-menu a[href$="#notification-channels"]',
      );
      await wait("document.activeElement?.id==='notification-channels'");
      assert.equal(
        await evaluate(
          "Boolean(document.querySelector('.application-drawer[open]'))",
        ),
        false,
      );
    }
    await selectTab("security");
    await screenshot(`security-light-en-${width}`);
  }
  await selectTab("preferences");
  await input("#profile-panel-preferences select", "ar");
  await evaluate(
    "(()=>{const node=document.querySelectorAll('#profile-panel-preferences select')[1];Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(node,'dark');node.dispatchEvent(new Event('change',{bubbles:true}));})()",
  );
  await settle();
  await submit("#profile-panel-preferences form");
  await wait(
    "document.documentElement.dir==='rtl' && document.documentElement.dataset.theme==='dark'",
  );
  for (const width of [1440, 390]) {
    await call("Emulation.setDeviceMetricsOverride", {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 500,
    });
    for (const id of [
      "account",
      "professional",
      "security",
      "notifications",
      "privacy",
      "payments",
      "preferences",
      "management",
    ]) {
      await selectTab(id);
      assert.ok(
        await evaluate("document.documentElement.scrollWidth<=innerWidth+1"),
        `${id} at ${width}px has no overflow`,
      );
    }
    await selectTab("preferences");
    await screenshot(`preferences-dark-ar-${width}`);
    await selectTab("security");
    await screenshot(`security-dark-ar-${width}`);
    await selectTab("preferences");
    await evaluate("settingsTest.theme.setAppearance('light')");
    await settle();
    await screenshot(`preferences-light-ar-${width}`);
    await evaluate("settingsTest.theme.setAppearance('dark')");
    await settle();
  }
  await call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate(
    "document.querySelector('.application-navigation__links [data-settings-section=preferences]').focus()",
  );
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Tab",
    code: "Tab",
  });
  await call("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Tab",
    code: "Tab",
  });
  await wait(
    "document.activeElement?.getAttribute('data-settings-section')==='management'",
  );
  await call("Input.dispatchKeyEvent", {
    type: "keyDown",
    key: "Enter",
    code: "Enter",
  });
  await call("Input.dispatchKeyEvent", {
    type: "keyUp",
    key: "Enter",
    code: "Enter",
  });
  await wait(
    "document.querySelector('.application-navigation__links [data-settings-section=management]').getAttribute('aria-current')==='page'",
  );
  await evaluate(
    "Array.from(document.querySelectorAll('#profile-panel-management button')).find(node=>node.textContent.includes('حذف الحساب')).click()",
  );
  await wait("Boolean(document.querySelector('dialog[open]'))");
  assert.equal(
    await evaluate(
      "document.querySelector('dialog[open] .miu-modal__actions button:last-child').disabled",
    ),
    true,
  );
  await input("dialog[open] input", "DELETE");
  await click("dialog[open] .miu-modal__actions button:last-child");
  assert.equal(
    await evaluate(
      "JSON.parse(localStorage.getItem('miu.freelancer-settings.v1')).student_001.management.request",
    ),
    "delete",
  );
  assert.equal(
    await evaluate("settingsTest.auth.session.status"),
    "authenticated",
  );
  const downloadDirectory = await mkdtemp(resolve(output, "downloads-"));
  await call("Browser.setDownloadBehavior", {
    behavior: "allow",
    downloadPath: downloadDirectory,
  });
  await click(
    "#profile-panel-management .settings-stack > div:first-child button",
  );
  for (let i = 0; i < 80; i++) {
    try {
      await readFile(`${downloadDirectory}/miu-local-account-data.json`);
      break;
    } catch {
      await new Promise((res) => setTimeout(res, 100));
    }
  }
  const exported = JSON.parse(
    await readFile(`${downloadDirectory}/miu-local-account-data.json`, "utf8"),
  );
  assert.equal(exported.profile.id, "student_001");
  assert.equal(exported.credentials, undefined);
  await evaluate("settingsTest.auth.logout()");
  await settle();
  assert.equal(
    await evaluate(
      "(async()=> (await settingsTest.auth.login({email:'student_001@example.test',password:'ChangedSettings456!'})).ok)()",
    ),
    true,
  );
  await navigate("/profile?settings=notifications");
  await wait(
    "document.querySelector('#profile-panel-notifications input')?.checked===false",
  );
  assert.equal(
    await evaluate("document.documentElement.dataset.theme"),
    "dark",
  );
  await click(".application-settings-context");
  await wait(
    "document.querySelector('[aria-label=\"Profile sections\"]')!==null || document.querySelector('[aria-label=\"أقسام الملف الشخصي\"]')!==null",
  );
  await wait(
    "document.activeElement===document.querySelector('.profile-hero__actions button:last-child')",
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(
    await evaluate(
      "Array.from(document.querySelectorAll('.application-navigation__links a'),node=>node.getAttribute('href'))",
    ),
    navigation,
  );
  console.log(
    "PASS: profile navigation, owner edits, draft retention, cancel, persistence, failed storage, privacy preview, payment methods, password sign-in, shared theme/language, export, confirmations, keyboard and responsive light/dark RTL.",
  );
} finally {
  socket?.close();
  chrome.kill();
}
