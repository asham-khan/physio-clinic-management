import { PrismaClient } from "@prisma/client";
import argon2 from "argon2";

const prisma = new PrismaClient();

async function upsertUser(username: string, name: string, role: "OWNER" | "ADMIN", password: string) {
  const passwordHash = await argon2.hash(password);
  await prisma.user.upsert({
    where: { username },
    update: {},
    create: { username, name, role, passwordHash },
  });
  console.log(`Seeded ${role} user "${username}" with the password you provided via env vars.`);
}

async function main() {
  const ownerPassword = process.env.SEED_OWNER_PASSWORD;
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (!ownerPassword || !adminPassword) {
    throw new Error(
      "Set SEED_OWNER_PASSWORD and SEED_ADMIN_PASSWORD env vars before running the seed script " +
        "(never hardcode real passwords in source). Example:\n" +
        "  SEED_OWNER_PASSWORD=... SEED_ADMIN_PASSWORD=... npx prisma db seed"
    );
  }

  // Real names/usernames come from env so no personal details live in the repo.
  const ownerUsername = process.env.SEED_OWNER_USERNAME?.trim();
  const adminUsername = process.env.SEED_ADMIN_USERNAME?.trim();
  if (!ownerUsername || !adminUsername) {
    throw new Error("Set SEED_OWNER_USERNAME and SEED_ADMIN_USERNAME in .env before seeding.");
  }
  await upsertUser(ownerUsername, process.env.SEED_OWNER_NAME?.trim() || "Clinic Owner", "OWNER", ownerPassword);
  await upsertUser(adminUsername, process.env.SEED_ADMIN_NAME?.trim() || "Administrator", "ADMIN", adminPassword);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
