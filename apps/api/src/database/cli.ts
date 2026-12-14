import "dotenv/config";
import { config } from "dotenv";
import { readFile } from "node:fs/promises";
import { Pool } from "pg";
import { freshState, Store } from "./store";
config({ path: "../../.env" });
async function main() {
  if (!process.env.DATABASE_URL)
    throw new Error("Укажите DATABASE_URL в корневом .env");
  if (process.env.APP_ENV === "production")
    throw new Error("Демо-данные запрещены в production");
  if (process.argv[2] === "migrate") {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    try {
      await pool.query(
        await readFile(new URL("./001_initial.sql", import.meta.url), "utf8"),
      );
      console.log("Миграция 001 применена");
    } finally {
      await pool.end();
    }
  } else {
    const store = new Store();
    await store.transaction((state) => {
      if (state.venues.length)
        throw new Error(
          "База уже содержит каталог; seed не перезаписывает данные",
        );
      Object.assign(state, freshState());
    });
    await store.close();
    console.log("Добавлено 6 демо-заведений и 8 событий");
  }
}
main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
