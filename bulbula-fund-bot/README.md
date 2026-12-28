# Bulbula giving bot

A Telegram bot (grammY) that shows donors the church's bank accounts, collects their payment screenshots in a private log channel, and checks CBE and telebirr payments automatically with [links.et](https://links.et).

Needs Node.js 20.6 or newer.

## 1. Fill in `.env`
Copy `.env.example` to `.env` and edit it. If you already have a `.env`, just add the `LINKS_ET_API_KEY` line to it.
- `BOT_TOKEN`: from @BotFather.
- `RECEIPTS_CHAT_ID`: a **private** channel or group where the bot is admin. This is the log channel: payment screenshots and verification results go there.
- `LINKS_ET_API_KEY`: from the [links.et dashboard](https://links.et/dashboard). Leave it empty to turn automatic verification off.
- `MEDIA_LINKS`: the 2 videos and the photo. In the logs channel choose *Copy Link* on each post. The bot must be admin there, and the channel must not have *Restrict saving content* turned on.
- `TELEBIRR1_...` and `TELEBIRR2_...`: the real names and numbers. Verification compares `_HOLDER` and `_ACCOUNT` with the bank's receipt, so write the holder name as the bank prints it.

## 2. Publish the web pages
```
npm install
npm run pages
```
Upload everything **inside** `pages/` (the folders `cbe1`, `cbe2`, ...) to the top level of the `bulbulafgb2` GitHub repository. Do not upload the bot code or `.env` there.

GitHub cannot read `.env`, so run `npm run pages` and upload again whenever an app link (`_ANDROID`, `_IOS`) or a `_PAGE` name changes. Names and account numbers are only in the bot, so for those a restart is enough.

The pages are blank: iPhone and iPad go to the App Store, everything else goes to Google Play.

## 3. Start the bot
```
npm start
```
Restart it after every change to `.env`.

## Automatic verification
When a donor who chose **CBE** or **telebirr** sends a screenshot, the bot posts it to the log channel and then:

1. reads the QR code and sends its link to links.et;
2. if that fails, sends the screenshot itself to links.et;
3. updates the post with the result:
   - **✅ Auto approved**: the bank confirms a completed payment into the chosen account.
   - **❌ Verification error**: anything else. Please check it by hand. The reason is in the bot's console.

Good to know:
- A receipt is approved only once. Approved receipt numbers are kept in `data/approved-receipts.txt`; do not delete it.
- The amount is not checked, because donors choose it themselves.
- CBE screenshots usually need a visible QR code, receipt link or Receipt ID. An `FT...` number alone is not enough.
- PDFs give a verification error, because only pictures can be read.
- Other banks, and screenshots sent before choosing a bank, are posted without a result.
- links.et has a monthly limit on screenshot reads (200 on the free plan) and keeps those images until you ask it to delete them.

## Add or remove a bank
Edit `POST1_BANKS` / `POST2_BANKS`. For a new bank, for example `dashen`, copy the `AWASH_...` block in `.env` and rename it to `DASHEN_...`. No code changes are needed.
