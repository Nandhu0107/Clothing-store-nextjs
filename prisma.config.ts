import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
    // Set for local development with `prisma dev`; leave unset in production.
    shadowDatabaseUrl: process.env["SHADOW_DATABASE_URL"],
  },
});
