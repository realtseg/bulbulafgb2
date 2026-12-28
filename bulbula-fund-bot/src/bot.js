import path from "node:path";
import { Bot, GrammyError, InlineKeyboard, session } from "grammy";
import { FileAdapter } from "@grammyjs/storage-file";
import { ROOT, checkConfig, config, escapeHtml } from "./config.js";
import { chooseLanguage, languageNames, t } from "./texts.js";
import { canVerify, verifyPayment } from "./verify.js";

checkConfig({ forBot: true });

export const bot = new Bot(config.botToken);
const wizard = bot.chatType("private");

// Remembers each person's language and last chosen bank, also after a restart.
wizard.use(
  session({
    initial: () => ({ step: "language", lang: "am", choice: null }),
    storage: new FileAdapter({ dirName: path.join(ROOT, "sessions") }),
  }),
);

// ── Step 1: language ─────────────────────────────────────────
wizard.command("start", async (ctx) => {
  cancelPost2(ctx.chat.id);
  ctx.session.step = "language";
  ctx.session.choice = null;
  await askLanguage(ctx);
});

const askLanguage = (ctx) =>
  ctx.reply(chooseLanguage, {
    reply_markup: new InlineKeyboard().text(languageNames.am, "lang:am").text(languageNames.en, "lang:en"),
  });

wizard.callbackQuery(/^lang:(am|en)$/, async (ctx) => {
  await ack(ctx);
  if (ctx.session.step !== "language") return; // double tap
  const lang = ctx.match[1];
  ctx.session.lang = lang;
  ctx.session.step = "giving";
  await edit(ctx, t[lang].languageSet);

  await sendMedia(ctx.chat.id, lang);
  await sendPost(ctx.chat.id, 1, lang);
  schedulePost2(ctx.chat.id, lang);
});

// ── Step 2: videos and photo, copied without the channel name ─
async function sendMedia(chatId, lang) {
  for (const [i, post] of config.media.entries()) {
    const withCaption = config.captionOnAll || i === config.media.length - 1;
    try {
      await bot.api.copyMessage(chatId, post.chatId, post.messageId, {
        caption: withCaption ? config.mediaCaption[lang] : "",
      });
    } catch (err) {
      // A deleted post or a missing admin right must not stop the wizard.
      console.error(`MEDIA_LINKS item ${i + 1} was not sent: ${err.message}`);
    }
  }
}

// ── Step 3: the two posts ────────────────────────────────────
function bankList(fund, lang) {
  const keyboard = new InlineKeyboard();
  config.funds[fund].banks.forEach((bank, i) => {
    if (i && i % 2 === 0) keyboard.row();
    keyboard.text(bank.button, `bank:${fund}:${bank.id}:${lang}`);
  });
  return keyboard;
}

const sendPost = (chatId, fund, lang) =>
  bot.api.sendMessage(chatId, config.funds[fund].post[lang], { reply_markup: bankList(fund, lang) });

// A timer instead of "await 5 seconds", so other users are never kept waiting.
const timers = new Map();
function cancelPost2(chatId) {
  clearTimeout(timers.get(chatId));
  timers.delete(chatId);
}
function schedulePost2(chatId, lang) {
  cancelPost2(chatId);
  timers.set(
    chatId,
    setTimeout(() => {
      timers.delete(chatId);
      sendPost(chatId, 2, lang).catch((err) => console.error(`Post 2 was not sent: ${err.message}`));
    }, config.post2DelayMs),
  );
}

// ── Step 4: bank details, shown in place of the bank list ────
wizard.callbackQuery(/^bank:([12]):(\w+):(am|en)$/, async (ctx) => {
  const [, fund, id, lang] = ctx.match;
  const bank = config.funds[fund].banks.find((b) => b.id === id);
  if (!bank?.ready) {
    return ack(ctx, { text: t[lang].notReady, show_alert: true });
  }
  await ack(ctx);
  ctx.session.choice = { fund, bank: id };

  const values = {
    bank: `<b>${escapeHtml(bank.name[lang])}</b>`,
    holder: escapeHtml(bank.holder),
    // The "copy" language label gives the block its tap-to-copy header.
    account: `<pre><code class="language-copy">${escapeHtml(bank.account)}</code></pre>`,
    app: escapeHtml(bank.app),
  };
  const text = escapeHtml(config.instructions[lang]).replace(/\{(bank|holder|account|app)\}/g, (_, k) => values[k]);

  await edit(ctx, text, {
    parse_mode: "HTML",
    reply_markup: new InlineKeyboard()
      .url(`Open ${bank.app} App`, bank.pageUrl).row()
      .text(t[lang].back, `back:${fund}:${lang}`),
  });
});

wizard.callbackQuery(/^back:([12]):(am|en)$/, async (ctx) => {
  await ack(ctx);
  const [, fund, lang] = ctx.match;
  await edit(ctx, config.funds[fund].post[lang], { reply_markup: bankList(fund, lang) });
});

wizard.on("callback_query:data", (ctx) => ack(ctx));

// ── Step 5: payment screenshot (photo, image file or PDF) ────
const thankedAlbums = new Set();

wizard.on(["message:photo", "message:document"], async (ctx, next) => {
  const doc = ctx.message.document;
  if (doc && !/^(image\/|application\/pdf$)/.test(doc.mime_type ?? "")) return next();

  const { lang, choice } = ctx.session;
  const album = ctx.message.media_group_id;
  const bank = chosenBank(choice);
  const caption = receiptCaption(ctx.from, choice, ctx.message.caption);
  const verify = canVerify(bank);
  try {
    const copy = await ctx.copyMessage(config.receiptsChatId, {
      caption: verify ? `${caption}\n\n${CHECKING}` : caption,
      parse_mode: "HTML",
    });
    if (verify) {
      // Not awaited: a slow bank must not keep other users waiting.
      const fileId = doc?.file_id ?? ctx.message.photo.at(-1).file_id;
      const check = showResult(copy.message_id, caption, fileId, bank).finally(() => checks.delete(check));
      checks.add(check);
    }
  } catch (err) {
    console.error(`Receipt from ${ctx.from.id} was NOT delivered to RECEIPTS_CHAT_ID: ${err.message}`);
    return ctx.reply(t[lang].receiptFailed);
  }
  if (album) {
    if (thankedAlbums.has(album)) return; // several screenshots at once: thank once
    thankedAlbums.add(album);
    setTimeout(() => thankedAlbums.delete(album), 60_000).unref();
  }
  await ctx.reply(t[lang].receiptOk);
});

// ── Step 6: links.et result, added to the post in the log channel ─
const CHECKING = "⏳ Checking payment…";
const checks = new Set();

async function showResult(messageId, caption, fileId, bank) {
  let approved = false;
  try {
    approved = await verifyPayment(await download(fileId), bank);
  } catch (err) {
    console.error(`Screenshot could not be downloaded for checking: ${err.message}`);
  }
  const result = approved ? "✅ <b>Auto approved</b>" : "❌ <b>Verification error</b>";
  const chat = config.receiptsChatId;
  try {
    await bot.api.editMessageCaption(chat, messageId, { caption: `${caption}\n\n${result}`, parse_mode: "HTML" });
  } catch (err) {
    console.error(`Caption was not updated, sending the result as a reply: ${err.message}`);
    await bot.api
      .sendMessage(chat, result, { parse_mode: "HTML", reply_parameters: { message_id: messageId } })
      .catch((e) => console.error(`Verification result was not sent: ${e.message}`));
  }
}

async function download(fileId) {
  const file = await bot.api.getFile(fileId);
  const res = await fetch(`https://api.telegram.org/file/bot${config.botToken}/${file.file_path}`, {
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Telegram answered ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

const chosenBank = (choice) => choice && config.funds[choice.fund].banks.find((b) => b.id === choice.bank);

function receiptCaption(from, choice, note) {
  const fund = choice && config.funds[choice.fund];
  const bank = chosenBank(choice);
  const name = [from.first_name, from.last_name].filter(Boolean).join(" ");
  return [
    "🧾 <b>Payment screenshot</b>",
    `Purpose: ${fund ? escapeHtml(fund.purpose) : "not chosen"}`,
    `Bank: ${bank ? `${escapeHtml(bank.name.en)} (${escapeHtml(bank.account)})` : "not chosen"}`,
    `From: <a href="tg://user?id=${from.id}">${escapeHtml(name)}</a>${from.username ? ` @${from.username}` : ""}`,
    `ID: <code>${from.id}</code>`,
    note && `Note: ${escapeHtml(note.slice(0, 400))}`,
  ].filter(Boolean).join("\n");
}

// Anything else
wizard.on("message", (ctx) =>
  ctx.session.step === "language" ? askLanguage(ctx) : ctx.reply(t[ctx.session.lang].hint),
);

// ── Helpers ──────────────────────────────────────────────────
// Telegram rejects answers to buttons tapped while the bot was offline; that is harmless.
const ack = (ctx, options) => ctx.answerCallbackQuery(options).catch(() => {});

async function edit(ctx, text, options) {
  try {
    await ctx.editMessageText(text, options);
  } catch (err) {
    if (!(err instanceof GrammyError)) throw err;
    if (err.description.includes("message is not modified")) return; // double tap
    await ctx.reply(text, options); // message too old to edit
  }
}

bot.catch(({ error, ctx }) => console.error(`Update ${ctx.update.update_id} failed:`, error.message ?? error));

// ── Start ────────────────────────────────────────────────────
export async function main() {
  await bot.api.setMyCommands([{ command: "start", description: "ጀምር / Start" }]);
  try {
    const chat = await bot.api.getChat(config.receiptsChatId);
    if (chat.username) {
      console.warn(`[!] RECEIPTS_CHAT_ID is @${chat.username}, a PUBLIC chat. Donors' screenshots would be visible to everyone.`);
    }
  } catch (err) {
    console.warn(`[!] The bot cannot open RECEIPTS_CHAT_ID: ${err.message}`);
  }
  if (!config.linksApiKey) console.warn("[!] LINKS_ET_API_KEY is empty, so payments are not verified automatically.");
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.once(signal, async () => {
      await bot.stop();
      await Promise.allSettled(checks); // finish the checks that are still running
      process.exit(0);
    });
  }
  await bot.start({ onStart: (me) => console.log(`@${me.username} is running`) });
}

if (!process.env.BOT_TEST) await main();
