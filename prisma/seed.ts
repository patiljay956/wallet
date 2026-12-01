
import { prisma } from "../src/config/prisma.js";
import { hashPassword } from "../src/utils/password.js";

// Creates the first SUPER_ADMIN from env vars if no super admin exists yet.
// Run locally: npm run db:seed
// Run in Docker: docker compose exec backend node dist/prisma/seed.js
async function seedSuperAdmin() {
  const existing = await prisma.user.findFirst({
    where: { role: "SUPER_ADMIN", deletedAt: null },
    select: { username: true },
  });

  if (existing) {
    console.log(`Super admin already exists (${existing.username}), skipping.`);
    return;
  }

  const {
    SUPER_ADMIN_NAME: name = "Super Admin",
    SUPER_ADMIN_USERNAME: username,
    SUPER_ADMIN_EMAIL: email,
    SUPER_ADMIN_PASSWORD: password,
  } = process.env;

  if (!username || !email || !password) {
    console.log(
      "No super admin created: set SUPER_ADMIN_USERNAME, SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD."
    );
    return;
  }

  if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
    throw new Error("SUPER_ADMIN_PASSWORD must have at least 8 characters and at most 72 bytes");
  }

  const user = await prisma.user.create({
    data: {
      name,
      username: username.trim().toLowerCase(),
      email: email.trim().toLowerCase(),
      passwordHash: await hashPassword(password),
      role: "SUPER_ADMIN",
    },
  });

  console.log(`Super admin created: ${user.username} (${user.email})`);
}

seedSuperAdmin()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
