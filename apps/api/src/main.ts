import { config } from "dotenv";
import { randomBytes } from "node:crypto";
import { Store } from "./database/store";
import { Domain } from "./domain";
import { createApp } from "./app";
config({ path: "../../.env" });
config();
async function main() {
  if (process.env.APP_ENV === "production")
    throw new Error(
      "Эта версия работает только с демо-данными. Production отключён до gate B/C.",
    );
  const partner = process.env.PARTNER_TOKEN || randomBytes(24).toString("hex"),
    admin = process.env.ADMIN_TOKEN || randomBytes(24).toString("hex");
  const store = new Store(process.env.DEMO_STATE_PATH),
    app = await createApp(new Domain(store, partner, admin));
  await app.listen(Number(process.env.PORT || 4000), "0.0.0.0");
  console.log("TuSochi API: http://localhost:4000 · только демо-данные");
  if (!process.env.PARTNER_TOKEN)
    console.log(`Локальный ключ партнёра: ${partner}`);
  if (!process.env.ADMIN_TOKEN)
    console.log(`Локальный ключ администратора: ${admin}`);
  process.on("SIGTERM", async () => {
    await app.close();
    await store.close();
  });
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
