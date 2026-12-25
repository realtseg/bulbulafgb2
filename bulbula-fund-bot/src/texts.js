// Small interface messages. The long posts and all bank details are in .env.
export const chooseLanguage =
  "እንኳን ደህና መጡ! እባክዎ ቋንቋ ይምረጡ።\n\nWelcome! Please select a language.";

export const languageNames = { am: "🇪🇹 አማርኛ", en: "🇬🇧 English" };

export const t = {
  am: {
    languageSet: "✅ ቋንቋ፦ አማርኛ",
    back: "⬅️ ወደ ባንክ አማራጮች ይመለሱ",
    notReady: "ይህ አማራጭ ገና ዝግጁ አይደለም። እባክዎ ሌላ ባንክ ይምረጡ።",
    receiptOk: "✅ Screenshot ደርሶናል። እግዚአብሔር ይባርክዎ። እናመሰግናለን።",
    receiptFailed: "⚠️ Screenshot መላክ አልተሳካም። እባክዎ ከጥቂት ደቂቃዎች በኋላ እንደገና ይላኩ።",
    messageOk: "✅ መልእክትዎ ደርሶናል። እናመሰግናለን። ክፍያ ከፈጸሙ እባክዎ Screenshot እዚህ ይላኩ። እንደገና ለመጀመር /start ይጫኑ።",
    messageFailed: "⚠️ መልእክትዎን መላክ አልተሳካም። እባክዎ ከጥቂት ደቂቃዎች በኋላ እንደገና ይላኩ።",
    // For admins
    replyPrompt: (name) => `✍️ ለ ${name} የሚላከውን መልስ አሁን ይጻፉ። ቀጣዩ መልእክትዎ ይላክላቸዋል።`,
    replySent: (name) => `✅ መልስዎ ለ ${name} ተልኳል።`,
    replyFailed: (name, why) => `⚠️ መልስዎ ለ ${name} አልተላከም። (${why})`,
    replyCancelled: "መልሱ ተሰርዟል።",
    cancel: "✖️ ሰርዝ",
  },
  en: {
    languageSet: "✅ Language: English",
    back: "⬅️ Back to bank options",
    notReady: "This option isn't available yet. Please choose another bank.",
    receiptOk: "✅ We've received your screenshot. God bless you. Thank you.",
    receiptFailed: "⚠️ Your screenshot didn't go through. Please send it again in a few minutes.",
    messageOk: "✅ We've received your message. Thank you. If you've made a payment, please send the screenshot here. To start again, tap /start.",
    messageFailed: "⚠️ Your message didn't go through. Please send it again in a few minutes.",
    // For admins
    replyPrompt: (name) => `✍️ Write your reply to ${name} now. Your next message will be sent to them.`,
    replySent: (name) => `✅ Your reply was sent to ${name}.`,
    replyFailed: (name, why) => `⚠️ Your reply was not sent to ${name}. (${why})`,
    replyCancelled: "Reply cancelled.",
    cancel: "✖️ Cancel",
  },
};
