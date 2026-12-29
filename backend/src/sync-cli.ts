import { syncAll } from "./sync";
import { sql } from "./db";
console.log(await syncAll());
await sql.end();
