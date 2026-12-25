import { useContext } from "react";
import { ApplicationShellContext } from "../../components/navigation/NavigationContext.js";
import ThemeToggle from "../../theme/ThemeToggle.jsx";
import LanguageControl from "../../i18n/LanguageControl.jsx";
import "./catalogueHeader.css";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useMemo, useState } from "react";
import { useRemoteData } from "../../hooks/useRemoteData.js";
import { loadOpenProjects } from "../../api/projectsApi.js";
import LoadingState from "../../components/feedback/LoadingState.jsx";
import ErrorState from "../../components/feedback/ErrorState.jsx";
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import miuLogo from "../../assets/figma/miu-anniversary-logo.png";
import { PROJECT_STATUS } from "../marketplace/constants.js";
import { useTaxonomy } from "../marketplace/taxonomy.js";
import { findProjects } from "../marketplace/selectors.js";
import {
  budgetOptions,
  categories,
  categoryNames,
  disciplineFilter,
  matchesBudget,
  skillNames,
} from "./catalogueModel.js";
import CategoryCard from "./CategoryCard.jsx";
import FilterPanel from "./FilterPanel.jsx";
import ProjectCard from "./ProjectCard.jsx";
import ProjectsHero from "./ProjectsHero.jsx";

export default function ProjectsCatalogue({
  onOpenProject,
  onCreateProject,
  initialCategoryId = "",
  initialQuery = "",
  projects: suppliedProjects,
}) {
  const applicationShell = useContext(ApplicationShellContext);
  const { t, count } = useLanguage();

  useTaxonomy(); // cards and filter chips show the server's category and skill names
  const remote = useRemoteData(suppliedProjects, loadOpenProjects, "open-projects");
  const openProjects = useMemo(
    () =>
      (remote.data ?? []).filter(
        (project) => project.status === PROJECT_STATUS.OPEN,
      ),
    [remote.data],
  );
  const [expandedDisciplines, setExpandedDisciplines] = useState(() =>
    categories.slice(4).some(({ keyword }) => keyword === initialQuery),
  );
  const [searchDraft, setSearchDraft] = useState(initialQuery);
  const [query, setQuery] = useState(initialQuery);
  const [categoryId, setCategoryId] = useState(
    categoryNames.has(initialCategoryId) ? initialCategoryId : "",
  );
  const [previousSearch, setPreviousSearch] = useState({
    category: initialCategoryId,
    query: initialQuery,
  });
  if (previousSearch.category !== initialCategoryId || previousSearch.query !== initialQuery) {
    setPreviousSearch({ category: initialCategoryId, query: initialQuery });
    setSearchDraft(initialQuery);
    setQuery(initialQuery);
    setCategoryId(categoryNames.has(initialCategoryId) ? initialCategoryId : "");
  }

  const [skillId, setSkillId] = useState("");
  const [budget, setBudget] = useState("all");
  const [sort, setSort] = useState("newest");
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [saveNotice, setSaveNotice] = useState("");

  const results = useMemo(() => {
    const matches = findProjects(
      {
        query,
        categoryId,
        skillId,
        status: PROJECT_STATUS.OPEN,
      },
      { projects: openProjects },
    );
    return matches
      .filter((project) => matchesBudget(project.budgetEGP, budget))
      .filter((project) => !savedOnly || savedIds.includes(project.id))
      .sort((a, b) => {
        if (sort === "budget_low") return a.budgetEGP - b.budgetEGP;
        if (sort === "budget_high") return b.budgetEGP - a.budgetEGP;
        return String(b.publishedAt ?? b.createdAt).localeCompare(
          String(a.publishedAt ?? a.createdAt),
        );
      });
  }, [
    query,
    categoryId,
    skillId,
    budget,
    sort,
    savedOnly,
    savedIds,
    openProjects,
  ]);

  function clearFilters() {
    setSearchDraft("");
    setQuery("");
    setCategoryId("");
    setSkillId("");
    setBudget("all");
    setSort("newest");
    setSavedOnly(false);
  }

  function selectDiscipline(event, discipline) {
    if (
      event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.altKey || event.shiftKey
    ) return;
    const filter = disciplineFilter(discipline);
    setCategoryId(filter.category ?? "");
    setQuery(filter.q ?? "");
    setSearchDraft(filter.q ?? "");
  }

  function toggleSaved(projectId) {
    const projectTitle =
      openProjects.find(({ id }) => id === projectId)?.title ?? "Project";
    setSaveNotice(
      savedIds.includes(projectId)
        ? `${projectTitle} removed from your saved list.`
        : `${projectTitle} saved for this preview.`,
    );
    setSavedIds((current) =>
      current.includes(projectId)
        ? current.filter((id) => id !== projectId)
        : [...current, projectId],
    );
  }

  const activeFilters = [
    query && {
      key: "query",
      label: `“${query}”`,
      clear: () => {
        setSearchDraft("");
        setQuery("");
      },
    },
    categoryId && {
      key: "category",
      label: categoryNames.get(categoryId),
      clear: () => setCategoryId(""),
    },
    skillId && {
      key: "skill",
      label: skillNames.get(skillId),
      clear: () => setSkillId(""),
    },
    budget !== "all" && {
      key: "budget",
      label: budgetOptions.find(({ value }) => value === budget)?.label,
      clear: () => setBudget("all"),
    },
    savedOnly && {
      key: "saved",
      label: "Saved only",
      clear: () => setSavedOnly(false),
    },
  ].filter(Boolean);
  const heroProject = openProjects[0];

  return (
    <div className="min-h-screen bg-[color:var(--theme-subtle-surface,#eee9ed)] font-sans text-[color:var(--theme-text,#262126)]">
      <a
        href="#project-results"
        className="sr-only z-50 rounded-lg bg-[var(--theme-surface,#fff)] p-3 text-[var(--theme-accent,var(--color-miu-red))] focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {t("Skip to projects")}
      </a>
      <p role="status" className="sr-only">
        {saveNotice}
      </p>
      {!applicationShell && <header data-catalogue-navigation="true" className="border-b border-[color:var(--theme-border,#cdbfc5)] bg-[var(--theme-surface,#fff)]">
        <div className="catalogue-header-row">
          <div className="flex items-center gap-5">
            <img
              src={miuLogo}
              alt={t("Misr International University")}
              className="h-12 w-auto max-w-[150px] object-contain"
            />
            <span
              className="hidden h-7 w-px bg-[color:var(--theme-subtle-surface,#e7e0e1)] sm:block"
              aria-hidden="true"
            />
            <span className="hidden text-sm font-bold text-[color:var(--theme-text,#3e3036)] sm:block">
              {t("Freelance")}
              <span className="text-[var(--theme-accent,var(--color-miu-red))]">
                .
              </span>
            </span>
          </div>
          <nav
            aria-label={t("Catalogue navigation")}
            className="hidden items-center gap-7 text-sm font-semibold text-[color:var(--theme-muted-text,#67515c)] md:flex"
          >
            <a
              href="#discover"
              className="py-3 hover:text-[var(--theme-accent,var(--color-miu-red))] focus-visible:outline-2 focus-visible:outline-miu-red"
            >
              {t("Discover")}
            </a>
            <a
              href="#project-results"
              onClick={() => setSavedOnly(false)}
              className={`border-b-2 py-3 focus-visible:outline-2 focus-visible:outline-miu-red ${savedOnly ? "border-transparent hover:text-[var(--theme-accent,var(--color-miu-red))]" : "border-miu-red text-[var(--theme-accent,var(--color-miu-red))]"}`}
            >
              {t("Projects")}
            </a>
            <a
              href="#project-results"
              onClick={() => setSavedOnly(true)}
              className={`flex items-center gap-2 border-b-2 py-3 hover:text-[var(--theme-accent,var(--color-miu-red))] focus-visible:outline-2 focus-visible:outline-miu-red ${savedOnly ? "border-miu-red text-[var(--theme-accent,var(--color-miu-red))]" : "border-transparent"}`}
            >
              <Bookmark size={15} aria-hidden="true" /> {t("Saved")}{" "}
              <span className="rounded-full bg-[color:var(--theme-accent-surface,#f8edf0)] px-2 py-0.5 text-xs text-[var(--theme-accent,var(--color-miu-red))]">
                {savedIds.length}
              </span>
            </a>
          </nav>
          <div className="catalogue-header-actions"><LanguageControl /><ThemeToggle />
          {onCreateProject ? (
            <button
              type="button"
              onClick={onCreateProject}
              className="min-h-11 shrink-0 rounded-lg border border-miu-red bg-miu-red px-4 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
            >
              {t("Post a project")}
            </button>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full bg-[color:var(--theme-accent-surface,#fdf2f3)] px-3 py-1.5 text-xs font-semibold text-[color:var(--theme-accent,#a52234)]">
              <span
                className="size-1.5 rounded-full bg-miu-red"
                aria-hidden="true"
              />{" "}
              {t("Phase 1 preview")}
            </span>
          )}
        </div>
          </div>
      </header>}

      <main>
        <ProjectsHero project={heroProject} />

        <div className="relative z-10 mx-auto -mt-10 max-w-[1280px] px-5 sm:px-8 lg:px-10">
          <form
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              setQuery(searchDraft.trim());
            }}
            className="flex flex-col gap-3 rounded-2xl border-2 border-[color:var(--theme-border,#b78c9e)] focus-within:ring-2 focus-within:ring-miu-red/40 focus-within:ring-offset-2 bg-[var(--theme-surface,#fff)] p-3 shadow-[0_22px_50px_-29px_rgba(72,20,34,0.48)] sm:flex-row sm:items-center"
          >
            <span className="hidden size-12 shrink-0 place-items-center rounded-xl bg-[color:var(--theme-accent-surface,#fdf1f3)] text-[var(--theme-accent,var(--color-miu-red))] sm:grid">
              <Search size={22} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1 px-1">
              <label
                htmlFor="project-search"
                className="mb-1 block text-xs font-bold uppercase tracking-[0.12em] text-[color:var(--theme-accent,#a24453)]"
              >
                {t("Discover projects")}
              </label>
              <input
                id="project-search"
                value={searchDraft}
                onChange={(event) => setSearchDraft(event.target.value)}
                placeholder={t("Search project titles or keywords...")}
                className="w-full bg-transparent py-1 text-sm text-[color:var(--theme-text,#2f272b)] outline-none placeholder:text-[color:var(--theme-muted-text,#a99fa3)]"
              />
            </div>
            {searchDraft && (
              <button
                type="button"
                onClick={() => {
                  setSearchDraft("");
                  setQuery("");
                }}
                aria-label={t("Clear search")}
                className="self-end grid size-11 place-items-center rounded-lg text-[color:var(--theme-muted-text,#796b72)] hover:bg-[color:var(--theme-accent-surface,#faf3f4)] focus-visible:outline-2 focus-visible:outline-miu-red sm:self-auto"
              >
                <X size={18} aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-miu-red px-7 text-sm font-bold text-white transition-colors hover:bg-miu-red-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
            >
              {t("Find projects")} <ArrowRight size={17} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="mx-auto max-w-[1280px] px-5 pb-20 pt-12 sm:px-8 lg:px-10">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--theme-accent,var(--color-miu-red))]">
                {t("Browse by discipline")}
              </p>
              <h2 className="mt-1 text-2xl font-bold tracking-[-0.04em] text-[color:var(--theme-text,#2b2227)] sm:text-3xl">
                {t("Find your kind of work")}
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              <p className="max-w-md text-sm leading-6 text-[color:var(--theme-muted-text,#797075)]">
                {t("Explore opportunities shaped around your interests and skills.")}
              </p>
              <button
                type="button"
                aria-expanded={expandedDisciplines}
                aria-controls="project-disciplines"
                onClick={() => setExpandedDisciplines((expanded) => !expanded)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-[var(--theme-border)] bg-[var(--theme-surface)] px-4 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
              >
                {t(expandedDisciplines ? "Show less" : "Show more")}
                <ChevronDown
                  size={16}
                  aria-hidden="true"
                  className={expandedDisciplines ? "rotate-180" : undefined}
                />
              </button>
            </div>
          </div>
          <div
            id="project-disciplines"
            role="group"
            aria-label={t("Project categories")}
            className="grid grid-cols-2 gap-4 lg:grid-cols-4"
          >
            {categories.map((category, index) => (
              <div
                key={category.id || category.keyword || "all"}
                hidden={index >= 4 && !expandedDisciplines}
                className="min-w-0"
              >
                <CategoryCard
                  category={category}
                  selected={
                    category.keyword
                      ? !categoryId && query.toLowerCase() === category.keyword.toLowerCase()
                      : category.id ? categoryId === category.id : !categoryId && !query
                  }
                  count={findProjects(
                    { categoryId: category.id, query: category.keyword },
                    { projects: openProjects },
                  ).length}
                  onSelect={(event) => selectDiscipline(event, category)}
                />
              </div>
            ))}
          </div>

          <div className="mt-14 grid gap-7 lg:grid-cols-[250px_minmax(0,1fr)] lg:items-start">
            <div className="lg:sticky lg:top-6">
              <button
                type="button"
                aria-expanded={filtersOpen}
                aria-controls="catalogue-filters"
                onClick={() => setFiltersOpen((value) => !value)}
                className="flex min-h-12 w-full items-center justify-between rounded-xl border border-[color:var(--theme-border,#bca3af)] bg-[var(--theme-surface,#fff)] px-4 text-sm font-semibold text-[color:var(--theme-accent,#6f3d50)] lg:hidden"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal size={17} aria-hidden="true" />
                  {t("Refine results")}{" "}
                  {activeFilters.length > 0 && `(${activeFilters.length})`}
                </span>
                <ChevronDown
                  size={17}
                  className={filtersOpen ? "rotate-180" : ""}
                  aria-hidden="true"
                />
              </button>
              <div
                id="catalogue-filters"
                className={`${filtersOpen ? "mt-3 block" : "hidden"} lg:mt-0 lg:block`}
              >
                <FilterPanel
                  budget={budget}
                  setBudget={setBudget}
                  skillId={skillId}
                  setSkillId={setSkillId}
                  savedOnly={savedOnly}
                  setSavedOnly={setSavedOnly}
                  clearFilters={clearFilters}
                  savedCount={savedIds.length}
                />
              </div>
            </div>
            <section
              id="project-results"
              aria-labelledby="results-heading"
              className="min-w-0 scroll-mt-6"
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--theme-accent,var(--color-miu-red))]">
                    {t("Fresh opportunities")}
                  </p>
                  <h2
                    id="results-heading"
                    className="mt-1 text-[28px] font-bold tracking-[-0.04em] text-[color:var(--theme-text,#2b2227)] sm:text-[34px]"
                  >
                    {t("Projects to explore")}
                  </h2>
                  <p
                    role="status"
                    className="mt-1 text-sm text-[color:var(--theme-muted-text,#80777c)]"
                  >
                    {count("project", results.length)} {t("found")}
                  </p>
                </div>
                <div>
                  <label
                    htmlFor="project-sort"
                    className="me-2 text-xs font-medium text-[color:var(--theme-muted-text,#837a7f)]"
                  >
                    {t("Sort by")}
                  </label>
                  <select
                    id="project-sort"
                    value={sort}
                    onChange={(event) => setSort(event.target.value)}
                    className="rounded-xl border border-[color:var(--theme-border,#ab95a1)] bg-[var(--theme-surface,#fff)] px-3 py-2.5 text-sm font-semibold text-[color:var(--theme-text,#40363b)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
                  >
                    <option value="newest">{t("Newest first")}</option>
                    <option value="budget_low">
                      {t("Budget: low to high")}
                    </option>
                    <option value="budget_high">
                      {t("Budget: high to low")}
                    </option>
                  </select>
                </div>
              </div>
              {activeFilters.length > 0 && (
                <div
                  aria-label={t("Active filters")}
                  className="mt-5 flex flex-wrap items-center gap-2"
                >
                  {activeFilters.map((filter) => (
                    <button
                      key={filter.key}
                      type="button"
                      onClick={filter.clear}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[color:var(--theme-border,#c58e9f)] bg-[color:var(--theme-accent-surface,#fbeaf0)] px-3 py-1.5 text-xs font-semibold text-[color:var(--theme-accent,#a52c3d)] hover:bg-[color:var(--theme-accent-surface,#fce9ec)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
                    >
                      {filter.label}
                      <X size={13} aria-hidden="true" />
                      <span className="sr-only">{t("Remove filter")}</span>
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="px-2 py-1.5 text-xs font-semibold text-[color:var(--theme-muted-text,#80767b)] hover:text-[var(--theme-accent,var(--color-miu-red))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
                  >
                    {t("Clear all")}
                  </button>
                </div>
              )}
              {remote.state === "loading" ? (
                <div className="mt-6">
                  <LoadingState message={t("Loading projects…")} />
                </div>
              ) : remote.state === "error" ? (
                <div className="mt-6">
                  <ErrorState
                    title={t("Projects could not be loaded")}
                    onRetry={remote.retry}
                  />
                </div>
              ) : results.length ? (
                <div className="mt-6 space-y-4">
                  {results.map((project, index) => (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      featured={
                        index === 0 &&
                        sort === "newest" &&
                        activeFilters.length === 0
                      }
                      saved={savedIds.includes(project.id)}
                      onToggleSaved={toggleSaved}
                      onOpenProject={onOpenProject}
                    />
                  ))}
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-dashed border-[color:var(--theme-border,#bda0ad)] bg-[color:var(--theme-accent-surface,#faf7f9)] px-6 py-16 text-center">
                  <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-[color:var(--theme-accent-surface,#fdf2f3)] text-[var(--theme-accent,var(--color-miu-red))]">
                    <Search size={28} aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 text-xl font-bold">
                    {openProjects.length
                      ? t("No matching projects")
                      : t("No open projects right now")}
                  </h3>
                  <p className="mt-2 text-sm text-[color:var(--theme-muted-text,#7d7379)]">
                    {!openProjects.length
                      ? t(
                          "All current projects are unavailable for new proposals. Check back for new opportunities.",
                        )
                      : savedOnly
                        ? t(
                            "Save a project or turn off the saved filter to see more.",
                          )
                        : t("Try another keyword or adjust your filters.")}
                  </p>
                  {openProjects.length > 0 && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="mt-6 inline-flex items-center gap-2 rounded-xl bg-miu-red px-5 py-3 text-sm font-semibold text-white hover:bg-miu-red-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-miu-red"
                    >
                      <RotateCcw size={16} aria-hidden="true" />{" "}
                      {t("Clear filters")}
                    </button>
                  )}
                </div>
              )}
              <p className="mt-5 text-xs leading-5 text-[color:var(--theme-muted-text,#968c91)]">
                {t(
                  "Open projects from clients. Saved projects stay only while this page is open.",
                )}
              </p>
            </section>
          </div>
        </div>
      </main>
      <footer className="border-t border-[color:var(--theme-border,#cdbfc5)] bg-[var(--theme-surface,#fff)]">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 py-7 text-xs text-[color:var(--theme-muted-text,#75616b)] sm:px-8 lg:px-10">
          <span className="text-sm font-bold text-[color:var(--theme-accent,#4a2939)]">
            {t("MIU Freelance")}
            <span className="text-[var(--theme-accent,var(--color-miu-red))]">
              .
            </span>
          </span>
          <span>{t("Student talent. Thoughtful work.")}</span>
          <a
            href="#discover"
            className="inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--theme-accent,var(--color-miu-red))] hover:underline focus-visible:outline-2 focus-visible:outline-miu-red"
          >
            {t("Back to discovery")} <ArrowRight size={14} aria-hidden="true" />
          </a>
        </div>
      </footer>
    </div>
  );
}
