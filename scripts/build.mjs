import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile, copyFile, readdir, cp, stat } from "node:fs/promises";
import { dirname, join, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { qrSvg } from "./qr.mjs";
import { createHash } from "node:crypto";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const sourcePath = join(root, "src", "apps.json");
const distPath = join(root, "dist");
const publicPath = join(root, "public");
const screenshotsSrc = join(publicPath, "screenshots");
const marketingSrc = join(publicPath, "marketingcontents");

const IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

const listScreenshots = async (slug) => {
  const dir = join(screenshotsSrc, slug);
  try {
    const entries = await readdir(dir);
    return entries
      .filter((f) => IMAGE_EXTS.has(extname(f).toLowerCase()))
      .sort((a, b) => {
        const na = parseInt(a, 10);
        const nb = parseInt(b, 10);
        if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
        return a.localeCompare(b);
      })
      .map((f) => `/screenshots/${slug}/${f}`);
  } catch {
    return [];
  }
};

// Promo images: every image in marketingcontents/<slug>/promo/ is shown, in file-name order.
// "3-one-wrong-clue.png" gets the alt text "One wrong clue" unless marketing.promo.titles names it.
const listPromos = async (app) => {
  const dir = join(marketingSrc, app.slug, "promo");
  const titles = app.marketing?.promo?.titles || {};
  const files = await readdir(dir).catch(() => []);
  return files
    .filter((f) => IMAGE_EXTS.has(extname(f).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }))
    .map((f) => {
      const words = basename(f, extname(f)).replace(/^\d+[-_ ]*/, "").replace(/[-_]+/g, " ").trim();
      return {
        src: `/marketingcontents/${app.slug}/promo/${encodeURIComponent(f)}`,
        alt: titles[f] || (words ? words[0].toUpperCase() + words.slice(1) : `${app.name} promo image`)
      };
    });
};

const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");

const slugify = (value) =>
  String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const asList = (items) =>
  `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`;

// App-specific extra sections: [{ heading, paragraphs?: [html], items?: [html] }] (trusted HTML from src/apps.json)
const extraSections = (sections = []) =>
  sections
    .map(
      (sec) =>
        `<h2>${escapeHtml(sec.heading)}</h2>${(sec.paragraphs || []).map((p) => `<p>${p}</p>`).join("")}${
          sec.items ? `<ul>${sec.items.map((i) => `<li>${i}</li>`).join("")}</ul>` : ""
        }`
    )
    .join("");

const defaultDataUsage = (app) => [
  `To operate, display, sync, update, and delete your ${app.name} app data`,
  "To provide account sign-in, account management, and optional profile features",
  "To save app preferences and settings",
  "To send notifications when you enable notification features",
  "To maintain app security, prevent abuse, and troubleshoot service issues",
  "To respond to support requests and privacy requests"
];

const defaultRetention = (app) =>
  `We keep your account information, app content, preferences, and settings while your account remains active or as needed to provide ${app.name}. If you delete your account or request deletion, we work to delete or de-identify associated app data unless retention is required by law or needed for legitimate security, integrity, dispute, or operational purposes.`;

const defaultChoices = (app) =>
  `You can update information in the app where available, sign out, disable optional permissions in your device settings, and request access, correction, or deletion of your personal information by contacting us at ${app.supportEmail}.`;

const defaultAccountDeletionData = (app) => [
  `Your ${app.name} account identifier and account profile data controlled by the app`,
  "App content, settings, and preferences stored for your account",
  "Optional notification or device records tied to your account where applicable"
];

const writePage = async (route, html) => {
  const pageDir = join(distPath, route);
  await mkdir(pageDir, { recursive: true });
  await writeFile(join(pageDir, "index.html"), html);
};

let site = { owner: {}, apps: [] };
let assetVersion = "";

const DEFAULT_DARK = { accent: "#5eead4", on: "#04201d", deep: "#0a1716", from: "#10211f", to: "#16302c", bg: "#0a1413", card: "#12201e" };
const DEFAULT_THEME = { accent: "#0f766e", ink: "#16213a", from: "#f4f7f6", to: "#e3efec", dark: DEFAULT_DARK };
const BRAND_THEME = {
  accent: "#2563eb",
  ink: "#12182b",
  from: "#f3f5fb",
  to: "#e2e8f8",
  dark: { accent: "#60a5fa", on: "#0b1220", deep: "#0a0f1f", from: "#121a30", to: "#1a2646", bg: "#0b1020", card: "#141c32" }
};

const appTheme = (app) => ({
  ...DEFAULT_THEME,
  ...(app?.theme || {}),
  dark: { ...DEFAULT_DARK, ...(app?.theme?.dark || {}) }
});

// Emits both palettes; .mk-themed in site.css picks one based on html[data-theme].
const themeStyle = (t) =>
  Object.entries({
    "--t-accent-l": t.accent,
    "--t-strong": t.accent,
    "--t-ink-l": t.ink,
    "--t-from-l": t.from,
    "--t-to-l": t.to,
    "--t-accent-d": t.dark.accent,
    "--t-on-d": t.dark.on,
    "--t-deep-d": t.dark.deep,
    "--t-from-d": t.dark.from,
    "--t-to-d": t.dark.to,
    "--t-bg-d": t.dark.bg,
    "--t-card-d": t.dark.card
  })
    .map(([k, v]) => `${k}:${escapeHtml(v)}`)
    .join(";");

const themeToggle = `<button class="mk-theme-toggle" type="button" aria-pressed="false" aria-label="Switch to dark mode">
  <svg class="i-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>
  <svg class="i-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>
</button>`;

const iconSrc = (app) => `/icons/${app.slug}.png`;

const brandMark = `<img class="mk-logo" src="/korucuk-logo.svg" alt="" width="28" height="28">`;
const FONTS = `<link rel="stylesheet" href="/vendor/fonts/fonts.css">`;

const topBar = (app, active) => {
  const items = app
    ? [
        ["Overview", `/${app.slug}/`, "overview"],
        ["Support", `/${app.slug}/support/`, "support"],
        ["Privacy", `/${app.slug}/privacy/`, "privacy"],
        ["Terms", `/${app.slug}/terms/`, "terms"]
      ]
    : site.apps.map((a) => [a.name, `/${a.slug}/`, a.slug]);

  const nav = items
    .map(([label, href, key]) => `<a href="${href}"${active === key ? ' aria-current="page"' : ""}>${escapeHtml(label)}</a>`)
    .join("");

  const home = `<a class="mk-bar__home" href="/">${brandMark}<span>Korucuk Apps</span></a>`;
  const crumb = app
    ? `${home}<span class="mk-bar__sep" aria-hidden="true">/</span><a class="mk-bar__brand" href="/${app.slug}/"><img src="${escapeHtml(iconSrc(app))}" alt="" width="28" height="28"><span>${escapeHtml(app.name)}</span></a>`
    : home;
  const cta = app
    ? `<a class="mk-btn" href="/${app.slug}/#download">Download</a>`
    : `<a class="mk-btn" href="#apps">Explore apps</a>`;

  return `<header class="mk-bar">
    <div class="mk-wrap mk-bar__inner">
      ${crumb}
      <nav class="mk-bar__nav" aria-label="${app ? "App pages" : "Apps"}">${nav}</nav>
      ${cta}
    </div>
    <div class="mk-progress" aria-hidden="true"></div>
  </header>`;
};

const siteFooter = (app) => {
  const owner = site.owner;
  const email = app?.supportEmail || owner.contactEmail;
  const creatorSite = owner.personalSite || owner.website;
  const others = site.apps.filter((a) => !app || a.slug !== app.slug);

  const appLinks = app
    ? `<h3>${escapeHtml(app.name)}</h3>
        <ul>
          <li><a href="/${app.slug}/">Overview</a></li>
          <li><a href="/${app.slug}/support/">Support</a></li>
          <li><a href="/${app.slug}/privacy/">Privacy Policy</a></li>
          <li><a href="/${app.slug}/terms/">Terms of Use</a></li>
          ${app.kvkkNotice ? `<li><a href="/${app.slug}/kvkk-notice/">KVKK Disclosure Notice</a></li>` : ""}
          <li><a href="/${app.slug}/account-deletion/">Account Deletion</a></li>
          <li><a href="/${app.slug}/referrer/">Referrer Page</a></li>
        </ul>`
    : `<h3>Apps</h3>
        <ul>${site.apps.map((a) => `<li><a href="/${a.slug}/">${escapeHtml(a.name)}</a></li>`).join("")}</ul>`;

  const moreApps = others.length
    ? `<h3>${app ? "More from Korucuk Apps" : "Explore"}</h3>
        <ul>${others
          .map(
            (a) => `<li><a class="mk-footer__app" href="/${a.slug}/">
              <img src="${escapeHtml(iconSrc(a))}" alt="" width="40" height="40" loading="lazy">
              <span><strong>${escapeHtml(a.name)}</strong><span>${escapeHtml(a.platforms.join(" · "))}</span></span>
            </a></li>`
          )
          .join("")}</ul>`
    : "";

  return `<footer class="mk-footer">
    <div class="mk-wrap">
      <section class="mk-maker" aria-label="Creator">
        <div class="mk-maker__ring" aria-hidden="true">${site.apps
          .map((a, n) => `<img src="${escapeHtml(iconSrc(a))}" alt="" width="52" height="52" loading="lazy" style="--n:${n};--c:${site.apps.length}">`)
          .join("")}</div>
        <div class="mk-maker__who">
          <p class="mk-eyebrow">Creator</p>
          <p class="mk-maker__name">${escapeHtml(owner.name)}</p>
          <p>Independent maker of thoughtfully crafted apps.</p>
        </div>
        <a class="mk-maker__link" href="${escapeHtml(creatorSite)}"><img src="/korucuk-logo.svg" alt="" width="34" height="34">${escapeHtml(creatorSite.replace(/^https?:\/\//, ""))} <span aria-hidden="true">&#8599;</span></a>
      </section>
      <div class="mk-footer__grid">
        <div class="mk-footer__about">
          <a class="mk-bar__home" href="/">${brandMark}<span>Korucuk Apps</span></a>
          <p>Thoughtfully crafted apps for iOS and Android.</p>
        </div>
        <div>${appLinks}</div>
        <div>${moreApps}</div>
        <div class="mk-footer__top">
          <p class="mk-eyebrow">Feedback</p>
          <h2>Got a question or an idea?</h2>
          <p>Tell us what works, what breaks, or what you want next.</p>
          <a class="mk-footer__mail" href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a>
        </div>
      </div>
      <div class="mk-footer__bar">
        <span>Copyright ${new Date().getFullYear()} Korucuk Apps. All rights reserved.</span>
        <span>${escapeHtml((owner.website || "").replace(/^https?:\/\//, ""))}</span>
      </div>
    </div>
  </footer>`;
};

const headTags = ({ title, description: desc, theme, url, icon, image, jsonLd, noindex = false }) => `<meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(desc)}">
    <meta name="robots" content="${noindex ? "noindex" : "index,follow"}">
    <meta name="theme-color" content="${escapeHtml(theme.from)}" media="(prefers-color-scheme: light)">
    <meta name="theme-color" content="${escapeHtml(theme.dark.bg)}" media="(prefers-color-scheme: dark)">
    ${noindex ? "" : `<link rel="canonical" href="${escapeHtml(url)}">`}
    <link rel="icon" type="image/png" href="${escapeHtml(icon)}">
    <link rel="apple-touch-icon" href="${escapeHtml(icon)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Korucuk Apps">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(desc)}">
    <meta property="og:url" content="${escapeHtml(url)}">
    <meta property="og:image" content="${escapeHtml(image)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(desc)}">
    <meta name="twitter:image" content="${escapeHtml(image)}">
    ${jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : ""}
    <script>document.documentElement.className+=" js";try{var t=localStorage.getItem("mk-theme");if(t!=="light"&&t!=="dark"){t=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"}document.documentElement.dataset.theme=t}catch(e){}try{if(sessionStorage.getItem("mk-enter")){sessionStorage.removeItem("mk-enter");document.documentElement.classList.add("mk-entering")}}catch(e){}</script>`;

const shell = ({ title, description, app, active, path, ogImage, jsonLd, main, rail = "", noindex = false }) => {
  const theme = app ? appTheme(app) : BRAND_THEME;
  const origin = site.owner.website || "https://apps.korucuk.com";
  const url = `${origin}${path}`;
  const desc = description || "Thoughtfully crafted apps for iOS and Android by Ahmet Said Korucuk.";
  const icon = iconSrc(app || site.apps[0]);
  const image = ogImage || `${origin}${icon}`;

  return `<!doctype html>
<html lang="en">
  <head>
    ${headTags({ title, description: desc, theme, url, icon, image, jsonLd, noindex })}
    ${FONTS}
    <link rel="stylesheet" href="/site.css?v=${assetVersion}">
    <script src="/site.js?v=${assetVersion}" defer></script>
  </head>
  <body class="mk-body mk-themed"${app ? ` data-app="${escapeHtml(app.slug)}"` : ""} style="${themeStyle(theme)}">
    ${themeToggle}
    ${topBar(app, active)}
    ${rail}
    <main>
      ${main}
    </main>
    ${siteFooter(app)}
  </body>
</html>`;
};

const DOC_TABS = [
  ["privacy", "Privacy Policy"],
  ["terms", "Terms of Use"],
  ["kvkk-notice", "Disclosure (KVKK)"],
  ["support", "Support"],
  ["account-deletion", "Account Deletion"],
  ["referrer", "Referrer"]
];

const docTabs = (app, key) =>
  `<nav class="mk-tabs" aria-label="Documents">
    <span class="mk-tabs__pill" aria-hidden="true"></span>
    ${DOC_TABS.filter(([k]) => k !== "kvkk-notice" || app.kvkkNotice).map(([k, label]) => `<a href="/${app.slug}/${k}/"${k === key ? ' aria-current="page"' : ""}>${label}</a>`).join("")}
  </nav>`;

const layout = ({ title, app, content }) => {
  const key = /Aydınlatma|KVKK/.test(title)
    ? "kvkk-notice"
    : /Privacy/.test(title)
    ? "privacy"
    : /Terms/.test(title)
      ? "terms"
      : /Account Deletion/.test(title)
        ? "account-deletion"
        : /Referrer/.test(title)
          ? "referrer"
          : "support";

  return shell({
    title,
    description: app.description,
    app,
    active: key,
    path: `/${app.slug}/${key}/`,
    main: `<div class="mk-wrap mk-docwrap">
      <a class="mk-docapp" href="/${app.slug}/"><img src="${escapeHtml(iconSrc(app))}" alt="" width="46" height="46"><span>${escapeHtml(app.name)}<small>&larr; Back to overview</small></span></a>
      ${docTabs(app, key)}
      <div class="mk-doc">${content}</div>
    </div>`
  });
};

const documentHeader = (label, app, title) => `
  <article class="document">
    <p class="eyebrow">${escapeHtml(label)}</p>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(app.description)}</p>
    <div class="meta">
      <span class="pill">Effective ${escapeHtml(app.effectiveDate)}</span>
      <span class="pill">${escapeHtml(app.platforms.join(", "))}</span>
      <span class="pill">Contact ${escapeHtml(app.supportEmail)}</span>
    </div>`;

const langSwitch = `<nav class="lang-switch" aria-label="Language"><a href="#en" hreflang="en" lang="en" title="English"><span class="lang-switch__flag" aria-hidden="true">🇬🇧</span><span>EN</span></a><a href="#tr" hreflang="tr" lang="tr" title="Türkçe"><span class="lang-switch__flag" aria-hidden="true">🇹🇷</span><span>TR</span></a></nav>`;

// Optional Turkish text of a document page: app.tr.privacy / terms / support = { title, sections: [{ heading, paragraphs?, items?, after? }] } (trusted HTML).
// The page opens in English; the address with #tr opens it in Turkish.
const withTurkish = (app, key, english) => {
  const tr = app.tr?.[key];
  if (!tr) return english;
  return `${langSwitch}
    ${english.replace('<article class="document">', '<article class="document" lang="en" id="en">')}
    <article class="document" lang="tr" id="tr">
      <p class="eyebrow">${escapeHtml(tr.title)}</p>
      <h1>${escapeHtml(app.name)} ${escapeHtml(tr.title)}</h1>
      <p>${escapeHtml(app.tr.description)}</p>
      <div class="meta">
        <span class="pill">Yürürlük ${escapeHtml((key === "terms" && app.termsEffectiveDate) || app.effectiveDate)}</span>
        <span class="pill">${escapeHtml(app.platforms.join(", "))}</span>
        <span class="pill">İletişim ${escapeHtml(app.supportEmail)}</span>
      </div>
      ${kvkkSections(tr)}
    </article>`;
};

const policyPage = (owner, app) =>
  layout({
    title: `${app.name} Privacy Policy`,
    app,
    content: withTurkish(app, "privacy", `${documentHeader("Privacy Policy", app, `${app.name} Privacy Policy`)}
      <h2>Overview</h2>
      <p>This Privacy Policy explains how ${escapeHtml(owner.company)} handles information in connection with ${escapeHtml(app.name)}. This policy applies only to ${escapeHtml(app.name)} and not to other apps, websites, or services.</p>
      <h2>Developer and Contact</h2>
      <p>${escapeHtml(app.name)} is developed by ${escapeHtml(owner.name)}. For privacy questions or data requests, contact <a href="mailto:${escapeHtml(app.supportEmail)}">${escapeHtml(app.supportEmail)}</a>.</p>
      <h2>Information We Collect</h2>
      ${asList(app.dataCollected)}
      ${app.dataNotCollected ? `<h2>Information We Do Not Collect</h2>${asList(app.dataNotCollected)}` : ""}
      <h2>How We Use Information</h2>
      ${asList(app.dataUsage || defaultDataUsage(app))}
      <h2>Data Sharing</h2>
      <p>${app.sharingNote ? escapeHtml(app.sharingNote) : `We do not sell your personal information and do not use your data for targeted advertising. We share or process information only with service providers needed to operate ${escapeHtml(app.name)}, when you ask us to, or when required by law.`}</p>
      <h2>Third-Party Services</h2>
      <p>${escapeHtml(app.name)} relies on trusted third-party services to provide the app features listed below.</p>
      ${asList(app.thirdParties)}
      ${app.permissions ? `<h2>App Permissions</h2>${asList(app.permissions)}` : ""}
      ${extraSections(app.policySections)}
      <h2>Security</h2>
      <p>We use reasonable technical and organizational measures to protect information handled by ${escapeHtml(app.name)}. No method of transmission or storage is completely secure, but we work to keep your information protected through platform and provider security controls.</p>
      <h2>Data Retention</h2>
      <p>${escapeHtml(app.retention || defaultRetention(app))}</p>
      <h2>Your Choices</h2>
      <p>${escapeHtml(app.choices || defaultChoices(app))}</p>
      <h2>Children</h2>
      <p>${escapeHtml(app.children || `${app.name} is not directed to children under 13. We do not knowingly collect personal information from children under 13. If you believe a child has provided personal information, contact us so we can review and delete it where appropriate.`)}</p>
      <h2>Changes to This Policy</h2>
      <p>We may update this Privacy Policy from time to time. When we make changes, we will update the effective date on this page.</p>
      <h2>Contact</h2>
      <p>${escapeHtml(owner.name)}<br>${escapeHtml(owner.country)}<br><a href="mailto:${escapeHtml(app.supportEmail)}">${escapeHtml(app.supportEmail)}</a></p>
    </article>`)
  });

const termsPage = (owner, app) =>
  layout({
    title: `${app.name} Terms of Use`,
    app,
    content: withTurkish(app, "terms", `${documentHeader("Terms of Use", app.termsEffectiveDate ? { ...app, effectiveDate: app.termsEffectiveDate } : app, `${app.name} Terms of Use`)}
      ${app.termsFull ? `${app.termsIntro ? `<p>${app.termsIntro}</p>` : ""}${extraSections(app.termsFull)}` : `      <h2>Acceptance</h2>
      <p>By using ${escapeHtml(app.name)}, you agree to these terms. If you do not agree, do not use the app.</p>
      <h2>Use of the App</h2>
      <p>You are responsible for your use of the app and for complying with applicable laws and platform rules.</p>
      <h2>Accounts and Content</h2>
      <p>You are responsible for information you provide and for keeping account credentials secure where account features exist.${app.termsAccountsNote ? ` ${escapeHtml(app.termsAccountsNote)}` : ""}</p>
      ${app.termsSpecific ? `<h2>App-Specific Terms</h2>${asList(app.termsSpecific)}` : ""}
      ${extraSections(app.termsSections)}
      <h2>Service Changes</h2>
      <p>We may update, suspend, or discontinue parts of the app when needed to improve or maintain the service.</p>
      <h2>Disclaimer</h2>
      <p>The app is provided on an as-is and as-available basis to the fullest extent permitted by law.</p>
      <h2>Contact</h2>
      <p>Questions about these terms can be sent to <a href="mailto:${escapeHtml(app.supportEmail)}">${escapeHtml(app.supportEmail)}</a>.</p>`}
    </article>`)
  });

// KVKK (Law No. 6698) disclosure notice; Turkish text is authoritative. Content comes from app.kvkkNotice / app.kvkkNoticeEn in src/apps.json (trusted HTML)
const kvkkSections = (n) =>
  n.sections
    .map(
      (sec) =>
        `<h2>${escapeHtml(sec.heading)}</h2>${(sec.paragraphs || []).map((para) => `<p>${para}</p>`).join("")}${
          sec.items ? `<ul>${sec.items.map((item) => `<li>${item}</li>`).join("")}</ul>` : ""
        }${sec.after ? `<p>${sec.after}</p>` : ""}`
    )
    .join("");

const kvkkPage = (owner, app) => {
  const tr = app.kvkkNotice;
  const en = app.kvkkNoticeEn;
  const block = (n, lang, id, eyebrow, effective, contact, privacyNote) => `<article class="document" lang="${lang}" id="${id}">
      <p class="eyebrow">${eyebrow}</p>
      <h1>${escapeHtml(app.name)} ${escapeHtml(n.title)}</h1>
      <p>${escapeHtml(n.description)}</p>
      <div class="meta">
        <span class="pill">${effective} ${escapeHtml(n.effectiveDate || app.effectiveDate)}</span>
        <span class="pill">${escapeHtml(app.platforms.join(", "))}</span>
        <span class="pill">${contact} ${escapeHtml(app.supportEmail)}</span>
      </div>
      <p>${n.intro}</p>
      ${kvkkSections(n)}
      ${privacyNote}
    </article>`;
  const trBlock = block(tr, "tr", "tr", "KVKK Aydınlatma Metni", "Yürürlük", "İletişim", `<p>İngilizce gizlilik politikası için <a href="/${app.slug}/privacy/">Privacy Policy</a> sayfasına bakabilirsiniz.</p>`);
  const enBlock = en
    ? block(en, "en", "en", "KVKK Notice", "Effective", "Contact", `<p>For the full privacy policy, see the <a href="/${app.slug}/privacy/">Privacy Policy</a> page.</p>`)
    : "";
  // English is the default; the Turkish text shows when the TR link targets #tr (CSS :target without JS, data-kvkk with JS)
  return layout({
    title: `${app.name} ${en ? en.title : tr.title}`,
    app,
    content: en
      ? `${langSwitch}
    ${enBlock}${trBlock}`
      : trBlock
  });
};

const supportPage = (owner, app) =>
  layout({
    title: `${app.name} Support`,
    app,
    content: withTurkish(app, "support", `${documentHeader("Support", app, `${app.name} Support`)}
      <h2>Contact</h2>
      <p>For help with ${escapeHtml(app.name)}, contact <a href="mailto:${escapeHtml(app.supportEmail)}">${escapeHtml(app.supportEmail)}</a>.</p>
      <h2>Useful Links</h2>
      <ul>
        <li><a href="/${app.slug}/privacy/">Privacy Policy</a></li>
        <li><a href="/${app.slug}/terms/">Terms of Use</a></li>
        <li><a href="/${app.slug}/referrer/">Referrer Page</a></li>
        <li><a href="/${app.slug}/account-deletion/">Account Deletion</a></li>
      </ul>
      ${app.supportTopics ? `<h2>Common Support Topics</h2>${asList(app.supportTopics)}` : ""}
      ${extraSections(app.supportSections)}
    </article>`)
  });

const accountDeletionPage = (owner, app) =>
  layout({
    title: `${app.name} Account Deletion`,
    app,
    content: `${documentHeader("Account Deletion", app, `${app.name} Account Deletion`)}
      <h2>Delete Your Account</h2>
      <p>${escapeHtml(app.accountDeletion?.inApp || `You can request deletion of your ${app.name} account by contacting support. If an in-app deletion control is available in your installed version, you may also use that control from the account or profile area.`)}</p>
      ${app.accountDeletion?.notice ? `<p>${app.accountDeletion.notice}</p>` : ""}
      <h2>Request Deletion by Email</h2>
      <p>If you cannot access the app, email <a href="mailto:${escapeHtml(app.supportEmail)}">${escapeHtml(app.supportEmail)}</a> from the email address associated with your account and include the app name, ${escapeHtml(app.name)}, in your message.</p>
      <h2>Data Deleted</h2>
      ${asList(app.accountDeletion?.dataDeleted || defaultAccountDeletionData(app))}
      <h2>Retention</h2>
      <p>${escapeHtml(app.accountDeletion?.retention || "Most associated app data is deleted when the deletion request is processed. Some limited records may be retained if required by law, for security, fraud prevention, dispute resolution, or legitimate operational needs.")}</p>
      <h2>Contact</h2>
      <p>${escapeHtml(owner.name)}<br>${escapeHtml(owner.country)}<br><a href="mailto:${escapeHtml(app.supportEmail)}">${escapeHtml(app.supportEmail)}</a></p>
    </article>`
  });

const referrerPage = (owner, app) => {
  const origin = owner.website || "https://apps.korucuk.com";
  const paths = ["", "policy/", "privacy/", "terms/", ...(app.kvkkNotice ? ["kvkk-notice/"] : []), "support/", "account-deletion/", "referrer/"];
  return layout({
    title: `${app.name} Referrer`,
    app,
    content: `${documentHeader("Verified App Page", app, `${app.name} Referrer`)}
      <h2>Purpose</h2>
      <p>This page verifies that ${escapeHtml(app.name)} is published by ${escapeHtml(owner.name)} and uses ${escapeHtml(origin)} as its official website, policy and reference domain.</p>
      <h2>Allowed URLs</h2>
      <ul>${paths.map((p) => `<li><code>${escapeHtml(origin)}/${app.slug}/${p}</code></li>`).join("")}</ul>
    </article>`
  });
};

// Old misspelled path: keep it working by forwarding to the referrer page
const legacyRedirect = (to) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Redirecting…</title>
    <meta name="robots" content="noindex">
    <link rel="canonical" href="${escapeHtml(to)}">
    <meta http-equiv="refresh" content="0; url=${escapeHtml(to)}">
  </head>
  <body>
    <p>This page has moved to <a href="${escapeHtml(to)}">${escapeHtml(to)}</a>.</p>
  </body>
</html>`;

// Where the QR code lands: Android goes to Google Play, iPhone and iPad to the App Store.
const storeRedirect = (app) => {
  const links = JSON.stringify({ apple: app.storeLinks.appStore, google: app.storeLinks.playStore }).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Get ${escapeHtml(app.name)}</title>
    <meta name="robots" content="noindex">
    <script>(function(l){var u=navigator.userAgent,to=/android/i.test(u)?l.google:/iPhone|iPad|iPod/.test(u)||(/Macintosh/.test(u)&&navigator.maxTouchPoints>1)?l.apple:"";if(to)location.replace(to)})(${links})</script>
    <style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;gap:14px;padding:24px;text-align:center;font:600 17px/1.5 system-ui,sans-serif;background:#12121a;color:#fff}a{color:#fff}a.b{min-width:220px;padding:14px 22px;border:1px solid #fff5;border-radius:14px;text-decoration:none}img{border-radius:20px}</style>
  </head>
  <body>
    <img src="${escapeHtml(iconSrc(app))}" alt="" width="84" height="84">
    <h1>Get ${escapeHtml(app.name)}</h1>
    <a class="b" href="${escapeHtml(app.storeLinks.appStore)}">App Store</a>
    <a class="b" href="${escapeHtml(app.storeLinks.playStore)}">Google Play</a>
    <a href="/${app.slug}/">About ${escapeHtml(app.name)}</a>
  </body>
</html>`;
};

const starred = (text) => escapeHtml(text).replace(/\*([^*]+)\*/g, "<em>$1</em>");

// The home page is a ring of phones (public/ring.js). Its content is plain markup, so it
// still reads as a list without JavaScript or WebGL.
const homePage = ({ owner, apps, media }) => {
  const origin = owner.website || "https://apps.korucuk.com";
  const creatorSite = owner.personalSite || owner.website;
  const creatorHost = creatorSite.replace(/^https?:\/\//, "");
  const creator = `<a class="creator" href="${escapeHtml(creatorSite)}"><img src="/korucuk-logo.svg" alt="" width="24" height="24"><span>Creator</span><b>${escapeHtml(creatorHost)}</b><em aria-hidden="true">&#8599;</em></a>`;
  const contact = `<p class="contact"><span>&copy; ${new Date().getFullYear()} Korucuk Apps</span><a href="mailto:${escapeHtml(owner.contactEmail)}">${escapeHtml(owner.contactEmail)}</a></p>`;

  const articles = apps
    .map((app) => {
      const m = media[app.slug] || {};
      const t = appTheme(app);
      const r = app.ring || { accent: t.accent, slogan: app.description, lead: app.name, line: app.description, facts: [] };
      const attrs = {
        app: app.slug, name: app.name, accent: r.accent, line: r.line,
        video: m.video?.src || "", poster: m.video?.poster || (r.card ? `/marketingcontents/${app.slug}/${r.card}` : ""), from: t.from, "from-dark": t.dark.from
      };
      return `<article class="ring-app" ${Object.entries(attrs).map(([k, v]) => `data-${k}="${escapeHtml(v)}"`).join(" ")}>
      <header><img src="${escapeHtml(iconSrc(app))}" alt="" width="72" height="72"><p class="ring-slogan">${escapeHtml(r.slogan)}</p><h2>${escapeHtml(app.name)}</h2></header>
      <div class="ring-intro"><div class="about"><p class="lead">${starred(r.lead)}</p></div>${storeBadges(app)}</div>
      <ul class="ring-facts">${r.facts.map((f) => `<li data-art="${escapeHtml(f.art)}"><b>${escapeHtml(f.title)}</b> <span>${escapeHtml(f.text)}</span></li>`).join("")}</ul>
      <a href="/${app.slug}/">Explore ${escapeHtml(app.name)}</a>
    </article>`;
    })
    .join("\n    ");

  return `<!doctype html>
<html lang="en">
  <head>
    ${headTags({
      title: "Korucuk Apps — thoughtfully crafted apps for iOS and Android",
      description: `Your hub for iOS and Android apps made by ${owner.name}. Explore the collection.`,
      theme: BRAND_THEME,
      url: `${origin}/`,
      icon: "/korucuk-logo.svg",
      image: `${origin}${iconSrc(apps[0])}`
    })}
    <script>document.documentElement.classList.add("ring-wait","ring-boot");setTimeout(function(){document.documentElement.classList.remove("ring-wait","ring-boot")},6000)</script>
    ${FONTS}
    <link rel="stylesheet" href="/ring.css?v=${assetVersion}">
    <script type="importmap">{"imports":{"three":"/vendor/three/three.module.min.js","three/addons/":"/vendor/three/addons/"}}</script>
    <script type="module" src="/ring.js?v=${assetVersion}"></script>
  </head>
  <body>
    <div class="boot" aria-hidden="true"><img src="/korucuk-logo.svg" alt="" width="64" height="64"><i></i></div>
    <div class="air"></div>
    <div class="brand"><img src="/korucuk-logo.svg" alt="">Korucuk Apps<h1 class="sr">Apps crafted for your everyday</h1></div>
    <main class="ring-list">
    ${articles}
    <p>Your hub for iOS and Android apps made by ${escapeHtml(owner.name)}.</p>
    ${creator}
    ${contact}
    </main>
    <div class="stage">
      <div class="rail">
        <section class="side intro"><div class="swap" aria-live="polite"></div></section>
        <aside class="side facts swap"></aside>
        ${creator}
        ${contact}
      </div>
      <header class="title" aria-live="polite"></header>
      <nav aria-label="Choose an app"></nav>
      <div class="veil" aria-hidden="true"></div>
      <button class="theme" type="button" aria-label="Switch between light and dark">&#9680;</button>
    </div>
  </body>
</html>`;
};

const STORES = [
  { key: "appStore", name: "App Store", caption: "Download on the", label: "Download on the App Store", icon: "apple", iconClass: " store-badge__icon--apple" },
  { key: "playStore", name: "Google Play", caption: "GET IT ON", label: "Get it on Google Play", icon: "playstore", iconClass: "" }
];

const isInReview = (app) => app.storeStatus === "in-review";
// Not sent to the stores yet: the pages are up, the badges say "Coming soon".
const isComingSoon = (app) => app.storeStatus === "coming-soon";

const storeBadges = (app) => {
  const link = (store) => app.storeLinks?.[store.key] || "#";
  const pending = STORES.filter((store) => link(store) === "#").map((store) => store.name);
  const badges = STORES.map((store) => {
    const review = isInReview(app) && link(store) === "#";
    // Live in one store only: the other badge says so instead of being a dead link.
    const soon = !review && link(store) === "#" && (isComingSoon(app) || pending.length < STORES.length);
    const inner = `<img class="store-badge__icon${store.iconClass}" src="/badges/${store.icon}.svg" alt="" aria-hidden="true">
      <span class="store-badge__text">
        <span class="store-badge__caption">${review ? "In review" : soon ? "Coming soon" : store.caption}</span>
        <span class="store-badge__title">${store.name}</span>
      </span>`;
    return review || soon
      ? `<span class="store-badge store-badge--review">
      ${inner}
    </span>`
      : `<a class="store-badge" href="${escapeHtml(link(store))}" aria-label="${store.label}">
      ${inner}
    </a>`;
  }).join("\n    ");
  let note = "";
  if (pending.length) {
    note = isInReview(app)
      ? `${escapeHtml(app.name)} is in review on ${pending.map((name) => (name === "App Store" ? "the App Store" : name)).join(" and ")}. Download ${pending.length > 1 ? "links appear" : "link appears"} once it is approved.`
      : pending.length < STORES.length || isComingSoon(app)
        ? `${escapeHtml(app.name)} is coming to ${pending.map((name) => (name === "App Store" ? "the App Store" : name)).join(" and ")}.`
        : `${pending.join(" and ")} links will become active once the app is launched.`;
  }
  return `<div class="store-badges">
    ${badges}
  </div>
  ${note ? `<p class="store-note"><span aria-hidden="true">*</span> ${note}</p>` : ""}`;
};

const chevron = (path) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;

const gallery = (shots, { tall = false, label = "App views" } = {}) => {
  if (!shots.length) return "";
  const slides = shots
    .map((shot, i) => {
      const src = typeof shot === "string" ? shot : shot.src;
      const alt = typeof shot === "string" ? `App view ${i + 1}` : shot.alt;
      return `<figure class="gallery__slide">
          <div class="gallery__frame">
            <img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="${i < 2 ? "eager" : "lazy"}">
          </div>
        </figure>`;
    })
    .join("");
  return `<div class="gallery gallery--coverflow${tall ? " gallery--tall" : ""}" data-count="${shots.length}" tabindex="0" role="region" aria-roledescription="carousel" aria-label="${escapeHtml(label)}">
    <button class="gallery__nav gallery__nav--prev" type="button" aria-label="Previous view">${chevron("m14.5 5.5-6.5 6.5 6.5 6.5")}</button>
    <div class="gallery__viewport">
      <div class="gallery__track">${slides}</div>
    </div>
    <button class="gallery__nav gallery__nav--next" type="button" aria-label="Next view">${chevron("m9.5 5.5 6.5 6.5-6.5 6.5")}</button>
    <div class="gallery__counter" aria-live="polite"><span class="gallery__current">1</span> / ${shots.length}</div>
  </div>`;
};

const exists = async (path) => {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
};

const resolveMedia = async (app) => {
  const dir = join(marketingSrc, app.slug);
  const base = `/marketingcontents/${app.slug}`;
  const m = app.marketing || {};
  let video = null;

  if (m.video?.file && (await exists(join(dir, m.video.file)))) {
    const hasPoster = m.video.poster && (await exists(join(dir, m.video.poster)));
    video = {
      src: `${base}/${m.video.file}`,
      poster: hasPoster ? `${base}/${m.video.poster}` : null
    };
  } else if (m.video?.file) {
    console.warn(`[${app.slug}] video file missing: ${m.video.file}`);
  }

  const chapters = [];
  for (const chapter of m.chapters || []) {
    const srcs = [];
    for (const file of chapter.media || []) {
      if (file === "@icon") {
        srcs.push("@icon");
      } else if (await exists(join(dir, file))) {
        srcs.push(`${base}/${file}`);
      } else {
        console.warn(`[${app.slug}] chapter media missing: ${file}`);
      }
    }
    const reelItems = [];
    for (const reel of chapter.reels || []) {
      if (await exists(join(dir, reel.file))) {
        reelItems.push({ ...reel, src: `${base}/${reel.file}` });
      } else {
        console.warn(`[${app.slug}] reel missing: ${reel.file}`);
      }
    }
    chapters.push({ ...chapter, srcs, reelItems });
  }

  const card = m.card && (await exists(join(dir, m.card))) ? `${base}/${m.card}` : video?.poster || null;
  let inside = null;
  if (m.inside) {
    const ins = m.inside;
    const insVideo =
      ins.video?.file && (await exists(join(dir, ins.video.file)))
        ? {
            src: `${base}/${ins.video.file}`,
            poster: ins.video.poster && (await exists(join(dir, ins.video.poster))) ? `${base}/${ins.video.poster}` : null
          }
        : null;
    const screens = [];
    for (const sc of ins.screens || []) {
      if (await exists(join(dir, sc.file))) {
        screens.push({ src: `${base}/${sc.file}`, alt: sc.title });
      } else {
        console.warn(`[${app.slug}] screen missing: ${sc.file}`);
      }
    }
    if (insVideo || screens.length) inside = { ...ins, video: insVideo, screens };
  }

  return { video, chapters, card, inside, promos: await listPromos(app) };
};

const soundIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a9 9 0 0 1 0 14"/></svg>`;

const demoMarkup = (demo, reveal = true) => {
  const rv = reveal ? " data-reveal" : "";
  if (demo.type === "mirror") {
    return `<div class="mk-demo mk-demo--mirror" data-demo="mirror"${rv}>
      <div class="mk-demo__bar">
        <div class="mk-seg" role="group" aria-label="Mirror axis">
          <button type="button" data-axis="lr" aria-pressed="true">Left&ndash;Right</button>
          <button type="button" data-axis="tb" aria-pressed="false">Top&ndash;Bottom</button>
        </div>
        <span class="mk-demo__tools">
          <button type="button" class="mk-demo__btn" data-undo>Undo</button>
          <button type="button" class="mk-demo__btn" data-clear>Clear</button>
        </span>
      </div>
      <div class="mk-demo__stage">
        <canvas role="img" aria-label="Drawing pad. Whatever you draw is mirrored across the dashed line."></canvas>
        <p class="mk-demo__hint">Draw here and watch your twin appear</p>
      </div>
    </div>`;
  }
  if (demo.type === "loop") {
    const check = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
    const plus = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
    const moods = [["Awful", "#f2735f", "M8 9l3 1.5M16 9l-3 1.5M8.5 16.5c1-1.2 2-1.7 3.5-1.7s2.5.5 3.5 1.7"], ["Bad", "#f1b7ef", "M8 9l3 1.5M16 9l-3 1.5M9 16h6"], ["Okay", "#f2d96a", "M8.5 10v1M15.5 10v1M9 16c1-.8 2-.8 3 0s2 .8 3 0"], ["Good", "#b6e4f0", "M8.5 10v1.2M15.5 10v1.2M8.5 15c1 1.3 2.2 1.9 3.5 1.9s2.5-.6 3.5-1.9"], ["Great", "#d9ef5b", "M8.5 10v1.2M15.5 10v1.2M7.5 14.5c1.2 2.3 2.8 3.4 4.5 3.4s3.3-1.1 4.5-3.4z"]];
    const tile = (id, cls, name, meta, kind, extra = "") =>
      `<button type="button" class="mk-tile mk-tile--${cls}" data-tile="${id}" data-kind="${kind}"${extra}><span class="mk-tile__fill" aria-hidden="true"></span><span class="mk-tile__name">${name}</span><span class="mk-tile__val">Tap to log</span><span class="mk-tile__meta">${meta}</span><span class="mk-tile__btn" aria-hidden="true"><span class="mk-tile__plus">${plus}</span><span class="mk-tile__check">${check}</span></span></button>`;
    return `<div class="mk-demo mk-demo--loop" data-demo="loop"${rv}>
      <div class="mk-loop__mood">
        <p class="mk-loop__q">How are you feeling?</p>
        <div class="mk-moods" role="group" aria-label="Mood">${moods
          .map(([label, color, path]) => `<button type="button" class="mk-mood" data-mood="${label}" aria-pressed="false" aria-label="${label}" style="--mc:${color}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg><span>${label}</span></button>`)
          .join("")}</div>
      </div>
      <div class="mk-loop__progress" aria-live="polite"><span class="mk-loop__line"><span class="mk-loop__fill"></span><i></i><i></i><i></i><i></i></span><span class="mk-loop__count">0 of 4 done</span></div>
      <div class="mk-loop__grid">
        ${tile("meal", "meal", "Breakfast", "08:30 &middot; daily", "check")}
        ${tile("water", "water", "Water", "09:00 &middot; daily", "count", ' data-step="250" data-goal="2000" data-unit="ml"')}
        ${tile("steps", "steps", "Steps", "20:00 &middot; daily", "count", ' data-step="1000" data-goal="8000" data-unit="steps" data-hide-unit')}
        ${tile("sleep", "sleep", "Sleep", "23:00 &middot; daily", "check")}
      </div>
      <p class="mk-loop__done" aria-live="polite" hidden>Loop closed. That is a full day.</p>
      <div class="mk-demo__bar mk-demo__bar--center"><button type="button" class="mk-demo__btn" data-reset>Start over</button></div>
    </div>`;
  }
  if (demo.type === "swipe") {
    return `<div class="mk-demo mk-demo--swipe" data-demo="swipe" data-cards="${escapeHtml(JSON.stringify(demo.cards || []))}"${rv}>
      <div class="mk-deck" tabindex="0" role="group" aria-label="Task deck. Drag a card, or use the arrow keys: right for done, left for later, Backspace to undo."></div>
      <div class="mk-demo__bar mk-demo__bar--center">
        <button type="button" class="mk-round mk-round--later" data-later aria-label="Later (swipe left)">&larr; Later</button>
        <button type="button" class="mk-round" data-undo>Undo</button>
        <button type="button" class="mk-round mk-round--done" data-done aria-label="Done (swipe right)">Done &rarr;</button>
      </div>
      <p class="mk-demo__status" aria-live="polite"></p>
    </div>`;
  }
  return "";
};

/* ---------- Story: one column of short steps beside a stage that shows the app ---------- */
const STAGE_DIRS = { screen: "screenshots", promo: "marketingcontents", image: "marketingcontents", video: "marketingcontents" };

// "screen:3.png", "video:reel.mp4|Caption", "draw:leaf", "toggles:", "icon:"
const stageItem = (spec, app, label, rows) => {
  const [type, rest = ""] = spec.split(/:(.*)/s);
  const [value, caption = ""] = rest.split("|");
  const alt = escapeHtml(caption || label);
  const src = STAGE_DIRS[type] ? `/${STAGE_DIRS[type]}/${app.slug}/${value}` : "";
  if (src && !existsSync(join(publicPath, src))) console.warn(`[${app.slug}] stage file missing: ${src}`);
  const figure = (inner) =>
    `<figure class="mk-media mk-media--${type}" data-type="${type}">${inner}${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ""}</figure>`;

  if (type === "screen") return figure(`<img src="${src}" alt="${alt}" loading="lazy">`);
  if (type === "promo") return figure(`<span class="mk-crop"><img src="${src}" alt="${alt}" loading="lazy"></span>`);
  if (type === "image") return figure(`<img src="${src}" alt="${alt}" loading="lazy">`);
  if (type === "video")
    return figure(
      `<span class="mk-media__frame"><video muted loop playsinline preload="metadata" aria-label="${alt}" src="${src}#t=0.1"></video><button class="mk-video__sound" type="button" aria-pressed="false">${soundIcon}<span>Sound</span></button></span>`
    );
  if (type === "icon") return figure(`<img src="${escapeHtml(iconSrc(app))}" alt="${escapeHtml(app.name)} icon">`);
  if (type === "draw") return figure(drawArt(value));
  if (type === "toggles")
    return figure(
      `<ul class="mk-toggles" aria-hidden="true">${rows.map((r, i) => `<li style="--i:${i}"><span>${escapeHtml(r.title)}</span><i></i></li>`).join("")}</ul>`
    );
  return "";
};

// Illustration for topics without a screen: one half is drawn, its mirror follows.
const HALVES = {
  leaf: "M100 24C58 52 40 98 58 134c10 20 28 28 42 30",
  heart: "M100 62C84 30 40 34 38 72c-2 36 40 62 62 90",
  star: "M100 26 82 76 30 78l42 34-16 52 44-30",
  key: "M100 34c-22 0-36 14-36 32s14 30 28 32v62H74m18-28H76",
  hexagon: "M100 30 46 62v68l54 32"
};
const drawArt = (name) =>
  `<svg class="mk-draw" viewBox="0 0 200 192" aria-hidden="true"><path class="mk-draw__axis" d="M100 8v176"/><path pathLength="1" d="${HALVES[name]}"/><path pathLength="1" transform="matrix(-1 0 0 1 200 0)" d="${HALVES[name]}"/></svg>`;

const listRows = (html = "") =>
  [...html.matchAll(/<li><strong>(.*?)<\/strong>\s*(?:—|-)?\s*(.*?)<\/li>/gs)].map((m) => ({ title: m[1].replaceAll("&amp;", "&"), body: m[2] }));

const storyStep = (chapter, index, app) => {
  const id = chapter.id || `chapter-${index + 1}`;
  const num = String(index + 1).padStart(2, "0");
  const html = chapter.html || "";
  const rows = chapter.cards?.length ? chapter.cards.map((c) => ({ title: c.title, body: escapeHtml(c.body), shot: c.shot })) : chapter.rows || [];

  // All of a chapter's text is on the page; a list that became rows is not repeated.
  const text = chapter.rows ? html.match(/^\s*<p>.*?<\/p>/s)?.[0] || "" : html;

  const media = [...(chapter.stage || (chapter.srcs || []).map((src) => `image:${basename(src)}`))];
  if (chapter.demo) media.unshift("demo:");
  const own = media.length;
  const rowShot = (row) => {
    if (!row.shot) return "";
    if (!media.includes(row.shot)) media.push(row.shot);
    return ` data-shot="${media.indexOf(row.shot)}"`;
  };
  const rowHtml = rows.length
    ? `<div class="mk-rows">${rows
        .map((r, i) => {
          const panel = `${escapeHtml(id)}-row-${i}`;
          return `<div class="mk-row${i ? "" : " is-open"}"${rowShot(r)}><h3><button type="button" class="mk-row__head" aria-expanded="${!i}" aria-controls="${panel}">${escapeHtml(r.title)}</button></h3><div class="mk-row__body" id="${panel}"><div><p>${r.body}</p></div></div></div>`;
        })
        .join("")}</div>`
    : "";

  const figures = media
    .map((spec, i) => {
      const item = spec === "demo:" ? `<div class="mk-media mk-media--demo" data-type="demo">${demoMarkup(chapter.demo, false)}</div>` : stageItem(spec, app, chapter.heading, rows);
      return i < own ? item : item.replace('data-type="', 'data-extra data-type="');
    })
    .join("");

  const pictures = figures ? `<div class="mk-step__media">${figures}</div>` : "";

  return `<article class="mk-step${chapter.demo ? " mk-step--demo" : ""}${rows.length ? " mk-step--rows" : ""}" id="${escapeHtml(id)}">
      <p class="mk-eyebrow"><span class="mk-num">${num}</span>${escapeHtml(chapter.eyebrow || "")}</p>
      <h2>${escapeHtml(chapter.heading)}</h2>
      ${text ? `<div class="mk-copy">${text}</div>` : ""}
      ${rows.length ? pictures + rowHtml : ""}
      ${chapter.chips?.length ? `<ul class="mk-chips">${chapter.chips.map((c) => `<li>${escapeHtml(c)}</li>`).join("")}</ul>` : ""}
      ${chapter.outro ? `<div class="mk-copy mk-copy--outro">${chapter.outro}</div>` : ""}
      ${rows.length ? "" : pictures}
    </article>`;
};

// The old "inside the app" list is the first step of the story.
const insideStep = (inside) => {
  if (!inside) return null;
  const rows = listRows(inside.html).map((r, i) => ({ ...r, shot: inside.shots?.[i] }));
  return { ...inside, id: inside.id || "inside", rows, srcs: [] };
};

const isPublished = (app) => STORES.every((s) => (app.storeLinks?.[s.key] || "#") !== "#");
const QR_LABEL = (app) => `QR code that opens ${app.name} in your phone's app store`;
const downloadCard = (owner, app) => {
  const origin = owner.website || "https://apps.korucuk.com";
  const published = isPublished(app);
  const head = `<img class="mk-get__icon" src="${escapeHtml(iconSrc(app))}" alt="" width="76" height="76">`;

  if ((isInReview(app) || isComingSoon(app)) && !published) {
    const inReview = isInReview(app);
    const status = inReview
      ? "It is in review on the App Store and Google Play; download links appear once it is approved."
      : "It is on its way to the App Store and Google Play; download links appear on launch day.";
    return `<div class="mk-get mk-get--review">
        ${head}
        <div class="mk-get__text">
          <h2>${escapeHtml(app.name)} is almost here</h2>
          <p>Built for ${escapeHtml(app.platforms.join(" and "))}. ${status}</p>
          <ol class="mk-status" aria-label="Release status">
            ${inReview ? `<li class="is-done">Built</li>
            <li class="is-now" aria-current="step">In review</li>` : `<li class="is-now" aria-current="step">Final checks</li>
            <li>In review</li>`}
            <li>Live</li>
          </ol>
        </div>
      </div>`;
  }

  return `<div class="mk-get">
        ${head}
        <div class="mk-get__text">
          <h2>Get ${escapeHtml(app.name)}</h2>
          <p>Built for ${escapeHtml(app.platforms.join(" and "))}.</p>
          ${storeBadges(app)}
        </div>
        ${published ? `<figure class="mk-get__qr">${qrSvg(`${origin}/${app.slug}/get/`, escapeHtml(QR_LABEL(app)))}<figcaption>Scan with your phone</figcaption></figure>` : ""}
      </div>`;
};

const marketingPage = (owner, app, shots, media) => {
  const origin = owner.website || "https://apps.korucuk.com";
  const url = `${origin}/${app.slug}/`;
  const m = app.marketing || {};
  const tagline = m.tagline || app.description;
  const iconPath = iconSrc(app);
  const ogImage = `${origin}${media.video?.poster || media.card || iconPath}`;
  const creatorSite = owner.personalSite || owner.website;

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: app.name,
    description: app.description,
    applicationCategory: app.category || "MobileApplication",
    operatingSystem: app.platforms.join(", "),
    url,
    image: `${origin}${iconPath}`,
    author: { "@type": "Person", name: owner.name, url: creatorSite },
    publisher: { "@type": "Organization", name: owner.company, url: origin }
  }).replaceAll("<", "\\u003c");

  const heroMedia = media.video
    ? `<div class="mk-hero__media">
        <div class="mk-video" data-tilt>
          <video muted loop playsinline autoplay preload="metadata"${media.video.poster ? ` poster="${escapeHtml(media.video.poster)}"` : ""} aria-label="${escapeHtml(app.name)} promo video">
            <source src="${escapeHtml(media.video.src)}" type="video/mp4">
          </video>
          <button class="mk-video__sound" type="button" aria-pressed="false">${soundIcon}<span>Play with sound</span></button>
        </div>
      </div>`
    : `<div class="mk-hero__media mk-hero__media--solo">
        <img class="mk-hero__bigicon" src="${escapeHtml(iconPath)}" alt="${escapeHtml(app.name)} icon" width="320" height="320">
      </div>`;

  const steps = [insideStep(media.inside), ...media.chapters].filter(Boolean);
  const appViews = shots.length
    ? `<section class="mk-views mk-wrap" id="app-views">
        <div class="mk-head mk-stagger" style="text-align:center;max-width:760px;margin:0 auto 32px">
          <p class="mk-eyebrow">In the app</p>
          <h2 class="mk-section__title">App Views</h2>
        </div>
        <div data-reveal>${gallery(shots)}</div>
      </section>`
    : "";

  const promo = m.promo || {};
  const promos = media.promos.length
    ? `<section class="mk-views mk-wrap" id="promo">
        <div class="mk-head mk-stagger" style="text-align:center;max-width:760px;margin:0 auto 32px">
          <p class="mk-eyebrow">${escapeHtml(promo.eyebrow || "At a glance")}</p>
          <h2 class="mk-section__title">${escapeHtml(promo.heading || `${app.name} in pictures`)}</h2>
        </div>
        <div data-reveal>${gallery(media.promos, { tall: true, label: `${app.name} promo images` })}</div>
      </section>`
    : "";

  const railItems = [
    ...(media.promos.length ? [{ id: "promo", label: "In pictures" }] : []),
    ...steps.map((c, i) => ({ id: c.id || `chapter-${i + 1}`, label: c.eyebrow || c.heading })),
    ...(shots.length ? [{ id: "app-views", label: "App Views" }] : []),
    { id: "download", label: "Download" }
  ];
  const rail = `<nav class="mk-rail" aria-label="Page chapters">${railItems
    .map((r) => `<a href="#${escapeHtml(r.id)}" data-label="${escapeHtml(r.label)}" aria-label="${escapeHtml(r.label)}"></a>`)
    .join("")}</nav>`;

  const main = `<section class="mk-hero mk-wrap">
      <div class="mk-hero__copy">
        ${media.video ? `<img class="mk-hero__icon" src="${escapeHtml(iconPath)}" alt="" width="84" height="84">` : ""}
        <p class="mk-eyebrow">${escapeHtml(app.ring?.slogan || app.platforms.join(" · "))}</p>
        <h1>${escapeHtml(app.name)}</h1>
        <p class="mk-lede">${escapeHtml(tagline)}</p>
        ${storeBadges(app)}
      </div>
      ${heroMedia}
    </section>

    ${promos}

    <section class="mk-story mk-wrap">
      <div class="mk-story__steps">
        ${steps.map((c, i) => storyStep(c, i, app)).join("\n        ")}
      </div>
      <div class="mk-stage" data-device="phone"><div class="mk-stage__deck"></div><div class="mk-stage__dots"></div></div>
    </section>

    ${appViews}

    <section class="mk-wrap" id="download">
      ${downloadCard(owner, app)}
    </section>`;

  return shell({
    title: `${app.name} — ${app.platforms.join(" & ")} app`,
    description: app.description,
    app,
    active: "overview",
    path: `/${app.slug}/`,
    ogImage,
    jsonLd,
    main,
    rail
  });
};

// GitHub Pages answers every unknown address with 404.html and a real 404 status.
const notFoundPage = (owner, apps) =>
  shell({
    title: "Page not found — Korucuk Apps",
    description: "This address does not exist on apps.korucuk.com.",
    path: "/",
    noindex: true,
    main: `<section class="mk-lost mk-wrap">
      <p class="mk-lost__code" aria-hidden="true"><span>4</span><img src="/korucuk-logo.svg" alt="" width="150" height="150"><span>4</span></p>
      <p class="mk-eyebrow">Error 404</p>
      <h1>This page does not exist</h1>
      <p class="mk-lede">The address may be mistyped, or the page may have moved.</p>
      <p class="mk-lost__actions"><a class="mk-btn" href="/">Go to the home page</a><a href="mailto:${escapeHtml(owner.contactEmail)}">Tell us about a broken link</a></p>
      <h2 id="apps">Looking for one of these?</h2>
      <ul class="mk-lost__apps">${apps
        .map(
          (app) => `<li><a href="/${app.slug}/"><img src="${escapeHtml(iconSrc(app))}" alt="" width="52" height="52"><strong>${escapeHtml(app.name)}</strong></a><span><a href="/${app.slug}/support/" aria-label="${escapeHtml(app.name)} support">Support</a><a href="/${app.slug}/privacy/" aria-label="${escapeHtml(app.name)} privacy policy">Privacy</a></span></li>`
        )
        .join("")}</ul>
    </section>`
  });

const sitemap = (origin, apps) => {
  const urls = ["/"];
  for (const app of apps) {
    urls.push(`/${app.slug}/`, `/${app.slug}/privacy/`, `/${app.slug}/terms/`, ...(app.kvkkNotice ? [`/${app.slug}/kvkk-notice/`] : []), `/${app.slug}/support/`, `/${app.slug}/account-deletion/`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${origin}${u}</loc></url>`).join("\n")}
</urlset>
`;
};

const build = async () => {
  const source = JSON.parse(await readFile(sourcePath, "utf8"));
  const apps = source.apps.map((app) => ({
    ...app,
    slug: slugify(app.slug || app.name)
  }));

  await rm(distPath, { recursive: true, force: true });
  await mkdir(distPath, { recursive: true });
  await copyFile(join(root, "CNAME"), join(distPath, "CNAME"));
  await copyFile(join(publicPath, "site.css"), join(distPath, "site.css"));
  for (const file of ["site.js", "ring.js", "ring.css", "korucuk-logo.svg", "app-ads.txt"]) {
    await copyFile(join(publicPath, file), join(distPath, file));
  }
  // Third-party files are served from here, so visitors talk to no other host.
  await cp(join(publicPath, "vendor"), join(distPath, "vendor"), { recursive: true, filter: (src) => basename(src) !== ".DS_Store" });
  // "listed": false keeps an app that is not out yet off the home page, the menus and the sitemap; its own pages still work.
  const listed = apps.filter((app) => app.listed !== false);
  site = { owner: source.owner, apps: listed };
  assetVersion = createHash("sha1")
    .update(await readFile(join(publicPath, "site.css")))
    .update(await readFile(join(publicPath, "site.js")))
    .update(await readFile(join(publicPath, "ring.js")))
    .update(await readFile(join(publicPath, "ring.css")))
    .digest("hex")
    .slice(0, 10);

  const notJunk = (src) => basename(src) !== ".DS_Store";

  try {
    await stat(screenshotsSrc);
    await cp(screenshotsSrc, join(distPath, "screenshots"), { recursive: true, filter: notJunk });
  } catch {
    // no screenshots directory yet
  }

  try {
    await stat(marketingSrc);
    await cp(marketingSrc, join(distPath, "marketingcontents"), { recursive: true, filter: notJunk });
  } catch {
    // no marketing content directory yet
  }

  try {
    await stat(join(publicPath, "badges"));
    await cp(join(publicPath, "badges"), join(distPath, "badges"), { recursive: true });
  } catch {
    // no badges directory
  }

  try {
    await stat(join(publicPath, "icons"));
    await cp(join(publicPath, "icons"), join(distPath, "icons"), { recursive: true });
  } catch {
    // no icons directory
  }

  const mediaBySlug = {};
  for (const app of apps) {
    mediaBySlug[app.slug] = await resolveMedia(app);
  }
  await writePage("", homePage({ owner: source.owner, apps: listed, media: mediaBySlug }));

  for (const app of apps) {
    const shots = await listScreenshots(app.slug);
    const media = mediaBySlug[app.slug];
    await writePage(app.slug, marketingPage(source.owner, app, shots, media));
    if (isPublished(app)) {
      await writePage(`${app.slug}/get`, storeRedirect(app));
      // Short address to share by hand: /share/mirrorart, /share/swipetodos.
      await writePage(`share/${app.slug.replaceAll("-", "")}`, storeRedirect(app));
    }
    await writePage(`${app.slug}/policy`, legacyRedirect(`/${app.slug}/privacy/`));
    await writePage(`${app.slug}/privacy`, policyPage(source.owner, app));
    await writePage(`${app.slug}/terms`, termsPage(source.owner, app));
    if (app.kvkkNotice) await writePage(`${app.slug}/kvkk-notice`, kvkkPage(source.owner, app));
    await writePage(`${app.slug}/support`, supportPage(source.owner, app));
    await writePage(`${app.slug}/referrer`, referrerPage(source.owner, app));
    await writePage(`${app.slug}/referer`, legacyRedirect(`/${app.slug}/referrer/`));
    await writePage(`${app.slug}/account-deletion`, accountDeletionPage(source.owner, app));
  }

  await writeFile(join(distPath, "404.html"), notFoundPage(source.owner, listed));

  const origin = source.owner.website || "https://apps.korucuk.com";
  await writeFile(join(distPath, "sitemap.xml"), sitemap(origin, listed));
  await writeFile(join(distPath, "robots.txt"), `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`);

  console.log(`Built ${apps.length} app(s) into ${distPath}`);
};

await build();

if (process.argv.includes("--watch")) {
  console.log("Watch mode is not enabled for this minimal setup. Run npm run build after edits.");
}
