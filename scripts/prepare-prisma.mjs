import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();

function loadEnvFile(filename) {
  const filePath = path.join(ROOT, filename);
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

loadEnvFile(".env.local");
loadEnvFile(".env");

const databaseUrl =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL ||
  "";

const prismaBin = path.join(
  ROOT,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "prisma.cmd" : "prisma",
);

if (!fs.existsSync(prismaBin)) {
  console.log("[prepare-prisma] Prisma CLI not found yet, skipping.");
  process.exit(0);
}

const isPostgres =
  databaseUrl.startsWith("postgresql://") || databaseUrl.startsWith("postgres://");
const schemaPath = isPostgres
  ? path.join(ROOT, "prisma", "schema.prisma")
  : path.join(ROOT, "prisma", "schema.sqlite.prisma");

const envForPrisma = {
  ...process.env,
  DATABASE_URL: databaseUrl || "file:./dev.db",
};

function runPrisma(args) {
  execFileSync(prismaBin, args, {
    cwd: ROOT,
    env: envForPrisma,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
}

console.log(
  `[prepare-prisma] Using ${isPostgres ? "PostgreSQL" : "SQLite"} schema (${path.basename(schemaPath)})`,
);
runPrisma(["generate", `--schema=${schemaPath}`]);

// On build (Vercel/CI) with Postgres, or locally if SQLite DB file is missing, ensure schema is pushed
const shouldPush =
  process.argv.includes("--push") &&
  (isPostgres
    ? Boolean(process.env.VERCEL || process.env.AUTO_DB_PUSH === "true")
    : !fs.existsSync(path.join(ROOT, "prisma", "dev.db")));

if (shouldPush) {
  try {
    console.log("[prepare-prisma] Syncing database tables via prisma db push...");
    const pushDatabaseUrl = isPostgres
      ? process.env.DATABASE_URL_UNPOOLED ||
        process.env.POSTGRES_URL_NON_POOLING ||
        envForPrisma.DATABASE_URL
      : envForPrisma.DATABASE_URL;
    execFileSync(
      prismaBin,
      ["db", "push", `--schema=${schemaPath}`, "--skip-generate"],
      {
        cwd: ROOT,
        env: { ...envForPrisma, DATABASE_URL: pushDatabaseUrl },
        stdio: "inherit",
        shell: process.platform === "win32",
      },
    );
  } catch (err) {
    console.warn(
      "[prepare-prisma] Warning: prisma db push failed during build:",
      err instanceof Error ? err.message : err,
    );
  }
}

// Sync configured admin account password hash cleanly from env (without hardcoding secrets)
const canSyncDb =
  process.argv.includes("--push") &&
  (!isPostgres || Boolean(process.env.VERCEL || process.env.AUTO_DB_PUSH === "true"));
const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const adminPassHash = (process.env.ADMIN_PASSWORD_HASH || "")
  .trim()
  .replace(/^['"]|['"]$/g, "");

if (canSyncDb && adminEmail.includes("@") && adminPassHash.startsWith("$2")) {
  try {
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient({
      datasources: { db: { url: envForPrisma.DATABASE_URL } },
    });
    try {
      await prisma.user.upsert({
        where: { email: adminEmail },
        update: {
          passwordHash: adminPassHash,
          isActive: true,
        },
        create: {
          email: adminEmail,
          name: "Administrator",
          passwordHash: adminPassHash,
          emailVerifiedAt: new Date(),
          isActive: true,
        },
      });
      console.log("[prepare-prisma] Synced configured administrator account.");
    } finally {
      await prisma.$disconnect();
    }
  } catch (err) {
    console.warn(
      "[prepare-prisma] Warning: could not sync admin account:",
      err instanceof Error ? err.message : err,
    );
  }
}
