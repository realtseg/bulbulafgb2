# Bulbula giving bot

Needs Node.js 18 or newer.

## 1. Fill in `.env`
- `BOT_TOKEN`: from @BotFather.
- `RECEIPTS_CHAT_ID`: a **private** channel or group where the bot is admin. Screenshots of payments go there.
- `MEDIA_LINKS`: the 2 videos and the photo. In the logs channel choose *Copy Link* on each post. The bot must be admin there, and the channel must not have *Restrict saving content* turned on.
- `TELEBIRR1_...` and `TELEBIRR2_...`: the real names and numbers.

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

## Add or remove a bank
Edit `POST1_BANKS` / `POST2_BANKS`. For a new bank, for example `dashen`, copy the `AWASH_...` block in `.env` and rename it to `DASHEN_...`. No code changes are needed.
