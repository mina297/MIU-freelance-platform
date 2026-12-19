import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { createServer } from "vite";
import {
  filterLandingJobs,
  filterLandingStudents,
  getStudentShowcase,
  landingStudents,
} from "../features/public/landingData.js";
import { getTimelineMotion } from "../features/public/timelineMotion.js";

test("student showcase centers the highest rating without mutating records and handles filtered results", () => {
  const { orderedStudents, featuredStudentId } =
    getStudentShowcase(landingStudents);
  assert.equal(featuredStudentId, "landing-omar");
  assert.equal(orderedStudents[1].id, featuredStudentId);
  assert.equal(landingStudents[0].id, "landing-nour");
  const changed = landingStudents.map((student) => ({
    ...student,
    rating: student.id === "landing-nour" ? "5.0" : "4.9",
  }));
  assert.equal(
    getStudentShowcase(changed).orderedStudents[1].id,
    "landing-nour",
  );
  assert.equal(
    getStudentShowcase([landingStudents[2]]).featuredStudentId,
    "landing-mariam",
  );
  assert.deepEqual(getStudentShowcase([]), {
    orderedStudents: [],
    featuredStudentId: null,
  });
  assert.equal(
    getStudentShowcase([landingStudents[0], landingStudents[2]])
      .featuredStudentId,
    "landing-mariam",
  );
});

test("scroll timeline reveals and highlights each step as its light reaches the node", () => {
  assert.deepEqual(getTimelineMotion([800, 1200, 1600], 1000), {
    progress: 0,
    activeIndex: -1,
    revealed: [false, false, false],
  });
  const first = getTimelineMotion([600, 1000, 1400], 1000);
  assert.equal(first.progress, 0.1);
  assert.equal(first.activeIndex, 0);
  assert.deepEqual(first.revealed, [true, false, false]);
  const second = getTimelineMotion([200, 600, 1000], 1000);
  assert.equal(second.progress, 0.6);
  assert.equal(second.activeIndex, 1);
  assert.deepEqual(second.revealed, [true, true, false]);
  assert.deepEqual(getTimelineMotion([-500, -100, 300], 1000), {
    progress: 1,
    activeIndex: 2,
    revealed: [true, true, true],
  });
});

test("timeline supports reverse scrolling, viewport changes and collapsed layouts", () => {
  assert.ok(
    getTimelineMotion([0, 400, 800], 1000).progress >
      getTimelineMotion([300, 700, 1100], 1000).progress,
  );
  assert.equal(getTimelineMotion([300, 700, 1100], 500).activeIndex, 0);
  assert.equal(getTimelineMotion([300, 700, 1100], 1200).activeIndex, 1);
  assert.equal(getTimelineMotion([100, 100, 100], 1000).progress, 0);
});

test("extended timeline draws before the first node and finishes beyond the last", () => {
  const beforeFirst = getTimelineMotion([700, 1100, 1500], 1000, 32);
  assert.equal(beforeFirst.progress, 12 / 864);
  assert.equal(beforeFirst.activeIndex, -1);
  const firstNode = getTimelineMotion([680, 1080, 1480], 1000, 32);
  assert.equal(firstNode.progress, 32 / 864);
  assert.equal(firstNode.activeIndex, 0);
  assert.equal(getTimelineMotion([-152, 248, 648], 1000, 32).progress, 1);
});

test("Hire discovery combines student names and skills with categories and empty recovery", () => {
  assert.equal(filterLandingStudents("", "").length, 3);
  assert.equal(
    filterLandingStudents("  REACT  ", "Development")[0].id,
    "landing-omar",
  );
  assert.equal(filterLandingStudents("nour", "Design")[0].id, "landing-nour");
  assert.equal(
    filterLandingStudents("Arabic", "Translation")[0].id,
    "landing-mariam",
  );
  assert.equal(filterLandingStudents("React", "Design").length, 0);
  assert.equal(filterLandingStudents("", "Tutoring").length, 0);
  assert.equal(filterLandingStudents("unknown keyword", "").length, 0);
});

test("landing discovery combines trimmed text and category filters with empty recovery", () => {
  assert.equal(filterLandingJobs("", "").length, 3);
  assert.equal(
    filterLandingJobs("  REACT  ", "Development")[0].id,
    "landing-web",
  );
  assert.equal(filterLandingJobs("React", "Design").length, 0);
  assert.equal(filterLandingJobs("", "Tutoring").length, 0);
  assert.equal(filterLandingJobs("unknown keyword", "").length, 0);
});

test("search example names resolve to their existing job and talent categories", () => {
  assert.equal(
    filterLandingJobs("Software development", "")[0].id,
    "landing-web",
  );
  assert.equal(
    filterLandingStudents("Software development", "")[0].id,
    "landing-omar",
  );
  assert.equal(
    filterLandingStudents("Content writing", "")[0].id,
    "landing-mariam",
  );
  assert.equal(filterLandingJobs("Video editing", "").length, 0);
});

test("landing route renders Figma sections, safe discovery and existing auth navigation", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: AppRouter } = await vite.ssrLoadModule(
      "/src/app/router.jsx",
    );
    const { default: AuthProvider } = await vite.ssrLoadModule(
      "/src/contexts/AuthProvider.jsx",
    );
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ["/"] },
        React.createElement(AuthProvider, null, React.createElement(AppRouter)),
      ),
    );
    assert.match(html, /class="homepage-theme" data-theme="light"/);
    assert.match(html, /aria-label="Dark mode" aria-pressed="false"/);
    for (const text of [
      "Your Skills",
      "How it works",
      "Featured jobs",
      "Top-rated students",
      "Why MIU Freelance",
      "Discover projects and student talent",
    ])
      assert.ok(html.replace(/<[^>]*>/g, "").includes(text), text);
    for (const path of [
      "/projects",
      "/services",
      "/login",
      "/register/role",
      "/register?role=client",
    ])
      assert.ok(html.includes(`href="${path}"`), path);
    assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
    const pathways = html.match(
      /<nav class="landing-pathways"[\s\S]*?<\/nav>/,
    )?.[0];
    assert.ok(
      pathways,
      "Homepage offers project discovery and freelancer registration",
    );
    assert.match(pathways, /href="\/projects"/);
    assert.match(pathways, /href="\/register\?role=student"/);
    const invitation = html.match(
      /<section class="landing-invitation"[\s\S]*?<\/section>/,
    )?.[0];
    assert.ok(
      invitation,
      "Homepage ends with role-specific registration links",
    );
    assert.match(invitation, /href="\/register\?role=student"/);
    assert.match(invitation, /href="\/register\?role=client"/);
    assert.equal(
      (html.match(/class="landing-section landing-overlap-panel/g) ?? [])
        .length,
      4,
    );
    for (const id of [
      "how-it-works",
      "featured-jobs",
      "student-talent",
      "trust",
    ]) {
      assert.match(
        html,
        new RegExp(`<div id="${id}" class="landing-overlap-backdrop`),
      );
    }
    assert.match(html, /role="search"/);
    assert.match(html, /class="landing-hero-media" aria-hidden="true"/);
    assert.match(html, /class="landing-scene" viewBox="0 0 1672 941"/);
    assert.match(html, /miu-crimson-light\.webp/);
    assert.match(html, /class="landing-scene-doors"/);
    const doorContentId = html.match(/id="([^"]+-door-content)"/)?.[1];
    assert.ok(doorContentId, "The live doorway can also supply its reflection");
    assert.ok(
      html.includes(`<use href="#${doorContentId}"`),
      "Floor reflection shares the animated leaves instead of a closed still",
    );
    assert.match(html, /class="miu-door-reflection"/);
    assert.doesNotMatch(html, /miu-scene-still/);
    assert.match(html, /class="miu-scene-live"/);
    assert.doesNotMatch(html, /class="miu-scene-live" opacity="0"/);
    assert.doesNotMatch(html, /class="miu-door-reflection" opacity="0"/);
    assert.match(html, /<image[^>]+mask="url\(#[^"]+-scene-plate\)"/);
    for (const kind of ["project", "profile", "service", "earnings"]) {
      assert.match(html, new RegExp("miu-scene-card miu-scene-" + kind));
    }
    assert.match(html, /class="miu-journey-stage"/);
    for (const kind of [
      "project",
      "profile",
      "service",
      "earnings",
      "laptop",
      "briefcase",
      "users",
    ]) {
      assert.ok(html.includes(`data-artwork="${kind}"`));
    }
    assert.equal((html.match(/class="miu-journey-artwork"/g) ?? []).length, 7);
    assert.match(html, /miu-journey-objects-light-crimson-v3\.webp/);
    assert.doesNotMatch(
      html,
      /miu-profile-stars|miu-earnings-chart|miu-laptop-keyboard/,
    );
    assert.doesNotMatch(
      html,
      /miu-connections|miu-light-trails|data-ribbon|miu-ribbon-tips/,
    );
    assert.doesNotMatch(html, /Order details · No payment taken/);
    assert.match(html, /id="hero-discover"/);
    assert.doesNotMatch(
      html,
      /miu-story-rail|miu-story-progress|miu-story-chapters/,
    );
    assert.match(html, /Create Impact\./);
    assert.doesNotMatch(html, /<video\b/);
    assert.match(html, /aria-label="Choose Hire or Work"/);
    assert.match(html, /aria-pressed="false">Hire<\/button>/);
    assert.match(html, /aria-pressed="true">Work<\/button>/);
    assert.doesNotMatch(
      html,
      /All categories|landing-category-select|landing-category-option/,
    );
    assert.match(
      html,
      /id="categories-title">Explore your next direction<\/h2>/,
    );
    assert.doesNotMatch(
      html,
      /Phase 1 demo session controls|Simulated session controls|Demo navigation/,
    );
    assert.match(html, /Software development/);
    assert.match(html, /Video editing/);
    assert.match(html, /aria-label="Scroll categories left"/);
    assert.match(html, /aria-label="Scroll categories right"/);
    assert.match(html, /id="landing-category-track"[^>]*tabindex="0"/);
    assert.equal(
      (html.match(/class="landing-category-card"/g) ?? []).length,
      7,
    );
    assert.equal((html.match(/data-reveal-repeat="true"/g) ?? []).length, 7);
    for (const filter of [
      "category=graphic_design", "category=web_development", "category=writing",
      "q=Translation", "q=Marketing", "q=Video", "q=Tutoring",
    ]) {
      assert.ok(html.includes(`href="/projects?${filter}"`), filter);
    }
    assert.equal((html.match(/class="landing-step-number"/g) ?? []).length, 3);
    assert.match(html, /<ol class="landing-timeline-list">/);
    assert.doesNotMatch(html, /data-motion-ready="true"/);
    const hero = html.match(
      /<section class="landing-hero"[\s\S]*?<\/section>/,
    )[0];
    assert.doesNotMatch(hero, /landing-category-card/);
    assert.ok(html.indexOf('id="categories-title"') > html.indexOf(hero));
    assert.ok(
      html.indexOf('id="categories-title"') < html.indexOf('id="how-it-works"'),
    );
    assert.match(html, /Hire Talent/);
    assert.match(html, /Find Work/);
    // Desktop disclosures, language, appearance and mobile drawer.
    assert.equal((html.match(/aria-expanded="false"/g) ?? []).length, 5);
    assert.match(html, /aria-label="Open navigation" aria-haspopup="dialog"/);
    assert.match(html, /href="\/#student-talent"/);
    const footer = html.match(/<footer class="landing-footer">[\s\S]*?<\/footer>/)[0];
    for (const path of [
      "/freelancers", "/recommendations", "/how-it-works", "/about", "/help",
      "/support/contact", "/terms", "/privacy", "/loading-demo", "/error-demo",
      "/SuperAdmin",
    ]) {
      assert.ok(footer.includes(`href="${path}"`), path);
    }
    assert.match(html, /href="\/register\?role=student"/);
    assert.match(html, /<label[^>]+for="landing-query"/);
    assert.match(html, /<dialog[^>]+aria-labelledby="preview-title"/);
    assert.doesNotMatch(
      html,
      /routing placeholder only|figma\.com\/api\/mcp\/asset|\/client\/projects\/new/,
    );
    assert.equal((html.match(/class="landing-avatar"/g) ?? []).length, 3);
    const studentCards = [
      ...html.matchAll(
        /<article class="landing-card landing-student[^"]*"[\s\S]*?<\/article>/g,
      ),
    ].map((match) => match[0]);
    assert.equal(studentCards.length, 3);
    assert.match(studentCards[1], /landing-student-featured/);
    assert.match(studentCards[1], /Omar Hassan/);
    assert.match(studentCards[1], /Highest-rated student in these results/);
  } finally {
    await vite.close();
  }
});

test("public website routes render real pages in one shell with safe destinations", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: AppRouter } = await vite.ssrLoadModule(
      "/src/app/router.jsx",
    );
    const { default: AuthProvider } = await vite.ssrLoadModule(
      "/src/contexts/AuthProvider.jsx",
    );
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    const renderRoute = (path, provider = AuthProvider, value) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            provider,
            value ? { value } : null,
            React.createElement(AppRouter),
          ),
        ),
      );
    for (const [path, text] of [
      ["/", "Your Skills"],
      ["/about", "From university learning to practical experience"],
      ["/how-it-works", "Planned service journey"],
      ["/terms", "Terms of service have not been published"],
      ["/privacy", "A privacy policy has not been published"],
      ["/loading-demo", "Interactive loading example"],
      ["/error-demo", "Empty and error states"],
    ]) {
      const html = renderRoute(path);
      if (path !== "/") {
        assert.doesNotMatch(html, /class="homepage-theme"/);
      }
      assert.ok(html.replace(/<[^>]*>/g, "").includes(text), path);
      assert.equal((html.match(/<main\b/g) ?? []).length, 1, path);
      assert.equal((html.match(/<footer\b/g) ?? []).length, 1, path);
      assert.equal((html.match(/<h1\b/g) ?? []).length, 1, path);
      assert.match(html, /class="public-header scroll-header"/);
      assert.doesNotMatch(
        html,
        /Phase 1 demo session controls|Simulated session controls|Demo navigation/,
      );
      assert.doesNotMatch(
        html,
        /routing placeholder only|href="\/services\/service_/,
      );
      if (path === "/how-it-works")
        assert.equal(
          (html.match(/<section class="m4-how-it-works"/g) ?? []).length,
          1,
        );
    }
    const home = renderRoute("/");
    for (const path of ["/login", "/register", "/projects", "/services"]) {
      assert.doesNotMatch(renderRoute(path), /class="homepage-theme"/);
    }
    assert.match(home, /href="\/projects"/);
    assert.doesNotMatch(home, /m4-landing|miu-public-footer/);
    const loggedIn = renderRoute("/", AuthContext.Provider, {
      session: {
        status: "authenticated",
        user: {
          id: "student_002",
          displayName: "Omar Nabil",
          role: "student",
          accountStatus: "active",
          verificationStatus: "approved",
        },
      },
    });
    assert.match(loggedIn, /href="\/profile"/);
    assert.match(loggedIn, /My workspace/);
    assert.match(loggedIn, /Sign out/);
    assert.doesNotMatch(
      loggedIn,
      /Simulated session controls|Phase 1 demo session controls/,
    );
    assert.doesNotMatch(loggedIn, />Log in<|>Sign up</);
    for (const role of ["student", "client"]) {
      const dashboard = renderRoute(
        `/${role}/dashboard`,
        AuthContext.Provider,
        {
          session: {
            status: "authenticated",
            user: {
              id: `registered_${role}`,
              displayName: "New account",
              role,
              accountStatus: "active",
              verificationStatus: "pending",
            },
          },
        },
      );
      assert.match(dashboard, /aria-label="Main navigation"/);
      assert.match(dashboard, /Sign out/);
      assert.doesNotMatch(
        dashboard,
        /Simulated session controls|Demo navigation|Phase 1 routing demonstration/,
      );
    }
    assert.match(renderRoute("/missing-public-page"), /Page not found/);
  } finally {
    await vite.close();
  }
});

test("proposal routes render eligible, missing, closed, and submitted states", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: AppRouter } = await vite.ssrLoadModule(
      "/src/app/router.jsx",
    );
    const { AuthContext } = await vite.ssrLoadModule(
      "/src/contexts/AuthContext.js",
    );
    const { default: ProposalEntry } = await vite.ssrLoadModule(
      "/src/features/proposals/ProposalEntry.jsx",
    );
    const { projects } = await vite.ssrLoadModule(
      "/src/data/fixtures/marketplace.js",
    );
    const student = {
      id: "render_test_student",
      displayName: "Demo Student",
      role: "student",
      accountStatus: "active",
      verificationStatus: "approved",
    };
    const withSession = (user, child, id) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [`/projects/${id}/propose`] },
          React.createElement(
            AuthContext.Provider,
            { value: { session: { status: "authenticated", user } } },
            child,
          ),
        ),
      );
    // Through the router the page loads the project from the API.
    assert.match(
      withSession(student, React.createElement(AppRouter), "project_001"),
      /Loading project/,
    );
    const entry = (id, data, user = student) =>
      withSession(
        user,
        React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: "/projects/:projectId/propose",
            element: React.createElement(ProposalEntry, { data }),
          }),
        ),
        id,
      );
    const project = (id) => projects.find((item) => item.id === id);
    const open = entry("project_001", { project: project("project_001"), proposal: null });
    assert.match(open, /Prepare your proposal/);
    assert.match(open, /Send proposal/);
    for (const id of ["proposal-price", "proposal-days", "proposal-cover"]) {
      assert.ok(open.includes(`for="${id}"`));
      assert.ok(open.includes(`id="${id}"`));
    }
    assert.doesNotMatch(open, /Sample attachments|Sample portfolio\.pdf/);
    const missing = entry("missing", { project: null, proposal: null });
    assert.match(missing, /Project not found/);
    assert.doesNotMatch(missing, /<form/);
    const closed = entry("project_002", { project: project("project_002"), proposal: null });
    assert.match(closed, /Proposals are closed/);
    assert.doesNotMatch(closed, /<form/);
    const submitted = entry("project_001", {
      project: project("project_001"),
      proposal: {
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        projectId: "project_001",
        studentId: student.id,
        priceEGP: 5500,
        deliveryDays: 14,
        coverMessage: "<script>fictional</script>",
        attachmentIds: [],
        status: "submitted",
        submittedAt: "2026-12-02T08:00:00Z",
        updatedAt: "2026-12-02T08:00:00Z",
      },
    });
    assert.match(submitted, /Proposal sent/);
    assert.match(submitted, /&lt;script&gt;fictional/);
    assert.doesNotMatch(submitted, /<form/);
    const client = { ...student, id: "client_001", role: "client" };
    const asClient = entry("project_001", { project: project("project_001"), proposal: null }, client);
    assert.match(asClient, /Sign in with a student account/);
    assert.doesNotMatch(asClient, /<form/);
  } finally {
    await vite.close();
  }
});

test("public project routes render marketplace screens, not placeholders", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });

  try {
    const { default: AppRouter } = await vite.ssrLoadModule(
      "/src/app/router.jsx",
    );
    const { default: AuthProvider } = await vite.ssrLoadModule(
      "/src/contexts/AuthProvider.jsx",
    );
    const renderRoute = (path) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            AuthProvider,
            null,
            React.createElement(AppRouter),
          ),
        ),
      );
    const { default: ProjectsCatalogue } = await vite.ssrLoadModule(
      "/src/features/projects/ProjectsCatalogue.jsx",
    );
    const { default: ProjectDetails } = await vite.ssrLoadModule(
      "/src/features/projects/ProjectDetails.jsx",
    );
    const { projects } = await vite.ssrLoadModule(
      "/src/data/fixtures/marketplace.js",
    );
    // Through the router both pages load from the API.
    assert.match(renderRoute("/projects"), /Loading/);
    const routedDetails = renderRoute("/projects/project_001");
    assert.match(routedDetails, /Loading project/);
    assert.match(routedDetails, /<header[^>]*class="public-header scroll-header"/);
    const page = (path, element) =>
      renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(AuthProvider, null, element),
        ),
      );
    const catalogue = (path, filters = {}) =>
      page(path, React.createElement(ProjectsCatalogue, { projects, ...filters }));
    const catalogueHtml = catalogue("/projects");
    const detailsHtml = page(
      "/projects/project_001",
      React.createElement(ProjectDetails, {
        projectId: "project_001",
        project: projects.find((item) => item.id === "project_001"),
        onBack: () => {},
      }),
    );

    assert.match(catalogueHtml, /The project marketplace/i);
    assert.match(catalogueHtml, /Projects to explore/i);
    for (const filter of [
      "category=writing", "q=Translation", "q=Marketing", "q=Video", "q=Tutoring",
    ]) {
      assert.ok(catalogueHtml.includes(`href="/projects?${filter}"`), filter);
    }
    assert.match(catalogueHtml, /Build a responsive event website/i);
    const designProjects = catalogue("/projects?category=graphic_design", {
      initialCategoryId: "graphic_design",
    });
    assert.match(designProjects, /Create a student club brand kit/i);
    const designResults = designProjects.split('id="project-results"')[1];
    assert.doesNotMatch(designResults, /Build a responsive event website/i);
    assert.match(
      catalogue("/projects?q=Tutoring", { initialQuery: "Tutoring" }),
      /No matching projects/i,
    );
    // The freelancer directory filters on the server (see features/freelancers tests).
    const webTalent = renderRoute("/freelancers?category=web_development");
    assert.match(webTalent, /Loading student service providers/);
    assert.doesNotMatch(webTalent, /Omar Nabil|Salma Farid/);
    assert.match(detailsHtml, /Scope of work/i);
    assert.match(detailsHtml, /Expected deliverables/i);
    assert.match(detailsHtml, /Browse projects/i);
    assert.doesNotMatch(detailsHtml, />Explore opportunities<|>Phase 1 preview</i);
    for (const html of [catalogueHtml, detailsHtml]) {
      assert.doesNotMatch(html, /routing placeholder only/i);
      assert.doesNotMatch(html, /Phase 1 routing demonstration/i);
    }
  } finally {
    await vite.close();
  }
});

test("all five authentication routes render labeled forms or role selection", async () => {
  const vite = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  });
  try {
    const { default: AppRouter } = await vite.ssrLoadModule(
      "/src/app/router.jsx",
    );
    const { default: AuthProvider } = await vite.ssrLoadModule(
      "/src/contexts/AuthProvider.jsx",
    );
    for (const [path, heading] of [
      ["/login", "Sign in"],
      ["/login?role=student", "Sign in"],
      ["/login?role=client", "Sign in"],
      ["/register", "Choose your account role"],
      ["/register?role=student", "Join as a student"],
      ["/register?role=client", "Join as a client"],
      ["/register?role=super_admin", "Choose your account role"],
      ["/register/role", "Choose your account role"],
      ["/forgot-password", "Forgot password"],
      ["/reset-password", "Reset password"],
    ]) {
      const html = renderToStaticMarkup(
        React.createElement(
          MemoryRouter,
          { initialEntries: [path] },
          React.createElement(
            AuthProvider,
            null,
            React.createElement(AppRouter),
          ),
        ),
      );
      assert.ok(html.includes(heading), path);
      if (path.startsWith("/login")) {
        assert.match(html, /<h1[^>]*>Sign in<\/h1>/);
        assert.match(html, /class="auth-card auth-card--wide"/);
      }
      if (html.includes('class="auth-prototype-note"')) {
        if (path.startsWith("/register") && !path.includes("method=google")) {
          assert.match(
            html,
            /Email registration saves your account on the server/,
          );
          assert.doesNotMatch(
            html,
            /Accounts stay in this browser until site data is cleared/,
          );
        } else if (path.startsWith("/login")) {
          assert.match(html, /Sign in with your saved account/);
          assert.doesNotMatch(html, /Demo password|admin_001@example.test/);
        } else {
          assert.match(html, /Request a secure password reset link by email/);
        }
      }
      assert.doesNotMatch(html, /routing placeholder only/i);
      if (/^\/(login|register)\b/.test(path)) {
        assert.doesNotMatch(html, /Public navigation/);
        assert.match(html, /class="auth-account-header scroll-header"/);
        assert.match(html, /class="auth-home-link"[^>]*href="\/"/);
        assert.doesNotMatch(
          html,
          /class="language-control"|aria-label="Dark mode"/,
        );
        if (/^\/register\?role=(student|client)$/.test(path)) {
          assert.match(html, /Change account type/);
          for (const role of ["student", "client"]) {
            assert.ok(html.includes(`href="/register?role=${role}"`));
          }
        } else {
          assert.doesNotMatch(html, /Change account type/);
        }
      } else {
        assert.match(html, /Public navigation/);
      }
      assert.doesNotMatch(
        html,
        /Simulated session controls|Demo navigation|Phase 1 routing demonstration/,
      );
      if (
        !["/register/role", "/register", "/register?role=super_admin", "/reset-password"].includes(
          path,
        )
      ) {
        assert.match(html, /<form/);
        assert.match(html, /<label[^>]+for=/);
        assert.doesNotMatch(html.replace(/<[^>]*>/g, " "), /Prototype|Phase 1/);
        assert.match(html, /class="auth-input"/);
        assert.match(html, /required=""/);
      }
      if (path === "/register") {
        assert.match(html, /href="\/register\?role=student"/);
        assert.match(html, /href="\/register\?role=client"/);
        assert.doesNotMatch(html, /<form/);
      }
      if (/^\/register\?role=(student|client)$/.test(path)) {
        assert.match(
          html,
          /<input(?=[^>]*name="confirmPassword")(?=[^>]*type="password")(?=[^>]*required="")[^>]*>/,
        );
        assert.match(html, /name="firstName"/);
        assert.match(html, /name="lastName"/);
        assert.match(html, /name="email"[\s\S]*name="password"/);
        if (path.endsWith("student")) {
          assert.match(html, /University Email/);
          assert.match(html, /@miuegypt\.edu\.eg/);
        } else {
          assert.doesNotMatch(html, /University Email|@miuegypt\.edu\.eg/);
        }
        assert.match(
          html,
          /class="disclosure auth-country"[\s\S]*?>Egypt<\/span>/,
        );
        assert.match(
          html,
          /<input(?=[^>]*name="emailSubscription")(?=[^>]*checked="")[^>]*>/,
        );
        assert.match(
          html,
          /<input(?=[^>]*name="acceptTerms")(?=[^>]*required="")(?![^>]*checked="")[^>]*>/,
        );
        assert.match(html, /href="\/terms#user-agreement"/);
        assert.match(html, /aria-label="Show Password"/);
        assert.match(html, /lucide-eye-off/);
        assert.match(html, /Sign up with Google/);
        assert.doesNotMatch(html, /google.student@/);
      }
      if (path === "/reset-password")
        assert.match(html, /This reset link is invalid or expired/);
      if (/^\/login\b|^\/register\?role=(student|client)$/.test(path)) {
        assert.match(html, /auth-submit--pill[^>]*>[\s\S]*?lucide-arrow-right/);
      }
      if (path === "/login") assert.match(html, /Sign in with Google/);
      if (path === "/login") {
        assert.match(
          html,
          /<\/button><p[^>]*><a[^>]*href="\/forgot-password"[^>]*>Forgot Password\?<\/a>/,
        );
      }
    }
  } finally {
    await vite.close();
  }
});
