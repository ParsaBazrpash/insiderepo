import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

export async function query<Row>(sql: string, values: unknown[] = []) {
  const result = await pool.query(sql, values);
  return result.rows as Row[];
}
