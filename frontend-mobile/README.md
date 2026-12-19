# EdKart Mobile (`frontend-mobile`)

Cross-platform React Native (Expo + TypeScript) client for **Android** and **iOS**, sharing the exact same backend, database, authentication, cart, wishlist, orders, payments, AI service, and MCP server as the EdKart web application.

## Setup

```bash
cd frontend-mobile
cp .env.example .env
npm install
npm start
```

Configure `.env` with your environment URLs (never put Gemini API keys or MCP secrets in the mobile app):

- `EXPO_PUBLIC_API_BASE_URL` — Main Spring Boot REST API (`/api`)
- `EXPO_PUBLIC_AI_BASE_URL` — AI Shopping Assistant API (`/api/ai`)
- `EXPO_PUBLIC_WS_URL` — Authenticated real-time sync WebSocket (`/ws/sync`)

## Verification

```bash
npm run typecheck
```

## Production Builds (EAS)

- **Android App Bundle (Play Store)**: `eas build --platform android --profile production`
- **iOS Archive (TestFlight / App Store)**: `eas build --platform ios --profile production`
