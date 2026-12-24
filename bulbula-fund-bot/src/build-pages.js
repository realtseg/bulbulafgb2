// Writes one blank redirect page per account into pages/, using the app links in .env.
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { ROOT, allBanks, checkConfig, escapeHtml } from "./config.js";

checkConfig();

const js = (value) => JSON.stringify(value).replace(/</g, "\\u003c");

// iPads report themselves as "Macintosh", so touch support tells them apart from Macs.
const page = (bank) => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<title>${escapeHtml(bank.app)}</title>
<script>
var ua = navigator.userAgent;
var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
location.replace(ios ? ${js(bank.ios)} : ${js(bank.android)});
</script>
<noscript><meta http-equiv="refresh" content="0;url=${escapeHtml(bank.android)}"></noscript>
</head>
<body></body>
</html>
`;

const out = path.join(ROOT, "pages");
await rm(out, { recursive: true, force: true });
for (const bank of allBanks) {
  await mkdir(path.join(out, bank.page), { recursive: true });
  await writeFile(path.join(out, bank.page, "index.html"), page(bank));
  console.log(`pages/${bank.page}/index.html  →  ${bank.pageUrl}`);
}
