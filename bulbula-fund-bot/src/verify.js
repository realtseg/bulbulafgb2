// Checks CBE and telebirr payments with links.et: first the QR link, then the screenshot.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { ROOT, config } from "./config.js";

const API = "https://links.et/api";
const VERIFIED_BANKS = ["cbe", "telebirr"];
const MAX_IMAGE_BYTES = 3_700_000; // links.et accepts 5 MB of base64 per image

export const canVerify = (bank) => Boolean(config.linksApiKey && bank && VERIFIED_BANKS.includes(bank.id));

/** True only when the bank confirms a new, completed payment into this account. Never throws. */
export async function verifyPayment(image, bank) {
  const steps = [
    ["QR link", () => checkQr(image, bank)],
    ["screenshot", () => checkScreenshot(image, bank)],
  ];
  for (const [name, check] of steps) {
    try {
      const { receipt, receiverCheck, resolvedUrl } = await check();
      // The bank has answered. A second look at the same receipt would not change that.
      const problem = findProblem(receipt, receiverCheck) ?? claim(receipt, resolvedUrl);
      if (problem) console.warn(`${bank.id} payment not approved (${name}): ${problem}`);
      return !problem;
    } catch (err) {
      console.warn(`${bank.id} ${name} check failed: ${err.message}`);
    }
  }
  return false;
}

// ── The two checks ───────────────────────────────────────────
async function checkQr(image, bank) {
  const link = await readQrLink(image);
  if (!link) throw new Error("no QR link in the image");
  const answer = await post("/verify", { url: link, expect: expected(bank) });
  if (!answer.ok) throw new Error(reason(answer));
  return answer;
}

async function checkScreenshot(image, bank) {
  if (image.length > MAX_IMAGE_BYTES) throw new Error("the image is too large");
  const answer = await post("/verify-image", {
    images: [{ imageBase64: Buffer.from(image).toString("base64") }],
    expect: expected(bank),
  });
  // Only "upstream" comes from the bank. "detected" is what the picture claims.
  const { attempted, result, reason: why } = answer.upstream ?? {};
  if (!attempted || !result?.ok) throw new Error(why ?? reason(result ?? answer));
  return { ...result, receiverCheck: answer.receiverCheck };
}

const expected = (bank) => ({ receiverAccount: bank.account, receiverName: bank.holder });

async function post(endpoint, body) {
  const res = await fetch(API + endpoint, {
    method: "POST",
    headers: { "x-api-key": config.linksApiKey, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  return res.json(); // errors are JSON too
}

const reason = (answer) => answer?.error?.message ?? answer?.error ?? "links.et did not confirm it";

// ── QR code ──────────────────────────────────────────────────
let reader;
async function readQrLink(image) {
  // Load the decoder from node_modules; by default it is downloaded from a CDN.
  reader ??= prepareZXingModule({
    overrides: {
      wasmBinary: readFileSync(fileURLToPath(import.meta.resolve("zxing-wasm/reader/zxing_reader.wasm"))),
    },
    fireImmediately: true,
  });
  await reader;
  const codes = await readBarcodes(image, { formats: ["QRCode"] });
  return codes.map((c) => c.text.trim()).find((text) => /^https?:\/\/\S+$/i.test(text));
}

// ── Is it a completed payment to us, and is it new? ──────────
function findProblem(receipt, receiverCheck) {
  if (!receipt) return "links.et sent no receipt";
  if (receiverCheck?.match !== true) {
    return receiverCheck?.match === false ? "paid to another account" : "the receipt does not show who was paid";
  }
  if (receipt.transactionStatus && !/^completed$/i.test(receipt.transactionStatus.trim())) {
    return `status is ${receipt.transactionStatus}`;
  }
  if (receipt.status === "FAILED" || receipt.statusDesc === "FAILURE") return "the bank marks it as failed";
}

// Approved receipts are remembered on disk, so one payment cannot be approved twice.
const usedFile = path.join(ROOT, "data", "approved-receipts.txt");
let used;
function claim(receipt, resolvedUrl) {
  used ??= loadUsed();
  const id = (receipt.receiptNo ?? receipt.reference ?? resolvedUrl ?? "").trim().toUpperCase();
  if (!id) return "the receipt has no number";
  if (used.has(id)) return `receipt ${id} was already approved`;
  used.add(id);
  mkdirSync(path.dirname(usedFile), { recursive: true });
  appendFileSync(usedFile, `${id}\n`);
}

function loadUsed() {
  try {
    return new Set(readFileSync(usedFile, "utf8").split("\n").filter(Boolean));
  } catch (err) {
    if (err.code === "ENOENT") return new Set();
    throw err;
  }
}
