import path from "node:path";
import { Bot, GrammyError, InlineKeyboard, session } from "grammy";
import { FileAdapter } from "@grammyjs/storage-file";
import { ROOT, checkConfig, config, escapeHtml } from "./config.js";
import { chooseLanguage, languageNames, t } from "./texts.js";

checkConfig({ forBot: true });

export const bot = new Bot(config.botToken);
const wizard = bot.chatType("private");

// Remembers each person's language and last chosen bank, also after a restart.
wizard.use(
  session({
    initial: () => ({ step: "language", lang: "am", choice: null, seen: false, replyTo: null }),
    storage: new FileAdapter({ dirName: path.join(ROOT, "sessions") }),
  }),
);

// ── Step 1: language ─────────────────────────────────────────
wizard.command("start", async (ctx) => {
  ctx.session.replyTo = null;
  // "Reply" button in the logs channel
  const target = ctx.match.match(/^reply_(\d+)_(\d+)$/);
  if (target && (await isAdmin(ctx.from.id))) return askForReply(ctx, Number(target[1]), Number(target[2]));

  cancelPost2(ctx.chat.id);
  ctx.session.step = "language";
  ctx.session.choice = null;
  await askLanguage(ctx);

  const title = ctx.session.seen ? "🔄 <b>Started the bot again</b>" : "🆕 <b>New person started the bot</b>";
  ctx.session.seen = true;
  await bot.api
    .sendMessage(config.receiptsChatId, [title, ...sender(ctx.from)].join("\n"), { parse_mode: "HTML" })
    .catch((err) => console.error(`Start was not logged: ${err.message}`));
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
    keyboard.text(bank.button[lang], `bank:${fund}:${bank.id}:${lang}`);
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
    // Inline code: tapping the number itself copies it.
    account: `<code>${escapeHtml(bank.account)}</code>`,
    app: escapeHtml(bank.app),
  };
  const text = escapeHtml(config.instructions[lang]).replace(/\{(bank|holder|account|app)\}/g, (_, k) => values[k]);

  await edit(ctx, text, {
    parse_mode: "HTML",
    reply_markup: new InlineKeyboard()
      .copyText(`📋 copy ${bank.account}`, bank.account).row() // Telegram's own copy button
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

// ── Admin's answer, written in the bot after tapping "Reply" ──
async function isAdmin(userId) {
  try {
    const member = await bot.api.getChatMember(config.receiptsChatId, userId);
    return member.status === "creator" || member.status === "administrator";
  } catch (err) {
    console.error(`Could not check admin ${userId}: ${err.message}`);
    return false;
  }
}

async function askForReply(ctx, userId, messageId) {
  const chat = await bot.api.getChat(userId).catch(() => null);
  const name = chat ? fullName(chat) : String(userId);
  ctx.session.replyTo = { userId, messageId, name };
  await ctx.reply(t[ctx.session.lang].replyPrompt(name), {
    reply_markup: new InlineKeyboard().text(t[ctx.session.lang].cancel, "cancel-reply"),
  });
}

wizard.callbackQuery("cancel-reply", async (ctx) => {
  await ack(ctx);
  ctx.session.replyTo = null;
  await edit(ctx, t[ctx.session.lang].replyCancelled);
});

wizard.on("message", async (ctx, next) => {
  const { replyTo, lang } = ctx.session;
  if (!replyTo) return next();
  ctx.session.replyTo = null; // one tap on "Reply" = one message
  if (!(await isAdmin(ctx.from.id))) return next();
  try {
    await ctx.copyMessage(replyTo.userId, {
      reply_parameters: { message_id: replyTo.messageId, allow_sending_without_reply: true },
    });
  } catch (err) {
    return ctx.reply(t[lang].replyFailed(replyTo.name, err.description ?? err.message));
  }
  await ctx.reply(t[lang].replySent(replyTo.name));
});

// ── Step 5: everything people send goes to the logs channel ──
const thankedAlbums = new Set();

wizard.on("message", async (ctx) => {
  const { lang, choice, step } = ctx.session;
  const doc = ctx.message.document;
  const isReceipt = Boolean(ctx.message.photo || (doc && /^(image\/|application\/pdf$)/.test(doc.mime_type ?? "")));
  try {
    await logMessage(ctx, isReceipt ? receiptLines(choice) : ["💬 <b>Message</b>"]);
  } catch (err) {
    console.error(`Message from ${ctx.from.id} was NOT delivered to RECEIPTS_CHAT_ID: ${err.message}`);
    return ctx.reply(isReceipt ? t[lang].receiptFailed : t[lang].messageFailed);
  }

  const album = ctx.message.media_group_id;
  if (album) {
    if (thankedAlbums.has(album)) return; // several photos at once: thank once
    thankedAlbums.add(album);
    setTimeout(() => thankedAlbums.delete(album), 60_000).unref();
  }
  if (step === "language" && !isReceipt) return askLanguage(ctx);
  await ctx.reply(isReceipt ? t[lang].receiptOk : t[lang].messageOk);
});

async function logMessage(ctx, title) {
  const m = ctx.message;
  const header = [...title, ...sender(ctx.from)].join("\n");
  const options = {
    parse_mode: "HTML",
    reply_markup: new InlineKeyboard().url("↩️ Reply", `https://t.me/${ctx.me.username}?start=reply_${ctx.from.id}_${m.message_id}`),
  };
  const withText = (text) => (text ? `${header}\n\n${escapeHtml(text)}` : header);

  if (m.text && m.text.length <= 3500) {
    await bot.api.sendMessage(config.receiptsChatId, withText(m.text), options);
  } else if ((m.photo || m.document || m.video || m.audio || m.voice || m.animation) && (m.caption ?? "").length <= 500) {
    await ctx.copyMessage(config.receiptsChatId, { ...options, caption: withText(m.caption) });
  } else {
    // Stickers, locations, very long texts...: the message itself, then who sent it
    const copy = await ctx.copyMessage(config.receiptsChatId);
    await bot.api.sendMessage(config.receiptsChatId, header, {
      ...options,
      reply_parameters: { message_id: copy.message_id, allow_sending_without_reply: true },
    });
  }
}

function receiptLines(choice) {
  const fund = choice && config.funds[choice.fund];
  const bank = fund?.banks.find((b) => b.id === choice.bank);
  return [
    "🧾 <b>Payment screenshot</b>",
    `Purpose: ${fund ? escapeHtml(fund.purpose) : "not chosen"}`,
    `Bank: ${bank ? `${escapeHtml(bank.name.en)} (${escapeHtml(bank.account)})` : "not chosen"}`,
  ];
}

const fullName = (person) => [person.first_name, person.last_name].filter(Boolean).join(" ");

const sender = (from) => [
  `From: <a href="tg://user?id=${from.id}">${escapeHtml(fullName(from))}</a>${from.username ? ` @${from.username}` : ""}`,
  `ID: <code>${from.id}</code>`,
];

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
      console.warn(`[!] RECEIPTS_CHAT_ID is @${chat.username}, a PUBLIC chat. Donors' screenshots and messages would be visible to everyone.`);
    }
  } catch (err) {
    console.warn(`[!] The bot cannot open RECEIPTS_CHAT_ID: ${err.message}`);
  }
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => bot.stop().then(() => process.exit(0)));
  await bot.start({ onStart: (me) => console.log(`@${me.username} is running`) });
}

if (!process.env.BOT_TEST) await main();
