const toDataUrl = async (url: string) => {
  const blob = await (await fetch(url)).blob();
  return await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
};

const familyOf = (value: string) => value.split(",")[0]!.trim().replace(/^["']|["']$/g, "");

/**
 * Collect the page CSS for PDF export. Fonts the page uses are embedded as data URLs,
 * so the PDF renderer never has to fetch anything.
 */
export async function buildExportCss(page: Element): Promise<string> {
  const used = new Set<string>();
  for (const el of [page, ...Array.from(page.querySelectorAll("*"))]) used.add(familyOf(getComputedStyle(el).fontFamily));

  const plain: string[] = [];
  const fonts: { rule: CSSFontFaceRule; url: string }[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSFontFaceRule) {
        const family = familyOf(rule.style.getPropertyValue("font-family"));
        const range = rule.style.getPropertyValue("unicode-range");
        const url = rule.style.getPropertyValue("src").match(/url\("?([^")]+\.woff2)"?\)/)?.[1];
        // Basic Latin covers English resumes; skip Cyrillic, Greek, Vietnamese and extended sets.
        const basicLatin = !range || /U\+0+-FF\b|U\+0000-00FF/i.test(range);
        if (used.has(family) && url && basicLatin) fonts.push({ rule, url });
      } else {
        plain.push(rule.cssText);
      }
    }
  }

  const inlined = await Promise.all(
    fonts.map(async ({ rule, url }) => {
      const data = await toDataUrl(new URL(url, location.href).href);
      return rule.cssText.replace(/src:[^;]+;/, `src: url("${data}") format("woff2");`);
    }),
  );
  return [...inlined, ...plain].join("\n");
}
