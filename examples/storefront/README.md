# Storefront demo repository

An original, intentionally small online-store code base written for InsideRepo demonstrations. It is MIT licensed with the rest of the project and contains no third-party code.

InsideRepo only reads these files. Nothing here is installed, built, or executed, and the dependencies in `package.json` are never downloaded.

The code is shaped to exercise each analysis feature:

| Feature                       | Where to look                                                                               |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| Next.js App Router API routes | `app/api/products`, `app/api/cart`, `app/api/checkout`                                      |
| TypeScript path aliases       | `@/services/...` imports resolved through `tsconfig.json`                                   |
| Static call paths             | `POST /api/checkout` → `placeOrder` → `calculateTotal` → `applyPromotions` → `subtotal`     |
| Change impact                 | `src/lib/money.ts` is used by pricing, cart, checkout, and a React component                |
| Circular dependency           | `src/services/cart.ts` → `pricing.ts` → `promotions.ts` → `cart.ts`                         |
| Data access in onboarding     | `src/db/client.ts` imports `pg`                                                             |
| Related tests                 | `src/services/pricing.test.ts` and `src/services/checkout.test.ts`                          |
| Unresolved reference          | `src/lib/analytics.ts` imports `@/lib/tracking`, which does not exist                       |
| Unsupported call shape        | `src/lib/logger.ts` calls `console.info`, a property call the analyzer reports, not guesses |

Explore it from a source checkout:

```bash
pnpm build
node packages/cli/dist/index.js examples/storefront
```
