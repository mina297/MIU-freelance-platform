// Browser color regression using Chrome's native debugging protocol (no dependency).
// Usage: node scripts/check-theme-colors.mjs <chrome.exe> [base URL]
import { spawn } from "node:child_process";
import { mkdir, writeFile, mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import assert from "node:assert/strict";

const base = process.argv[3] ?? "http://127.0.0.1:5173";
const output = resolve("artifacts/theme-colors");
await mkdir(output, { recursive: true });
async function writeFixture(path, content) {
  if ((await readFile(path, "utf8").catch(() => "")) !== content)
    await writeFile(path, content);
}
await writeFixture(
  `${output}/fixture.html`,
  '<!doctype html><html><body><div id="root"></div><script type="module" src="./fixture.js"></script></body></html>',
);
await writeFixture(
  `${output}/fixture.js`,
  `
import React from 'react';
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router-dom';
import '/src/index.css';
import ThemeProvider from '/src/theme/ThemeProvider.jsx';
import {useTheme} from '/src/theme/ThemeContext.js';
import AuthProvider from '/src/contexts/AuthProvider.jsx';
import {useAuth} from '/src/hooks/useAuth.js';
import AppRouter from '/src/app/router.jsx';
import {routeConfig} from '/src/app/routeConfig.js';
import {mockUsers} from '/src/data/fixtures/users.js';
import {saveProfileSetupDraft} from '/src/features/profiles/profileSetupDraft.js';
import StandaloneThemeControl from '/src/theme/StandaloneThemeControl.jsx';
import ChatbotWidget from '/src/features/chatbot/ChatbotWidget.jsx';
function Review() {
 const [path,setPath]=React.useState('/');
 const auth=useAuth(), theme=useTheme();
 React.useLayoutEffect(()=>{window.review={auth,theme,setPath,routes:routeConfig,users:mockUsers,saveProfileSetupDraft};},[auth,theme]);
 return React.createElement(MemoryRouter,{key:path,initialEntries:[path]},React.createElement(StandaloneThemeControl),React.createElement(AppRouter),React.createElement(ChatbotWidget));
}
createRoot(document.getElementById('root')).render(React.createElement(ThemeProvider,null,React.createElement(AuthProvider,null,React.createElement(Review))));
`,
);
const profile = await mkdtemp(resolve(tmpdir(), "miu-theme-chrome-"));
const chrome = spawn(
  process.argv[2],
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--disable-extensions",
    "--no-first-run",
    "--no-default-browser-check",
    "about:blank",
  ],
  { windowsHide: true },
);
let socket;
try {
  const endpoint = await new Promise((res, rej) => {
    let log = "";
    const timeout = setTimeout(
      () => rej(new Error("Chrome debugging startup timed out")),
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
  socket.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message));
      else res(msg.result);
    }
  });
  const send = (method, params = {}, sessionId) =>
    new Promise((res, rej) => {
      const id = ++sequence;
      pending.set(id, { res, rej });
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
  socket.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === "Runtime.exceptionThrown")
      console.error(JSON.stringify(msg.params));
  });
  await call("Runtime.enable");
  const evaluate = async (expression) => {
    const r = await call("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };
  await call("Page.enable");
  await call("Emulation.setEmulatedMedia", {
    features: [{ name: "prefers-reduced-motion", value: "reduce" }],
  });
  await call("Page.navigate", {
    url: `${base}/artifacts/theme-colors/fixture.html`,
  });
  for (let i = 0; i < 100; i++) {
    if (await evaluate("Boolean(window.review)")) break;
    await new Promise((res) => setTimeout(res, 200));
  }
  assert.ok(await evaluate("Boolean(window.review)"), "review harness loaded");
  const routes = await evaluate("review.routes");
  const cases = routes.map((route) => ({
    path: route.path
      .replace(":studentId", "student_001")
      .replace(":clientId", "client_001")
      .replace(":projectId", "project_001")
      .replace(":serviceId", "service_002")
      .replace(":proposalId", "proposal_001")
      .replace(":orderId", "order_001")
      .replace(":articleSlug", "create-your-profile")
      .replace(/:[\w]+/g, "missing-record")
      .replace("*", "/missing-route"),
    role: route.roles?.[0],
  }));
  for (const section of [
    "jobs",
    "applicants",
    "active",
    "completed",
    "profile",
    "settings",
  ])
    cases.push({
      path: `/client/dashboard?section=${section}`,
      role: "client",
    });
  for (const tab of [
    "skills",
    "portfolio",
    "experience",
    "education",
    "reviews",
    "completed-jobs",
  ])
    cases.push({ path: `/students/student_001?tab=${tab}` });
  const results = [];
  const requestedPaths = process.argv
    .find((argument) => argument.startsWith("--routes="))
    ?.slice("--routes=".length)
    .split(",");
  const selectedCases = requestedPaths
    ? cases.filter((item) => requestedPaths.includes(item.path))
    : cases;
  for (const width of process.argv.includes("--states-only")
    ? []
    : [1440, 390]) {
    await call("Emulation.setDeviceMetricsOverride", {
      width,
      height: 1000,
      deviceScaleFactor: 1,
      mobile: width < 500,
    });
    for (const item of selectedCases) {
      await evaluate(`review.setPath('/'); review.auth.logout();`);
      await new Promise((res) => setTimeout(res, 20));
      if (item.role)
        await evaluate(
          `review.auth.startDemoSession(review.users.find(u=>u.role===${JSON.stringify(item.role)}).id)`,
        );
      await new Promise((res) => setTimeout(res, 25));
      if (item.path === "/profile/setup/work")
        await evaluate(
          "review.saveProfileSetupDraft(review.auth.session,{method:'manual'})",
        );
      await evaluate(`review.setPath(${JSON.stringify(item.path)})`);
      await new Promise((res) => setTimeout(res, 900));
      for (const theme of ["light", "dark"]) {
        await evaluate(
          `if(review.theme.theme!==${JSON.stringify(theme)})review.theme.toggleTheme()`,
        );
        await new Promise((res) => setTimeout(res, 300));
        const colors = await evaluate(`(() => {
     const root=getComputedStyle(document.documentElement);
     const probe=document.createElement('span');document.body.append(probe);
     const token=name=>{probe.style.color='var('+name+')';return getComputedStyle(probe).color;};
     const expected={canvas:token('--theme-canvas'),text:token('--theme-text'),surface:token('--theme-surface'),primary:token('--theme-primary'),onPrimary:token('--theme-on-primary')};
     probe.remove();
     const leaks=[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();if(!r.width||!r.height)return false; const s=getComputedStyle(el);return document.documentElement.dataset.theme==='dark'&&s.backgroundColor==='rgb(255, 255, 255)'&&!el.closest('svg')&&!el.matches('img');}).map(el=>el.tagName+'.'+el.className).slice(0,30);
     const profileActions=[...document.querySelectorAll('.profile-hero__actions .profile-action')].map(el=>{const s=getComputedStyle(el);return {background:s.backgroundColor,border:s.borderTopColor,color:s.color};});
     return {theme:document.documentElement.dataset.theme,bodyBackground:getComputedStyle(document.body).backgroundColor,expected,profileActions,leaks,heading:document.querySelector('h1')?.textContent,overflow:document.documentElement.scrollWidth>innerWidth+1};
    })()`);
        assert.equal(colors.theme, theme, `${item.path}: provider theme`);
        assert.equal(
          colors.bodyBackground,
          colors.expected.canvas,
          `${item.path}: body canvas`,
        );
        results.push({ ...item, width, ...colors });
        if (item.path === "/profile") {
          assert.equal(
            colors.profileActions.length,
            2,
            "owner profile actions render",
          );
          assert.equal(
            colors.profileActions[0].background,
            colors.expected.primary,
            "profile primary uses the brand fill rather than the text accent",
          );
          assert.equal(
            colors.profileActions[0].color,
            colors.expected.onPrimary,
            "profile primary keeps readable on-action text",
          );
          for (const action of colors.profileActions)
            assert.equal(
              action.border,
              colors.expected.primary,
              "profile actions share the brand-red border",
            );
          if (theme === "dark")
            assert.equal(
              colors.profileActions[1].color,
              colors.expected.text,
              "dark outline action keeps readable neutral text",
            );
        }
        if (
          width === 1440 &&
          [
            "/",
            "/login",
            "/student/dashboard",
            "/client/dashboard",
            "/SuperAdmin",
            "/projects",
            "/services",
            "/profile/setup",
            "/profile",
            "/support/contact",
          ].includes(item.path)
        ) {
          const shot = await call("Page.captureScreenshot", {
            format: "png",
            captureBeyondViewport: false,
          });
          await writeFile(
            `${output}/${item.path.replace(/\W/g, "_") || "home"}-${theme}.png`,
            Buffer.from(shot.data, "base64"),
          );
        }
      }
      console.log(`Checked ${width} ${item.path} in both themes`);
    }
  }
  if (results.length)
    await writeFile(`${output}/results.json`, JSON.stringify(results, null, 2));
  console.log(
    JSON.stringify(
      {
        presentations: results.length,
        whiteLeaks: results.filter((r) => r.leaks.length),
        overflow: results
          .filter((r) => r.overflow)
          .map((r) => ({ path: r.path, width: r.width, theme: r.theme })),
      },
      null,
      2,
    ),
  );
  assert.equal(
    results.filter((item) => item.leaks.length).length,
    0,
    "no white surfaces leak into the settled dark theme",
  );
  await call("Emulation.setDeviceMetricsOverride", {
    width: 1440,
    height: 1000,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await evaluate("review.setPath('/')");
  await new Promise((res) => setTimeout(res, 900));
  await evaluate("if(review.theme.theme!=='dark')review.theme.toggleTheme()");
  await new Promise((res) => setTimeout(res, 300));
  const timeline = await evaluate(`(() => {
    const node=document.querySelectorAll('.landing-step-number')[1];
    node.scrollIntoView({block:'center'});
    const probe=document.createElement('span');
    probe.style.color='var(--brand-red)';document.body.append(probe);
    const primary=getComputedStyle(probe).color;probe.remove();
    return {primary,background:getComputedStyle(node).backgroundImage};
  })()`);
  assert.equal(
    timeline.background,
    `linear-gradient(145deg, ${timeline.primary}, ${timeline.primary})`,
    "dark timeline steps use the reference red without a white-tinted stop",
  );
  await new Promise((res) => setTimeout(res, 200));
  const timelineShot = await call("Page.captureScreenshot", { format: "png" });
  await writeFile(
    `${output}/timeline-dark.png`,
    Buffer.from(timelineShot.data, "base64"),
  );
  await writeFile(`${output}/timeline.json`, JSON.stringify(timeline, null, 2));
  await evaluate("window.scrollTo(0,0)");
  await new Promise((res) => setTimeout(res, 200));
  await evaluate(
    "document.querySelector('.public-nav-dropdown > .disclosure-trigger').click()",
  );
  const dropdown = await evaluate(
    `(() => { const panel=[...document.querySelectorAll('.disclosure-panel')].find(el=>el.getBoundingClientRect().height>0);return panel ? {background:getComputedStyle(panel).backgroundColor,color:getComputedStyle(panel).color} : null; })()`,
  );
  assert.ok(dropdown, "public navigation dropdown opens");
  await evaluate(
    "document.querySelector('.public-nav-dropdown a[href=\"/services\"]').click()",
  );
  await new Promise((res) => setTimeout(res, 900));
  assert.equal(
    await evaluate("document.documentElement.dataset.theme"),
    "dark",
    "theme survives real navigation",
  );
  assert.match(
    await evaluate("document.querySelector('h1')?.textContent ?? ''"),
    /Big ideas/i,
    "navigation reaches services",
  );
  await writeFile(
    `${output}/navigation.json`,
    JSON.stringify({ theme: "dark", dropdown, themePreserved: true }, null, 2),
  );
  await call("Page.navigate", { url: `${base}/shared-ui-preview.html` });
  for (let i = 0; i < 100; i++) {
    if (
      await evaluate("Boolean(document.querySelector('.miu-button--primary'))")
    )
      break;
    await new Promise((res) => setTimeout(res, 100));
  }
  const stateResults = [];
  for (const theme of ["light", "dark"]) {
    await evaluate(
      `if(document.documentElement.dataset.theme!==${JSON.stringify(theme)})document.querySelector('[aria-label="Dark mode"]').click()`,
    );
    await new Promise((res) => setTimeout(res, 300));
    await evaluate("document.querySelector('#modal > .miu-button').click()");
    await new Promise((res) => setTimeout(res, 250));
    const states = await evaluate(`(() => {
      const style=selector=>{const el=document.querySelector(selector);if(!el)return null;const s=getComputedStyle(el);return {background:s.backgroundColor,color:s.color,border:s.borderColor,outline:s.outlineColor};};
      return {theme:document.documentElement.dataset.theme,dialogOpen:!!document.querySelector('dialog[open]'),dialog:style('dialog[open]'),field:style('.miu-control'),disabled:style('.miu-button:disabled'),table:style('table'),badge:style('.miu-badge--warning'),toast:style('.miu-toast'),selectedTab:style('[role="tab"][aria-selected="true"]')};
    })()`);
    assert.ok(states.dialogOpen, `${theme}: native modal opens`);
    stateResults.push(states);
    const shot = await call("Page.captureScreenshot", { format: "png" });
    await writeFile(
      `${output}/shared-ui-${theme}.png`,
      Buffer.from(shot.data, "base64"),
    );
    await call("Input.dispatchKeyEvent", {
      type: "keyDown",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    await call("Input.dispatchKeyEvent", {
      type: "keyUp",
      key: "Escape",
      code: "Escape",
      windowsVirtualKeyCode: 27,
    });
    assert.equal(
      await evaluate("Boolean(document.querySelector('dialog[open]'))"),
      false,
      `${theme}: modal closes`,
    );
    await call("DOM.enable");
    await call("CSS.enable");
    const { root } = await call("DOM.getDocument");
    const { nodeId } = await call("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: ".miu-button--primary:not(:disabled)",
    });
    for (const state of ["hover", "focus-visible", "active"]) {
      await call("CSS.forcePseudoState", {
        nodeId,
        forcedPseudoClasses: [state],
      });
      await new Promise((res) => setTimeout(res, 200));
      stateResults.push(
        await evaluate(
          `({theme:${JSON.stringify(theme)},state:${JSON.stringify(state)},background:getComputedStyle(document.querySelector('.miu-button--primary:not(:disabled)')).backgroundColor,outline:getComputedStyle(document.querySelector('.miu-button--primary:not(:disabled)')).outlineColor})`,
        ),
      );
    }
    await call("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: [] });
  }
  await writeFile(
    `${output}/states.json`,
    JSON.stringify(stateResults, null, 2),
  );
  console.log(
    "Checked shared controls, disabled states, table, badges, toasts, selected tabs, native modal, hover, focus and active colors in both themes.",
  );
  await send("Browser.close");
} finally {
  socket?.close();
  chrome.kill();
}
