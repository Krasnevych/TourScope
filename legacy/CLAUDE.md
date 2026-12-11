# FlowTrip — Codebase Conventions

Authoritative reference for contributors and AI assistants. Covers naming, file organization, patterns, and anti-patterns for every layer of the monorepo.

## Repository Layout

```
flowtrip/
├── shared/          — Pure TypeScript types shared between backend and frontend
│   └── src/types/   — One file per domain (auth, region, tourist, api, datapoint)
├── backend/         — NestJS 10 API (TypeORM, BullMQ, Passport+JWT)
│   └── src/
│       ├── <feature>/
│       │   ├── dto/             — Request/response DTOs (class-validator)
│       │   ├── entities/        — TypeORM entities (feature-local)
│       │   ├── guards/          — Passport guards
│       │   ├── strategies/      — Passport strategies
│       │   ├── <feature>.controller.ts
│       │   ├── <feature>.service.ts
│       │   └── <feature>.module.ts
│       ├── database/            — Shared entity definitions (entities.ts)
│       └── main.ts
└── frontend/        — React 18 SPA (Vite, Zustand, TanStack Query, Tailwind)
    └── src/
        ├── api/             — Axios API functions, one file per domain
        ├── components/
        │   ├── ui/          — Primitive UI components (button, card, select…)
        │   └── <domain>/    — Feature components grouped by domain
        ├── lib/             — Pure utilities (cn.ts, etc.)
        ├── pages/           — Route-level page components
        ├── store/           — Zustand stores
        └── test/            — Vitest setup and shared test utilities
```

## Cross-Package Import Alias

Always use the package name to import from `shared`. Never use relative paths that cross workspace boundaries.

```typescript
// Correct
import type { AuthTokens, UserProfile } from '@flowtrip/shared'

// Wrong
import type { AuthTokens } from '../../shared/src/types/auth'
```

The alias is configured in `backend/tsconfig.json` and `frontend/vite.config.ts` via `@shared/*` → `../shared/src/*`.

## Shared Package Rules

- Contains only `interface`, `type`, and `const enum` declarations — no classes, no runtime logic.
- Never imports from `backend/` or `frontend/`.
- One file per domain under `src/types/`. Re-export everything from `src/index.ts`.

---

## Backend Conventions (NestJS)

### File Naming

All files use `kebab-case` following the NestJS CLI convention: `<name>.<type>.ts`.

Examples: `auth.service.ts`, `jwt-auth.guard.ts`, `create-region.dto.ts`, `user.entity.ts`

### Class Naming

| Artifact   | Suffix       | Example              |
|------------|--------------|----------------------|
| Service    | `Service`    | `AuthService`        |
| Controller | `Controller` | `AuthController`     |
| Module     | `Module`     | `AuthModule`         |
| DTO        | `Dto`        | `RegisterDto`        |
| Entity     | `Entity`     | `UserEntity`         |
| Guard      | `Guard`      | `JwtAuthGuard`       |
| Strategy   | `Strategy`   | `JwtStrategy`        |

### Interfaces

PascalCase, **no** `I` prefix.

```typescript
// Correct
interface RequestWithUser extends Request { user: UserProfile }

// Wrong
interface IRequestWithUser extends Request { user: UserProfile }
```

### Constructor Injection

All injected dependencies must be `private readonly`. Order: services/repos first, `ConfigService` last.

```typescript
// Correct
constructor(
  private readonly usersService: UsersService,
  private readonly jwtService: JwtService,
  private readonly configService: ConfigService,
) {}

// Wrong — missing readonly
constructor(private usersService: UsersService) {}
```

### Method Signatures

All public methods on services and controllers must have an explicit return type. Never return `any`. Use `Promise<T>` for async methods.

```typescript
// Correct
async register(dto: RegisterDto): Promise<AuthTokens> { ... }
findAll(): string { ... }

// Wrong
async register(dto: RegisterDto) { ... }
```

### Error Handling

Throw only NestJS `HttpException` subclasses from services and controllers. Use the most specific subclass: `UnauthorizedException`, `NotFoundException`, `ConflictException`, `BadRequestException`, etc. Never `throw new Error(...)`.

### Logging

Use NestJS `Logger`, never `console.log/warn/error`. Exception: `main.ts` may use `console` before the Logger is available (bootstrap messages and fatal startup errors).

```typescript
// Correct
private readonly logger = new Logger(AuthService.name)
this.logger.log('User registered')

// Wrong
console.log('User registered')
```

### DTOs

Every DTO class uses `class-validator` decorators. Every property has at least one validator. No DTO inheritance except `PartialType(CreateDto)`.

```typescript
export class RegisterDto {
  @IsEmail()
  email!: string

  @IsString()
  @MinLength(8)
  @MaxLength(64)
  password!: string
}
```

### TypeORM Entities

Entity classes are named `<Name>Entity`. All entities include a `@BeforeInsert setId()` that assigns a UUID if none is set. Use `@CreateDateColumn` and `@UpdateDateColumn` for timestamps — never manage timestamps manually.

### Environment Variables

Always read env vars via `ConfigService`, never `process.env` directly in services.

### What Not To Do (Backend)

- No `any` — use `unknown` and narrow with type guards for truly unknown shapes.
- No `process.env` reads outside `ConfigService`.
- No Prisma — this project uses TypeORM.
- No wildcard re-exports from feature modules.
- No global mutable state outside the NestJS DI context.

---

## Frontend Conventions (React)

### File Naming

| Artifact           | Pattern              | Example                  |
|--------------------|----------------------|--------------------------|
| Component          | `PascalCase.tsx`     | `MetricCard.tsx`         |
| Page component     | `PascalCasePage.tsx` | `DashboardPage.tsx`      |
| Hook / Store       | `use<Name>.ts`       | `useAppStore.ts`         |
| API module         | `camelCase.ts`       | `auth.ts`                |
| Utility            | `camelCase.ts`       | `cn.ts`                  |

### Component Authoring

Named exports only. Default export is allowed only for page-level route components.

**Domain components** — plain named function with typed props:

```tsx
export function MetricCard({ metric }: MetricCardProps) { ... }
```

**UI primitives** (`src/components/ui/`) — always use `forwardRef` + `ComponentPropsWithoutRef`, always set `.displayName`:

```tsx
const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', ...props }, ref) => (
    <button ref={ref} className={cn(baseStyles, variants[variant], className)} {...props} />
  ),
)
Button.displayName = 'Button'
export { Button }
```

Never use `React.FC` or `React.FunctionComponent` — use plain function signatures with typed props interfaces.

### className — Always Use cn()

Never concatenate class strings with `+` or template literals. Always use `cn()` from `src/lib/cn.ts`. Variant lookup tables must be typed as `Record<VariantType, string>`.

```tsx
// Correct
<div className={cn('base-class', variants[variant], className)} />

// Wrong
<div className={`base-class ${variants[variant]}`} />
```

### Tailwind CSS and Color Tokens

Use Tailwind utility classes for all layout, spacing, and typography. Colors must use the `app-*` and `primary-*` semantic tokens defined in `tailwind.config.ts` and `src/index.css`. Never hardcode hex or rgb values in JSX.

**Chart colors exception:** The `chartColor()` helper in `DemandTrajectoryChart.tsx` resolves `--color-chart-*` CSS variables to `rgb(...)` strings at runtime. This is the only valid use of `style={{ ... }}` props — Recharts requires CSS strings for dynamic colors, not Tailwind classes. All other elements must use Tailwind classes.

```tsx
// Correct — Tailwind semantic token
<div className="bg-app-surface text-app-foreground" />

// Correct — runtime chart color (charts only)
<span style={{ backgroundColor: chartColor('--color-chart-historical') }} />

// Wrong — hardcoded hex
<div style={{ color: '#2563eb' }} />
<div className="text-[#2563eb]" />
```

### Zustand Stores

One store per domain in `src/store/use<Name>Store.ts`. Always select with an inline selector — never destructure the whole store.

```typescript
// Correct
const theme = useAppStore((state) => state.theme)

// Wrong
const { theme, setTheme } = useAppStore()
```

### TanStack Query (Data Fetching)

API functions live in `src/api/<domain>.ts` as plain async functions (not hooks). Query keys are string arrays: `['regions', id]`, `['auth', 'me']`. Mutations call `queryClient.invalidateQueries` on success.

### React Hooks

Custom hooks: `use<Name>.ts` co-located with the component or in `src/hooks/` if shared across domains. Never call a hook conditionally or inside a loop.

### Type Imports

Use `import type` for imports used only as type annotations.

```typescript
// Correct
import type { RegionCode } from '@flowtrip/shared'
import { type ButtonHTMLAttributes, forwardRef } from 'react'

// Wrong
import { RegionCode } from '@flowtrip/shared'
```

### What Not To Do (Frontend)

- No `any`.
- No `React.FC` / `React.FunctionComponent`.
- No class components.
- No hardcoded hex/rgb colors in JSX (chart-color helper is the sole exception).
- No direct DOM manipulation (`document.getElementById`) except inside `useEffect`.
- No imports from `backend/` — use `@flowtrip/shared` for cross-package types.

---

## Linting and Type-Checking

```bash
# Per workspace
npm run lint -w backend
npm run lint -w frontend

# Auto-fix (safe fixes only)
npm run lint -w frontend -- --fix

# Full monorepo
npm run lint

# Type-check (separate from linting)
npm run typecheck
```

Prettier owns all formatting. Never configure formatting rules in ESLint — they conflict with Prettier. Config at root `.prettierrc`: `semi: false`, `singleQuote: true`, `printWidth: 100`, `trailingComma: all`.
