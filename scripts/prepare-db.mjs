import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

function getDatabaseUrl() {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  const envPath = path.resolve(process.cwd(), ".env");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf8");
    const match = content.match(/^DATABASE_URL\s*=\s*["']?([^"'\r\n]+)["']?/m);
    if (match) {
      return match[1];
    }
  }

  return "";
}

const dbUrl = getDatabaseUrl();
const isSqlite = dbUrl.startsWith("file:");
const schemaPath = isSqlite ? "prisma/schema.sqlite.prisma" : "prisma/schema.prisma";
const shouldPush = process.argv.includes("--push");

if (shouldPush) {
  execSync(`npx prisma db push --schema=${schemaPath}`, { stdio: "inherit" });
} else {
  execSync(`npx prisma generate --schema=${schemaPath}`, { stdio: "inherit" });
}
