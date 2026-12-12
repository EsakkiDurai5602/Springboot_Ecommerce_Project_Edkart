# EdKart AI Microservice & RAG Assistant Guide

This document describes the AI Microservice integration for the EdKart E-Commerce Platform.

## Architecture

The project consists of three primary tiers:
1. **Frontend**: React 18, Tailwind CSS, Lucide icons, Vite. Provides dual experiences:
   - **Customer Experience**: Floating AI shopping assistant drawer available storefront-wide.
   - **Seller Experience**: Dedicated Seller Portal (`/seller/dashboard`, `/seller/ai-assistant`, `/seller/products`, `/seller/inventory`, `/seller/orders`).
2. **Main Backend**: Java 21, Spring Boot 4.0, Spring Security (JJWT + BCrypt), Hibernate, MySQL 8.
   - Authorizes requests by role (`USER`, `SELLER`, `ADMIN`).
   - Validates cart and order modifications server-side.
   - Exposes an internal programmatic bridge at `/api/internal/**` protected with `X-Internal-Token`.
3. **AI Microservice**: Python FastAPI, ChromaDB, Gemini API for text generation, and Ollama for embeddings.
   - Implements intent detection, conversational memory (SQLite), guardrails (prompt injection and out-of-scope filters), and RAG vector search.
   - Executes business actions strictly through the Spring Boot internal bridge.

## Quick Start with Docker Compose

1. Create a Gemini API key at https://aistudio.google.com/apikey. Copy the root template to `.env`, then set `GEMINI_API_KEY` there. Do not commit the key.
   ```powershell
   Copy-Item .env.example .env
   ```
   Set strong, unique values for `DB_ROOT_PASSWORD` and `DB_PASSWORD`. Generate `JWT_SECRET` and `EDKART_INTERNAL_SECRET` with `openssl rand -hex 32`; these values are required and must be kept in the ignored `.env` file. Share the corresponding values with the AI service through its environment, not source files.

2. Pull the Ollama embedding model:
   ```bash
   ollama pull nomic-embed-text
   ```

3. Start the application:
   ```bash
   docker-compose up -d --build
   ```

4. Access the application:
   - Frontend: http://localhost:80 (or http://localhost:3000)
   - Spring Boot Backend: http://localhost:8085
   - FastAPI AI Service: http://localhost:8000
   - Ollama: http://localhost:11434

## Running in Development Mode

### 1. Gemini API key
Create a key at https://aistudio.google.com/apikey. In PowerShell, from the `ai-service` directory, create a local environment file from the template:
```powershell
Copy-Item .env.example .env
```
Set `GEMINI_API_KEY`, `JWT_SECRET`, and `AI_SERVICE_SECRET` in `ai-service/.env`. Use the same JWT value as the backend and the same internal secret as `EDKART_INTERNAL_SECRET`. Both secret values must be at least 32 characters. The `.env` file is ignored by Git. The root `.env` file is used by Docker Compose and passes these settings to the services.

### 2. Ollama embeddings
```bash
ollama serve
ollama pull nomic-embed-text
```

### 3. Spring Boot Backend
```bash
cd backend
./mvnw.cmd spring-boot:run
```

### 4. Python AI Microservice
```bash
cd ai-service
.\venv\Scripts\activate
python -m pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 5. React Frontend
```bash
cd frontend
npm run dev
```

## Running Automated Tests

- **Backend Integration Tests** (15 tests):
  ```bash
  cd backend
  ./mvnw.cmd test
  ```

- **Python AI Microservice Tests** (13 tests):
  ```bash
  cd ai-service
  .\venv\Scripts\pytest.exe -v tests
  ```

- **Frontend Tests** (19 tests):
  ```bash
  cd frontend
  npm test
  ```

- **Frontend Production Build**:
  ```bash
  cd frontend
  npm run build
  ```

## Pre-Seeded Test Credentials

| Role | Email | Password | Scope |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@edkart.com` | `Admin@123` | Full administrative control |
| **Customer** | `esakki@gmail.com` | `Password@123` | Customer cart and orders |
| **Customer 2** | `alex.turner@gmail.com` | `Password@123` | Isolated customer account |
| **Seller (Apple)** | `seller.apple@edkart.com` | `Password@123` | Apple Authorized Store |
| **Seller (Samsung)**| `seller.samsung@edkart.com` | `Password@123` | Samsung Official Store |
