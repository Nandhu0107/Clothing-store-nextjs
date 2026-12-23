<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project rules

See README.md ("Rules to keep") for the full list. In short:

- Money is whole paise in `…Paise` fields; GST rates are basis points. Use `lib/money.ts`.
- Business logic and DB access live in `server/`; pages and Server Actions call into it.
- Authorise in every admin page/Server Action/Route Handler with `requireAdmin()` and every account page with `requireUser()` (`lib/session.ts`). `proxy.ts` is not a security boundary.
- Cache Components is on: session/cookie/searchParams reads go inside `<Suspense>` or a `loading.tsx`; shared catalogue reads use `"use cache"` + `cacheTag("catalog")`.
- Keep Prisma on v7 (Better Auth's Prisma adapter supports ≤ 7).
- Local DB: `npm run db:start` (Prisma dev server on port 51214).
