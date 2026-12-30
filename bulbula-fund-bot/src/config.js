// Reads .env and turns it into one checked object, shared by the bot and the page builder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
dotenv.config({ path: path.join(ROOT, ".env"), quiet: true });

export const LANGS = ["am", "en"];
const PLACEHOLDER_ACCOUNTS = ["", "0900000000"];
const problems = [];

const optional = (key) => (process.env[key] ?? "").trim();
function required(key) {
  const value = optional(key);
  if (!value) problems.push(`${key} is empty`);
  return value;
}
const both = (key) => ({ am: required(`${key}_AM`), en: required(`${key}_EN`) });
const list = (value) => value.split(",").map((s) => s.trim()).filter(Boolean);
function url(key) {
  const value = required(key);
  if (value && !/^https:\/\//.test(value)) problems.push(`${key} must start with https://`);
  return value;
}

/** https://t.me/c/123/45, https://t.me/name/45, with optional topic id or ?single */
export function parsePostLink(link) {
  const m = link.match(/^(?:https?:\/\/)?(?:t|telegram)\.me\/(?:c\/(\d+)|([A-Za-z]\w+))\/(?:\d+\/)?(\d+)\/?(?:\?.*)?$/);
  if (!m) return null;
  return { chatId: m[1] ? Number(`-100${m[1]}`) : `@${m[2]}`, messageId: Number(m[3]) };
}

const pagesBaseUrl = url("PAGES_BASE_URL").replace(/\/+$/, "");

/** "CBE ንግድ ባንክ" → { am: "ንግድ ባንክ", en: "CBE" }. A label in one script only is used for both. */
function splitByLanguage(label) {
  const words = label.split(/\s+/);
  const isAmharic = (word) => /\p{Script=Ethiopic}/u.test(word);
  return {
    am: words.filter(isAmharic).join(" ") || label,
    en: words.filter((word) => !isAmharic(word)).join(" ") || label,
  };
}

function loadBank(id, fund) {
  const P = id.toUpperCase();
  const page = required(`${P}${fund}_PAGE`);
  if (page && !/^[\w-]+$/.test(page)) problems.push(`${P}${fund}_PAGE may only use letters, digits, - and _`);
  const account = optional(`${P}${fund}_ACCOUNT`);
  return {
    id,
    fund,
    button: splitByLanguage(required(`${P}_BUTTON`)),
    name: both(`${P}_NAME`),
    app: required(`${P}_APP`),
    android: url(`${P}_ANDROID`),
    ios: url(`${P}_IOS`),
    holder: required(`${P}${fund}_HOLDER`),
    account,
    ready: !PLACEHOLDER_ACCOUNTS.includes(account),
    page,
    pageUrl: `${pagesBaseUrl}/${page}/`,
  };
}

function loadFund(fund) {
  return {
    post: both(`POST${fund}`),
    purpose: required(`PURPOSE${fund}_EN`),
    banks: list(required(`POST${fund}_BANKS`)).map((id) => loadBank(id.toLowerCase(), fund)),
  };
}

export const config = {
  botToken: optional("BOT_TOKEN"),
  receiptsChatId: optional("RECEIPTS_CHAT_ID"),
  linksApiKey: optional("LINKS_ET_API_KEY"),
  media: list(optional("MEDIA_LINKS")).map((link) => {
    const post = parsePostLink(link);
    if (!post) problems.push(`MEDIA_LINKS: "${link}" is not a Telegram post link`);
    return post;
  }),
  mediaCaption: both("MEDIA_CAPTION"),
  captionOnAll: optional("MEDIA_CAPTION_ON").toLowerCase() === "all",
  post2DelayMs: Number(optional("POST2_DELAY_SECONDS") || 5) * 1000,
  instructions: both("INSTRUCTIONS"),
  funds: { 1: loadFund(1), 2: loadFund(2) },
};

if (!(config.post2DelayMs >= 0)) problems.push("POST2_DELAY_SECONDS must be a number");

export const allBanks = [...config.funds[1].banks, ...config.funds[2].banks];

const slugs = allBanks.map((b) => b.page);
for (const slug of new Set(slugs.filter((s, i) => s && slugs.indexOf(s) !== i))) {
  problems.push(`page name "${slug}" is used by two accounts`);
}

export function checkConfig({ forBot = false } = {}) {
  if (forBot) {
    required("BOT_TOKEN");
    required("RECEIPTS_CHAT_ID");
  }
  if (problems.length) {
    console.error("Please fix these in .env:\n" + problems.map((p) => `  - ${p}`).join("\n"));
    process.exit(1);
  }
  for (const b of allBanks.filter((b) => !b.ready)) {
    console.warn(`[!] ${b.id.toUpperCase()}${b.fund}_ACCOUNT is still a placeholder, so no number is shown for it.`);
  }
}

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
