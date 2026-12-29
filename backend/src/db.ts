import postgres from "postgres";
export const sql = postgres(process.env.DATABASE_URL ?? "postgres://wallex:wallex@localhost:5433/wallex");
