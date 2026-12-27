import path from "node:path";
import { fileURLToPath } from "node:url";
import { assertTokenPresent, loadRuntimeConfig } from "./config.js";
import { createBot } from "./bot.js";
import { createFileStore } from "./store.js";
import { createTelegramApi } from "./telegram-api.js";

const here = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  const config = loadRuntimeConfig(process.env);

  try {
    assertTokenPresent(config);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }

  const dataFile = path.isAbsolute(config.dataFile)
    ? config.dataFile
    : path.join(here, "..", config.dataFile);

  const store = createFileStore(dataFile);
  const api = createTelegramApi({ token: config.token });
  const bot = createBot({ api, store, config });

  await bot.start();
  console.error("Bot is running. Private-chat test: open the bot and send /start.");

  let stopped = false;
  const stop = () => {
    stopped = true;
    bot.scheduler.stop();
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);

  while (!stopped) {
    try {
      await bot.pollOnce();
    } catch (error) {
      console.error("Polling error:", error.message);
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
