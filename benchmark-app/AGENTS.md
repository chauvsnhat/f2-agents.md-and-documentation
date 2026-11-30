# OrderDesk — AGENTS.md

## Project Map
- `src/types.ts`: Shared TypeScript interfaces (`Product`, `Order`, `Coupon`, `CartCalculation`).
- `src/lib/`: Pure helpers — `http.ts` (`ok`, `fail`), `money.ts` (`formatCents`, `applyDiscountCents`), `date.ts` (`toUtcDateKey`, `formatUtcDate`), `cn.ts`.
- `src/middleware/auth.ts`: `requireSession` middleware (`x-user-id` header -> `c.get("userId")`).
- `src/schemas/`: Zod schemas for API and form validation.
- `src/store/memoryStore.ts`: `createStore()` in-memory data factory.
- `src/server/app.ts`: `createApp(store)` Hono router.
- `src/components/`: React UI components.

## Commands
- Install: `pnpm install`
- Test: `pnpm test` (Vitest)
- Typecheck: `pnpm typecheck` (`tsc --noEmit`)
- Build: `pnpm build`

## Repository Conventions
1. **HTTP Envelope:** Every Hono handler MUST return `ok(c, data, status)` or `fail(c, status, code, message)` from `src/lib/http.ts`. Never call `c.json(...)` directly.
2. **Auth Middleware:** All mutating routes (`POST`, `PUT`, `PATCH`, `DELETE`) MUST use `requireSession` from `src/middleware/auth.ts` (`x-user-id` header; missing header returns `401` `UNAUTHORIZED`).
3. **Validation & Error Codes:** Validate request bodies, query params, and checkout forms with Zod schemas placed in `src/schemas/` (`safeParse`). Return `400` with code `VALIDATION_ERROR` on schema errors; use `403` `FORBIDDEN`, `404` `NOT_FOUND`, and `409` (`CONFLICT`, `DUPLICATE_CODE`, `INVALID_STATE`, or `OUT_OF_STOCK`) as appropriate.
4. **Money & Pure Math:** Represent all money as integer cents (`*Cents`). Compute percentage discounts with `applyDiscountCents(subtotalCents, discountBps)` and format UI currency with `formatCents(cents)`. Never mutate input arrays or objects in pure helper functions.
5. **UTC Dates:** Always derive date keys and display dates in UTC via `toUtcDateKey` and `formatUtcDate` (`src/lib/date.ts`). Never use local-timezone `Date` getters.
6. **UI Components:** Use `cn()` from `src/lib/cn.ts` for class composition and reuse Zod schemas from `src/schemas/` for client validation. Keep `.ts`/`.tsx` relative imports with `.ts`/`.tsx` extensions matching `tsconfig.json`.

