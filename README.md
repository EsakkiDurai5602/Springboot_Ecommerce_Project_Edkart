# EdKart E-Commerce Platform

EdKart is a cross-platform, multi-category e-commerce application for **Web, Android, and iOS** built with a modular architecture that keeps core commerce completely independent from its AI assistant and tool server.

## Architecture Overview

- **Web Application (`frontend/`)**: React + Vite + Tailwind CSS storefront with responsive customer, seller, and admin portals.
- **Mobile Application (`frontend-mobile/`)**: React Native + TypeScript (Expo SDK 58) native app for Android and iOS sharing the same backend, authentication, cart, wishlist, orders, and AI assistant.
- **Core Backend (`backend/`)**: Spring Boot REST API with MySQL, JWT authentication, role-based access control, payment verification, and WebSocket live sync. Core shopping works even if AI or tool services are unavailable.
- **AI Assistant Service (`ai-service/`)**: Standalone Python FastAPI service powering conversational product discovery, wishlist/cart actions, checkout redirects, and role-scoped seller/admin operations.
- **Tool Server (`mcp-server/`)**: Standalone Node.js Model Context Protocol (MCP) server exposing validated, role-scoped commerce tools backed exclusively by the main backend APIs.

## Key Features

- **Cross-Platform Real-Time Sync**: Cart, wishlist, orders, catalog updates, discounts, and coupons sync live across Web, Android, and iOS.
- **Smart Shopping & Selective Cart**: Multi-category catalog with search, filters, ratings, reviews, persistent wishlist (**Move/Copy to Cart** & direct checkout), selective checkout, and promo coupons.
- **Secure Checkout & Payments**: Server-verified pricing and stock, Razorpay online payments (UPI, Cards, Netbanking) with in-app mobile checkout, and Cash on Delivery (COD).
- **Order Lifecycle & After-Sales**: Order tracking, cancellations, 7-day returns, and refund case management.
- **Seller & Admin Portals**: Inventory/stock management, multi-image product publishing, seller discounts, platform coupons, sales analytics, and full role-scoped AI operations support.
- **Resilient UX**: Duplicate-request guards, rapid-click protection, structured error handling, and shared chat history across devices.

## Repository Structure

```text
.
├── frontend/          # React + Vite web app
├── frontend-mobile/   # React Native (Expo) Android & iOS app
├── backend/           # Spring Boot core e-commerce API
├── ai-service/        # FastAPI conversational AI service
├── mcp-server/        # Node.js MCP tool server
├── docker-compose.yml # Multi-service container setup
└── .env.example       # Environment variable template
```

## Quick Start

### Web, Backend & Supporting Services
1. Copy `.env.example` to `.env` and configure your database and service secrets locally.
2. Start the stack:

```bash
docker compose up -d --build
```

### Mobile App (Android / iOS)
```bash
cd frontend-mobile
npm install
npx expo start --clear
```

Android APKs can also be built and downloaded from **GitHub Actions → Build EdKart Android APK**.

## Running Tests

- **Backend**: `cd backend && ./mvnw test` (or `.\mvnw.cmd test` on Windows)
- **Web Frontend**: `cd frontend && npm test && npm run build`
- **Mobile App**: `cd frontend-mobile && npm run typecheck`
- **AI Service**: `cd ai-service && pytest -v tests`
- **MCP Server**: `cd mcp-server && npm test`
