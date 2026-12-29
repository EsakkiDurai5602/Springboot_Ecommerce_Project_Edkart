# EdKart E-Commerce Platform

EdKart is a cross-platform, multi-vendor e-commerce application for **Web, Android, and iOS** featuring **EDZIA** (an expressive, role-scoped AI companion), a coastal-inspired **Light Mode** with a matching midnight-navy **Dark Mode**, real-time cross-device sync, and confidential User ↔ Seller moderation workflows.

## Architecture Overview

- **Web Application (`frontend/`)**: React + Vite + Tailwind CSS storefront with responsive Buyer, Seller, and Admin portals, unified `Modal`/`ConfirmDialog`/`PromptDialog`/`Toast` popups, and coastal Light / midnight Dark theming.
- **Mobile Application (`frontend-mobile/`)**: React Native + TypeScript (Expo) native app for Android and iOS sharing the same backend, authentication, cart, wishlist, orders, moderation flows, unified `AppDialogProvider` modals/toasts, and EDZIA assistant.
- **Core Backend (`backend/`)**: Spring Boot REST API with MySQL, Flyway migrations, JWT authentication, role-based access control, Razorpay HMAC verification, and WebSocket live sync. Core commerce runs independently even if AI or tool services are offline.
- **AI Assistant Service (`ai-service/`)**: Standalone Python FastAPI service powering **EDZIA** for conversational shopping, wishlist/cart actions, checkout redirects, role-scoped seller operations, and admin moderation (including suspend, block, reactivate, and report resolution with confirmation safeguards).
- **Tool Server (`mcp-server/`)**: Standalone Node.js Model Context Protocol (MCP) server exposing validated, role-scoped commerce tools backed exclusively by internal backend APIs.

## Key Features

- **Buyer Storefront**: Multi-category catalog, search & filters, product ratings/reviews, public seller storefronts, persistent wishlist (**Move/Copy to Cart** & direct checkout), selective cart checkout, promo coupons, Razorpay online payments & COD, order tracking, cancellations, and 7-day returns.
- **Seller Portal**: Dashboard analytics, revenue/profit tracking, multi-image product publishing, inline stock/cost management, seller discounts, order fulfillment, return inspection (good/damaged restock handling), and customer reporting.
- **Admin Operations**: Centralized overview, **Users** & **Sellers** management (including full order/return/report history and Suspend/Block/Reactivate moderation with reason presets and audit logging), **Reports & Disputes** moderation (confidential reporter identities), **Catalog & Inventory**, **Catalog Activity Logs**, and **Coupons & Promos**.
- **EDZIA AI Companion**: Expressive, role-aware assistant for Buyer, Seller, and Admin with shared chat history, confirmation prompts for high-impact actions, and full support for blocking, suspending, and reactivating accounts.
- **Unified Themes & Popups**: Coastal-inspired Light Mode (ivory, pale ocean, seafoam aqua, warm sand, electric blue) and midnight-navy Dark Mode across Web and Mobile, with custom styled dialogs and floating toasts replacing all native browser/OS popups.
- **Cross-Platform Real-Time Sync**: Cart, wishlist, orders, catalog updates, discounts, coupons, and moderation statuses synchronize live across Web, Android, and iOS.

## Repository Structure

```text
.
├── frontend/          # React + Vite web application (Buyer, Seller, Admin)
├── frontend-mobile/   # React Native (Expo) Android & iOS application
├── backend/           # Spring Boot core API & Flyway DB migrations
├── ai-service/        # FastAPI EDZIA conversational AI service
├── mcp-server/        # Node.js MCP tool server
├── docker-compose.yml # Multi-service production container setup
├── Caddyfile          # HTTPS reverse proxy configuration
└── .env.example       # Environment variable template (placeholders only)
```

## Quick Start

### Web, Backend & Supporting Services
1. Copy `.env.example` to `.env` and set your own secrets and database values locally (never commit `.env`).
2. Start the stack:

```bash
docker compose up -d --build
```

### Mobile App (Android / iOS)
```bash
cd frontend-mobile
cp .env.example .env
npm install
npx expo start --clear
```

Android APKs can also be built via **GitHub Actions → Build EdKart Android APK**.

## Running Tests

- **Backend**: `cd backend && ./mvnw test` (or `.\mvnw.cmd test` on Windows)
- **Web Frontend**: `cd frontend && npm run build && npx vitest run`
- **Mobile App**: `cd frontend-mobile && npm run typecheck`
- **AI Service**: `cd ai-service && pytest -v tests`
- **MCP Server**: `cd mcp-server && npm test`

## Security Notes

- All secrets, database hosts, API keys, and signing keys are injected solely via environment variables and excluded by `.gitignore`.
- No `.env` files, private keys, database dumps, or personal credentials are committed to the repository.
- Never place AI provider keys or internal service tokens inside `frontend/` or `frontend-mobile/`.
