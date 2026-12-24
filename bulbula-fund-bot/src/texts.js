// Small interface messages. The long posts and all bank details are in .env.
export const chooseLanguage =
  "እንኳን ደህና መጡ! እባክዎ ቋንቋ ይምረጡ።\n\nWelcome! Please select a language.";

export const languageNames = { am: "አማርኛ", en: "English" };

export const t = {
  am: {
    languageSet: "✅ ቋንቋ፦ አማርኛ",
    back: "⬅️ ወደ ባንክ አማራጮች ይመለሱ",
    notReady: "ይህ አማራጭ ገና ዝግጁ አይደለም። እባክዎ ሌላ ባንክ ይምረጡ።",
    receiptOk: "✅ Screenshot ደርሶናል። እግዚአብሔር ይባርክዎ። እናመሰግናለን።",
    receiptFailed: "⚠️ Screenshot መላክ አልተሳካም። እባክዎ ከጥቂት ደቂቃዎች በኋላ እንደገና ይላኩ።",
    hint: "ክፍያ ከፈጸሙ እባክዎ የክፍያውን Screenshot እዚህ ይላኩ። እንደገና ለመጀመር /start ይጫኑ።",
  },
  en: {
    languageSet: "✅ Language: English",
    back: "⬅️ Back to bank options",
    notReady: "This option isn't available yet. Please choose another bank.",
    receiptOk: "✅ We've received your screenshot. God bless you. Thank you.",
    receiptFailed: "⚠️ Your screenshot didn't go through. Please send it again in a few minutes.",
    hint: "If you've made a payment, please send the screenshot here. To start again, tap /start.",
  },
};
