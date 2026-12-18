import { getPortfolioItemsForStudent } from "../../../data/fixtures/portfolio.js";

/**
 * Read-only fixture portfolio for the sample (mock) students.
 * Real accounts load and edit their portfolio through the backend
 * (see remotePortfolio.js); nothing is stored in the browser.
 */
export function getResolvedPortfolioItems(studentId) {
  return studentId ? getPortfolioItemsForStudent(studentId) : [];
}
