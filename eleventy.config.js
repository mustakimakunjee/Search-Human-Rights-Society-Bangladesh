export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  // Admin panel (plain HTML/JS; talks to the /api functions).
  eleventyConfig.addPassthroughCopy({ "src/admin": "admin" });
  eleventyConfig.ignores.add("src/admin/**");

  eleventyConfig.addWatchTarget("src/assets/");

  // Pick the language block of a bilingual data file, falling back to English.
  eleventyConfig.addFilter("loc", (obj, lang) => {
    if (!obj) return {};
    const en = obj.en || {};
    const cur = obj[lang] || {};
    const out = { ...en };
    for (const [k, v] of Object.entries(cur)) {
      if (v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0)) out[k] = v;
    }
    return out;
  });

  // Link to the same page in the given language.
  eleventyConfig.addFilter("langUrl", (slug, lang) => {
    const s = slug ? `${slug}/` : "";
    return lang === "en" ? `/${s}` : `/${lang}/${s}`;
  });

  // Show numbers in Bengali digits on Bengali pages.
  eleventyConfig.addFilter("digits", (v, lang) => {
    const s = v === undefined || v === null ? "" : String(v);
    return lang === "bn" ? s.replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[d]) : s;
  });

  eleventyConfig.addFilter("year", () => new Date().getFullYear());

  // Turn blank-line separated text into paragraphs (escaped).
  eleventyConfig.addFilter("paras", (text) => {
    if (!text) return "";
    const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return String(text)
      .split(/\n\s*\n/)
      .map((p) => `<p>${esc(p.trim()).replace(/\n/g, "<br>")}</p>`)
      .join("\n");
  });

  return {
    dir: { input: "src", output: "_site", includes: "_includes", data: "_data" },
    templateFormats: ["njk"],
    htmlTemplateEngine: "njk",
  };
}
