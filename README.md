# Commerce OS AI

**Enterprise SaaS platform for e-commerce intelligence, viral product discovery, and AI-powered business automation.**

---

## What is Commerce OS AI?

Commerce OS AI is a full-stack B2B SaaS platform that helps e-commerce store owners:

- **Find winning products** before they saturate the market
- **Analyze suppliers** from Alibaba, AliExpress, and CJ Dropshipping with an AI Trust Score
- **Forecast revenue** for the next 30/60/90/180 days using ML models (ARIMA, regression, EMA)
- **Monitor competitors** and receive automatic intelligence reports
- **Automate decisions** with AI agents that alert, suggest, and act 24/7

---

## Architecture

```
commerce-os-ai/
├── apps/
│   ├── web/                    # Next.js 14 (App Router, TypeScript, TailwindCSS)
│   └── api/                    # NestJS (Clean Architecture + DDD)
├── packages/
│   ├── database/               # Prisma schema + migrations + seed
│   ├── shared/                 # Shared types, DTOs, utilities
│   └── ui/                     # Shared component library (Shadcn)
├── services/
│   ├── scraper-service/        # Distributed scraping engine
│   ├── ai-engine/              # Viral score + trend analysis
│   ├── analytics-service/      # Metrics aggregation
│   ├── forecast-service/       # ML forecasting (ARIMA, regression)
│   ├── notification-service/   # Alerts + email
│   └── search-service/         # ElasticSearch integration
├── docker-compose.yml
└── .github/workflows/ci.yml
```

**Stack:**
- Frontend: Next.js 14 · TypeScript · TailwindCSS · Shadcn UI · Recharts
- Backend: NestJS · Clean Architecture · Domain-Driven Design
- Database: PostgreSQL · Redis · ElasticSearch
- Queue: BullMQ + Redis
- Infra: Docker · GitHub Actions CI/CD · AWS/GCP ready

---

## Quickstart

### Prerequisites

- Node.js 20+
- pnpm 9+
- Docker and Docker Compose

### 1. Clone and install

```bash
git clone https://github.com/your-org/commerce-os-ai.git
cd commerce-os-ai
pnpm install
```

### 2. Configure environment

```bash
cp .env.example apps/api/.env.local
cp .env.example apps/web/.env.local
# Edit both files with your values (at minimum: JWT secrets)
```

### 3. Start infrastructure

```bash
docker-compose up -d postgres redis elasticsearch
```

### 4. Run database migrations and seed

```bash
pnpm run db:migrate
pnpm run db:seed
```

### 5. Start development servers

```bash
pnpm run dev
```

| Service       | URL                          |
|---------------|------------------------------|
| Web app       | http://localhost:3000        |
| API           | http://localhost:4000        |
| Swagger docs  | http://localhost:4000/docs   |
| BullBoard     | http://localhost:3001        |

**Demo credentials:** `owner@demo-store.com` / `demo123456`

---

## Core Modules

### Viral Product Engine

Assigns every product a **Viral Score (0–100)** by combining:

| Signal | Weight | Source |
|---|---|---|
| Trend momentum | 30% | TikTok Shop, Google Trends, Amazon BS |
| Profit margin | 25% | Financial calculator |
| Market demand | 20% | Reviews, ratings |
| Competition level | 15% | Market saturation analysis |
| Short-term momentum | 10% | 7-day growth rate |

Scores above 75 trigger automatic `SCALE` recommendations. Scores below 35 are flagged as `AVOID`.

### Financial Calculator

Calculates real landed cost for Brazilian e-commerce, considering:

- Supplier price (USD → BRL)
- Import tax (60% default for electronics)
- State taxes: ICMS (12%) + PIS (0.65%) + COFINS (3%)
- Marketplace fee (16% average)
- International shipping

Outputs: `costPrice`, `grossMargin`, `netMargin`, `markup`, `breakEven`, `ROI`

### ML Forecasting

Three models, combined in hybrid mode:

1. **Linear Regression** — baseline trend projection
2. **Exponential Moving Average** — short-term momentum capture
3. **Simplified ARIMA (AR+MA)** — autocorrelation and seasonal patterns

Outputs: 30/60/90/180-day scenarios (pessimistic / realistic / optimistic)

### AI Automations (scheduled)

| Job | Schedule | Description |
|---|---|---|
| Daily product suggestions | 09:00 BRT | New trend opportunities not in catalog |
| Margin alerts | Every 4h | Products below 20% margin |
| Viral detection | Every 2h | Products crossing viral threshold |
| Weekly report | Mon 08:00 | Full week performance summary |
| Stock scale suggestions | 07:00 BRT | High-demand products needing restock |
| Nightly re-scoring | 03:00 BRT | Refresh all AI scores with latest trends |

---

## API Reference

### Authentication

```bash
# Register
POST /auth/register
{ "email": "...", "password": "...", "name": "...", "organizationName": "..." }

# Login
POST /auth/login
{ "email": "...", "password": "..." }

# Refresh
POST /auth/refresh
{ "refreshToken": "..." }
```

### Products

```bash
GET    /products                    # List with filters
GET    /products/top                # Top by viral score
GET    /products/:id                # Single product with financials
POST   /products                    # Create + queue AI scoring
POST   /products/import             # Import from supplier URL
PUT    /products/:id                # Update + recalculate
DELETE /products/:id                # Archive
POST   /products/recalculate-scores # Re-run AI scoring for all
```

### Analytics

```bash
GET /analytics/dashboard            # Executive dashboard data
GET /analytics/products/:id         # Product-level analytics
```

### Forecasting

```bash
POST /forecast/generate             # Generate forecast for a product
GET  /forecast/reports              # All forecast reports
GET  /forecast/reports/:id          # Single report with scenarios
```

### Competitors

```bash
POST /competitors/analyze           # Analyze competitor URL
GET  /competitors                   # List all competitors
DELETE /competitors/:id             # Remove
```

### AI Assistant

```bash
POST /ai-assistant/chat             # Chat with AI copilot
{ "message": "Qual produto devo escalar?", "history": [...] }
```

---

## Multi-tenant Architecture

Every resource is scoped to an `organizationId`. The `TenantGuard` injects the organization from the JWT payload and validates ownership on every request.

Tenant isolation is enforced at three levels:
1. **JWT**: `orgId` is embedded in the access token
2. **Guard**: `TenantGuard` validates the token org matches the request
3. **Query**: every Prisma query includes `{ where: { organizationId } }`

---

## Plans & Billing

| Feature | Starter | Professional | Enterprise |
|---|---|---|---|
| Products | 50 | 500 | Unlimited |
| AI scans/day | 10 | 100 | Unlimited |
| Forecasting | 30 days | 180 days | Custom |
| Automations | 3 | 20 | Unlimited |
| Integrations | 1 | 5 | All |
| Seat | 1 | 5 | Custom |

Billing powered by Stripe. Plans configured via `STRIPE_PRICE_*` env vars.

---

## Security

- **JWT** short-lived access tokens (15min) + rotating refresh tokens (30d)
- **RBAC**: `OWNER > ADMIN > MEMBER > VIEWER` roles
- **Rate limiting**: 3-tier throttling (short/medium/long windows)
- **Audit logs**: every write operation logged with IP and user agent
- **Tenant isolation**: zero cross-tenant data leakage by design
- **Secrets**: all sensitive values in env vars, never committed

---

## Development

```bash
# Run all services
pnpm run dev

# Run only API
pnpm run dev --filter=@commerce-os/api

# Run tests
pnpm run test

# Database studio (visual browser)
pnpm run db:studio

# Queue monitor
open http://localhost:3001

# Elasticsearch dev tools
open http://localhost:5601
```

---

## Deployment

### Docker (production)

```bash
docker-compose -f docker-compose.prod.yml up -d
```

### AWS (recommended)

- API: ECS Fargate or EC2 Auto Scaling
- Web: CloudFront + S3 (static) or ECS
- Database: RDS PostgreSQL (Multi-AZ)
- Cache: ElastiCache Redis
- Search: Amazon OpenSearch
- Queue: Self-hosted Redis on ECS

### Environment variables

All required env vars are documented in `.env.example`. Never commit `.env.local` files.

---

## Contributing

1. Branch from `develop`: `git checkout -b feat/your-feature`
2. Follow the commit convention: `feat:`, `fix:`, `chore:`
3. Run `pnpm run lint && pnpm run test` before pushing
4. Open a PR against `develop`

---

## License

MIT — see `LICENSE` for details.

---

*Built as a production-ready foundation. Replace mock scrapers and AI scoring with real data sources before going live.*
