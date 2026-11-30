import { openDb } from "../src/db/client";

openDb();
console.log(`Migrated ${process.env.DATABASE_PATH ?? "data/app.db"}`);
