import { PrismaClient } from "@prisma/client";
import { ensureDemoData } from "../src/lib/seed-data";

const prisma = new PrismaClient();

async function main() {
  const alex = await ensureDemoData(prisma);
  console.log(`Seeded demo workspace for ${alex.email}`);
}

main()
  .catch((err) => {
    console.error("Failed to seed database:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
