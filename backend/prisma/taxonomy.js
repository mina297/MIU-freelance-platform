// Initial categories and skills. IDs mirror frontend/src/data/fixtures/marketplace.js
// so existing fictional listings keep referencing valid identifiers.
const CATEGORIES = Object.freeze([
  { id: "web_development", label: "Web Development" },
  { id: "graphic_design", label: "Graphic Design" },
  { id: "writing", label: "Writing & Content" },
]);

const SKILLS = Object.freeze([
  { id: "react", label: "React" },
  { id: "responsive_design", label: "Responsive Design" },
  { id: "figma", label: "Figma" },
  { id: "content_writing", label: "Content Writing" },
]);

module.exports = { CATEGORIES, SKILLS };
