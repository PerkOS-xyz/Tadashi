// Points the Telegram bot at Tadashi's webhook. Run it once after creating the bot with @BotFather and putting
// TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_NAME and TELEGRAM_WEBHOOK_SECRET (any random 32+ characters) in Vercel:
//   TELEGRAM_BOT_TOKEN=… TELEGRAM_WEBHOOK_SECRET=… node scripts/telegram-setup.mjs
// Prints nothing secret.
const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const base = process.env.TADASHI_URL ?? "https://www.tadashi.app";
if (!token || !secret || secret.length < 16) {
  console.error("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET (16+ characters).");
  process.exit(1);
}
const call = async (method, body) => (await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).json();
const set = await call("setWebhook", { url: `${base}/api/telegram/webhook`, secret_token: secret, allowed_updates: ["message"], drop_pending_updates: true });
console.log("setWebhook:", set.ok ? "ok" : set.description);
const cmds = await call("setMyCommands", { commands: [{ command: "stop", description: "Stop the alerts" }] });
console.log("setMyCommands:", cmds.ok ? "ok" : cmds.description);
const me = await call("getMe", {});
console.log("bot:", me.ok ? `@${me.result.username}` : me.description);
