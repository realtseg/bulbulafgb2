// Run once:  node update-layout.js
// Puts the new bank post layout into .env and leaves everything else (token, links, accounts) as it is.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const file = fileURLToPath(new URL(".env", import.meta.url));
// "~" stands for the backtick that .env needs
const layout = `INSTRUCTIONS_AM=~• {bank}፦ ({holder})

በቅድሚያ ከዚህ በታች copy የሚለውን ይጫኑ።
{account}

በመቀጠል "Open {app} App" በሚለውን ቁልፍ ይጫኑ።

ከዚያም ጌታ በልብዎ ያሳሰብዎትን ያህል ይስጡ። Screenshot ይያዙ።
ክፍያውን መፈጸምዎን ለማረጋገጥ እንዲቀለን (ለአሰራር አመቺነት) የያዙትን Screenshot ወደዚህ ቦት ይላኩ። እግዚአብሔር ይባርከዎ። እናመሰግናለን።~
INSTRUCTIONS_EN=~• {bank}: ({holder})

First, tap "copy" below.
{account}

Next, tap the "Open {app} App" button.

Then give as much as the Lord has laid on your heart, and take a screenshot.
To help us confirm your payment, please send the screenshot to this bot. God bless you. Thank you.~
`.replaceAll("~", "`");

const before = readFileSync(file, "utf8");
const kept = before.replace(/^[ \t]*INSTRUCTIONS_(?:AM|EN)[ \t]*=[ \t]*`[^`]*`[ \t]*\r?\n?/gm, "");
const after = `${kept.trimEnd()}\n\n# ── Bank post layout ──\n${layout}`;

// Check the result before saving anything.
const [was, now, wanted] = [before, after, layout].map((text) => dotenv.parse(text));
const wrong = Object.keys({ ...was, ...wanted }).filter((k) => now[k] !== (wanted[k] ?? was[k]));
if (wrong.length) {
  console.error(`Nothing was changed. .env has a broken entry (often a missing backtick) near: ${wrong.join(", ")}`);
  process.exit(1);
}
writeFileSync(file, after);
console.log(`Updated ${file}\nNow stop the bot completely and start it again: npm start`);