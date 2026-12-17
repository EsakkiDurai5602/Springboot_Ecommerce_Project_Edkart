# EdKart E-Commerce Platform

EdKart is a multi-category e-commerce web application built with a decoupled architecture separating core commerce functionality from AI assistance and Model Context Protocol (MCP) tooling.

## Architecture Overview

The repository is organized into three independent systems:

- **Core E-Commerce Application (`frontend/` & `backend/`)**
  - **Frontend (`frontend/`)**: React + Vite + Tailwind CSS storefront, selective shopping cart, checkout flow, customer order management, seller dashboard, and admin portal.
  - **Backend (`backend/`)**: Spring Boot REST API handling authentication, product catalog & filtering, inventory, selective cart, coupons, seller discounts, payments, and order lifecycle. Runs independently even if AI or MCP services are offline.
- **AI Shopping & Operations Assistant (`ai-service/`)**
  - Standalone Python FastAPI service powering conversational product discovery, comparisons, cart assistance, and role-aware operations support via configurable LLM providers.
- **MCP Server (`mcp-server/`)**
  - Standalone Node.js Model Context Protocol server exposing structured, authenticated e-commerce tools backed exclusively by the main backend APIs.

## Key Features

- Multi-category product catalog with search, filtering, ratings, reviews, and seller discounts
- Selective shopping cart (`Select All`, individual selection, stock & price validation) and platform coupons
- Customer checkout with online payments and Cash on Delivery (COD), order tracking, cancellations, and returns
- Role-based dashboards for Customers, Sellers, and Admins with cross-tab live synchronization
- Movable AI assistant UI decoupled from core commerce operations

## Repository Structure

```text
.
├── frontend/          # React + Vite storefront & dashboards
├── backend/           # Spring Boot core e-commerce API
├── ai-service/        # FastAPI AI assistant & MCP client
├── mcp-server/        # Node.js Model Context Protocol server
├── docker-compose.yml # Multi-service container setup
└── .env.example       # Template for required environment variables
```

## Quick Start

1. Create a `.env` file from `.env.example` (and service-specific `.env.example` files if running services standalone) and configure your secrets and database credentials locally.
2. Start the stack with Docker Compose:

```bash
docker compose up -d --build
```

## Running Tests

- **Backend**: `cd backend && ./mvnw test` (or `mvnw.cmd test` on Windows)
- **Frontend**: `cd frontend && npm test && npm run build`
- **AI Service**: `cd ai-service && pytest -v tests`
- **MCP Server**: `cd mcp-server && npm test`
