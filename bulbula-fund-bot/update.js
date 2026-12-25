// Run:  node update.js
// Corrects typos in the bot's texts in .env. Token, links, account names and numbers are never touched.
// Safe to run more than once.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

// Which entry, the typo, the correction
const fixes = [
  ["POST1_AM", "ቁ.2 አጥቢያ ሙሉ ወንጌል", "ቁ.2 ሙሉ ወንጌል"], // አጥቢያ was there twice
  ["POST1_AM", "በሚገኘው የአዲሱ", "በሚገኘው አዲሱ"],
  ["POST2_AM", "አስራት መባ", "አስራት፣ መባ"],
  ["POST2_AM", "ደሞ", "ደግሞ"],
  ["INSTRUCTIONS_AM", "በሚለውን ቁልፍ", "የሚለውን ቁልፍ"],
  ["INSTRUCTIONS_AM", "እንዲቀለን", "እንዲቀልልን"],
  ["INSTRUCTIONS_AM", "ይባርከዎ", "ይባርክዎ"],
  ["TELEBIRR_BUTTON", /Telebir(?!r)/g, "Telebirr"],
  ["TELEBIRR_APP", /Telebir(?!r)/g, "Telebirr"],
];

const file = fileURLToPath(new URL(".env", import.meta.url));
const before = readFileSync(file, "utf8");
let after = before;
const done = [];

for (const [key, typo, correct] of fixes) {
  const entry = new RegExp(`^[ \\t]*${key}[ \\t]*=[ \\t]*(?:\`[^\`]*\`|[^\\r\\n]*)`, "gm");
  after = after.replace(entry, (text) => {
    const fixed = text.replaceAll(typo, correct);
    if (fixed !== text) done.push(`${key}: ${typo.source ? "Telebir" : typo}  →  ${correct}`);
    return fixed;
  });
}

// Check that only the entries listed above changed before saving.
const [was, now] = [before, after].map((text) => dotenv.parse(text));
const allowed = new Set(fixes.map(([key]) => key));
const wrong = [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((k) => was[k] !== now[k] && !allowed.has(k));
if (wrong.length) {
  console.error(`Nothing was changed. .env has a broken entry near: ${wrong.join(", ")}`);
  process.exit(1);
}

if (!done.length) {
  console.log(`No typos left in ${file}`);
} else {
  writeFileSync(file, after);
  console.log(`Corrected in ${file}:\n${done.map((d) => `  - ${d}`).join("\n")}\n\nNow stop the bot completely and start it again: npm start`);
}