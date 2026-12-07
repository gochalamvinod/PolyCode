# PolyCode — AI-Powered Multi-Language Programming Code Converter

PolyCode is a modern, developer-grade code conversion workbench built on the **MERN stack** (MongoDB, Express.js, React.js, Node.js) with Tailwind CSS, Monaco Editor, and a resilient, multi-provider AI adapter layer.

PolyCode translates code bidirectionally across five major programming languages — **Python, Java, C, C++, and JavaScript** — while preserving algorithmic integrity, control flow, data structures, and idiomatic target conventions.

---

## 🎯 Problem Statement

- **Manual Code Translation Is Error-Prone**: Rewriting code across Python, Java, C, C++, and JavaScript often causes syntax mistakes, type mismatches, and logic bugs, while running untrusted user code on a server is unsafe.
- **Hidden Performance Regressions**: AI code translators can accidentally make converted code slower or use more memory without warning.
- **Single-Key / Single-Provider Failures**: Relying on one API key or provider causes conversions to fail whenever quotas, rate limits, or invalid keys occur, with no way for users to supply backup keys.

---

## 💡 Solution

- **Safe AI Code Translation**: Translates code across five languages in side-by-side editors without executing user code on the server, returning the converted code along with explanations, warnings, and basic syntax checks.
- **Complexity Preservation & Auto-Repair**: Checks that the translated code keeps the same time and space complexity as the original, and automatically fixes it if complexity drifts.
- **User-Side Multi-Key Management**: Lets users add and prioritize multiple API keys across providers (Gemini, Groq, Anthropic, OpenAI, and more) directly in the browser.
- **Automatic Fallback & Clear Errors**: Tries enabled API keys in priority order, switches to the next key if one fails, and shows `"All API keys failed. Please check your API keys."` if all keys fail.

---

## 🧪 Test Results

- **Backend Tests (`npm --prefix server test`)**: **23/23 passed** across 7 suites (using mocked API and browser storage responses), verifying key validation, multi-key and cross-provider fallback, secret masking, `"Please check your API keys"` error handling, and time/space complexity checks and auto-repair.
- **Frontend Production Build (`npm --prefix client run build`)**: **Passed** (built cleanly across 1682 modules).

---

## 🌟 Key Features

- **Multi-Language Bidirectional Translation**: Convert code seamlessly across Python, Java, JavaScript, C, and C++.
- **Idiomatic & Algorithm Preservation**: Maps static and dynamic types accurately, maintains algorithmic time/space complexity, and adheres to target language standards (e.g., PEP 8 for Python, ES6+ for JavaScript, Modern STL for C++).
- **Professional Dual Monaco Editor Workbench**:
  - Side-by-side VS Code-grade Monaco editors with line numbers, syntax highlighting, bracket matching, and folding.
  - Quick language swap button with automatic target inversion.
  - Instant sample code loader for quick testing.
  - Keyboard shortcuts (`Ctrl + Enter` / `Cmd + Enter` to trigger conversion).
  - Code copy, clear, and download utilities.
- **Instant Dual Theme Engine**:
  - Explicit `[ ☀️ Light | 🌙 Dark ]` toggle in the header with full CSS variable backing.
  - Automatically matches Monaco Editor themes (`vs-dark` and `vs`) to the active application theme.
- **AI Engine Powered by Google Gemini Flash Lite**:
  - Configured with Google's high-speed **`gemini-3.1-flash-lite`** model.
  - Built-in **exponential backoff retry loop** to seamlessly absorb transient Google 503 high-demand surges.
- **Pluggable AI Adapter & Multi-Key Failover**:
  - Switch between **Google Gemini**, **Groq**, **OpenAI**, **Anthropic Claude**, **OpenRouter**, **DeepSeek**, **Mistral**, **Custom OpenAI-compatible endpoints**, or offline local **Ollama**.
  - **User-Side Multi-Key Management**: Add multiple API keys for the same provider or across providers directly in the frontend UI (`localStorage`-backed), reorder priority, and automatically fall back to the next key on failure.
  - **All-Keys-Failed Notice**: Surfaces `"All API keys failed. Please check your API keys."` with sanitized per-attempt failure diagnostics when every configured key fails.
- **Dockable Code Inspection & Audit Panel**:
  - **Overview**: High-level conversion summary, syntax status, complexity parity, and AI engine metadata.
  - **Complexity**: Side-by-side Source vs. Target Big-O time/space comparison, structural checklist, and **AI + Static Audited** / **Auto-repaired for parity** status badges.
  - **Explanations**: Step-by-step breakdown of idiomatic transformations and syntax mappings.
  - **Warnings & Edge Cases**: Highlights language discrepancies, potential overflows, complexity drifts, or library differences.
  - **Assumptions**: Transparent record of assumptions made during translation.
- **Conversion Preferences & Directives**:
  - Translation styles: *Idiomatic Conventions*, *Preserve Structure*, or *Simple & Clean*.
  - Explanation depth: *Detailed*, *With In-depth Explanations*, or *Basic*.
  - Algorithm preservation, AI complexity audit & auto-repair toggle, and optional custom directives.
- **Single Centralized Configuration**:
  - Only **one** `.env` file at the project root (`c:\Users\gocha\Desktop\PolyCode\.env`) controls the entire application.
- **Hardened Security**:
  - Helmet headers configured for modern web standards.
  - Granular CORS whitelisting, Express rate limiting, and Zod schema validation.
  - Zero arbitrary code execution (`eval()` or child execution of user code is strictly prohibited).

---

## 🛠️ Technology Stack

### Frontend
- **React 18** + **Vite** (Ultra-fast build and HMR)
- **@monaco-editor/react** (VS Code editing experience)
- **Tailwind CSS** (Custom high-contrast dark and light themes)
- **Lucide React** (Clean, professional developer iconography)
- **React Router DOM 6**
- **Axios** (Centralized API client)

### Backend
- **Node.js** (ES Modules: `"type": "module"`)
- **Express.js 4**
- **MongoDB** & **Mongoose 8**
- **Axios** (Multi-provider REST client for Gemini, OpenAI-compatible APIs, and Anthropic)
- **Zod 3** (Request validation)
- **Helmet**, **CORS**, **Express Rate Limit**, **Cookie-Parser**

---

## 🏗️ Architecture & Directory Layout

```
PolyCode/
├── .env                         # Single centralized environment configuration
├── .env.example                 # Example configuration template
├── package.json                 # Monorepo management scripts
├── README.md                    # Project documentation
├── client/                      # React Frontend (Vite + Tailwind + Monaco)
│   ├── public/                  # Static assets & favicon
│   ├── src/
│   │   ├── components/
│   │   │   ├── common/          # Button, Modal, Loader, Toast
│   │   │   ├── conversion/      # Controls, Result Inspection, Settings & API Keys Modals
│   │   │   ├── editor/          # Monaco CodeEditor, Source & Target Editor panels
│   │   │   └── layout/          # Navbar, Footer
│   │   ├── config/              # Supported languages, AI providers, Monaco IDs, sample snippets
│   │   ├── context/             # ThemeContext (Light/Dark), AuthContext, ToastContext
│   │   ├── pages/               # Dashboard, History, Projects, Login, Register
│   │   ├── services/            # Axios API clients
│   │   ├── utils/               # Client API key localStorage & payload helpers
│   │   ├── App.jsx              # Application router & context wrappers
│   │   ├── index.css            # Theme tokens, custom scrollbars & utilities
│   │   └── main.jsx             # React DOM entry point
│   ├── index.html
│   ├── tailwind.config.js
│   └── vite.config.js
└── server/                      # Express Backend
    ├── config/
    │   ├── aiConfig.js          # Supported AI providers and default models
    │   ├── db.js                # MongoDB Mongoose connection
    │   ├── languages.js         # Language specifications and validation rules
    │   └── loadEnv.js           # Centralized root .env loader
    ├── controllers/             # Auth, Conversion, Project, Health controllers
    ├── middleware/              # Auth, Error, Rate Limiting, Validation middlewares
    ├── models/                  # User, Conversion, SavedProject schemas
    ├── routes/                  # Express routes under /api/v1/
    ├── services/
    │   ├── aiService.js         # Multi-provider adapter & sequential API key fallback
    │   ├── complexityService.js # Static Big-O structural analyzer & AI audit merger
    │   ├── conversionService.js # End-to-end orchestrator + complexity repair loop
    │   ├── promptService.js     # Translation, complexity audit, and repair prompts
    │   └── validatorService.js  # Request, JSON structure, and syntax validators
    ├── tests/
    │   ├── aiFallback.test.js   # Unit & Express integration tests for key fallback
    │   └── complexityService.test.js # Static + AI audit & auto-repair complexity tests
    ├── utils/                   # ApiError, ApiResponse standards
    ├── validators/              # Zod schemas
    ├── app.js                   # Express app configuration
    └── server.js                # HTTP server entry point
```

---

## 📋 Prerequisites

- **Node.js**: `v18.0.0` or higher (tested on Node `v26.3.0`)
- **npm**: `v9.0.0` or higher
- **MongoDB**: Local MongoDB instance (`mongodb://127.0.0.1:27017/polycode`) or MongoDB Atlas URI
- **Google Gemini API Key** (Free tier from [Google AI Studio](https://aistudio.google.com/)) or other supported provider key

---

## 🚀 Quick Setup & Installation

### 1. Clone & Navigate to Project Root
```powershell
cd C:\Users\gocha\Desktop\PolyCode
```

### 2. Configure the Single `.env` File
PolyCode uses a **single environment file at the project root**. Create `.env` by copying `.env.example`:

```powershell
Copy-Item .env.example .env
```

Open `.env` and set your configuration:
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/polycode
JWT_SECRET=your_super_secret_jwt_key_at_least_32_characters_long
JWT_EXPIRES_IN=7d

# AI Provider Configuration
AI_PROVIDER=gemini
AI_MODEL=gemini-3.1-flash-lite
AI_API_KEY=your_gemini_api_key_here
AI_BASE_URL=

MAX_CODE_LENGTH=50000
RATE_LIMIT_MAX=100
RATE_LIMIT_WINDOW_MS=900000
```

### 3. Install All Dependencies
```powershell
npm run install:all
```
*(Or install separately with `npm --prefix server install` and `npm --prefix client install`)*

---

## 🏃 Running the Application

### Development Mode (Concurrent Vite + Express Backend)

In terminal 1 (Backend Server on `http://localhost:5000`):
```powershell
npm run server
```

In terminal 2 (Frontend Client on `http://localhost:5173`):
```powershell
npm run client
```

Open your browser at: **`http://localhost:5173`**

### Production Build
```powershell
# 1. Build client bundle
npm run build:client

# 2. Start production server
npm --prefix server start
```
The client will be served directly by Express at **`http://localhost:5000`**.

---

## 🤖 Supported AI Providers

PolyCode provides a provider-agnostic AI adapter in `server/services/aiService.js` (`AI_PROVIDERS` in `server/config/aiConfig.js`). You can configure keys **directly in the frontend UI** (via the **API Keys** modal) or via server `.env` variables:

| Provider | Environment Configuration | Default Model |
| :--- | :--- | :--- |
| **Google Gemini** *(Default)* | `AI_PROVIDER=gemini`<br>`AI_API_KEY=your_key` | `gemini-3.1-flash-lite` |
| **Groq Cloud** | `AI_PROVIDER=groq`<br>`AI_API_KEY=your_key` | `llama-3.3-70b-versatile` |
| **Anthropic** | `AI_PROVIDER=anthropic`<br>`AI_API_KEY=your_key` | `claude-3-5-sonnet-20241022` |
| **OpenAI** | `AI_PROVIDER=openai`<br>`AI_API_KEY=your_key` | `gpt-4o-mini` |
| **OpenRouter** | `AI_PROVIDER=openrouter`<br>`AI_API_KEY=your_key` | `openai/gpt-4o-mini` |
| **DeepSeek** | `AI_PROVIDER=deepseek`<br>`AI_API_KEY=your_key` | `deepseek-chat` |
| **Mistral** | `AI_PROVIDER=mistral`<br>`AI_API_KEY=your_key` | `mistral-small-latest` |
| **Ollama (Local)** | `AI_PROVIDER=ollama`<br>`AI_BASE_URL=http://localhost:11434/v1/chat/completions` | `codellama` |
| **Custom (OpenAI-Compatible)** | `AI_PROVIDER=custom`<br>`AI_BASE_URL=https://...`<br>`AI_API_KEY=your_key` | `default` |

> **Server-side fallback variables:** You can also pass comma-separated keys in `AI_API_KEY` / `AI_API_KEYS` or set secondary provider variables (`GEMINI_API_KEY`, `GROQ_API_KEY`, `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `MISTRAL_API_KEY`) in `.env` when no client keys are supplied.

---

## 🌐 API Reference

All API responses follow a uniform contract:

**Success Response (`200 OK` / `201 Created`):**
```json
{
  "success": true,
  "message": "Code converted successfully",
  "data": {
    "sourceLanguage": "python",
    "targetLanguage": "javascript",
    "convertedCode": "console.log('Hello, World!');",
    "explanation": "...",
    "warnings": [],
    "assumptions": []
  }
}
```

**Key Endpoints:**
- `GET  /api/v1/health` — System status, database health, uptime, and AI provider status
- `GET  /api/v1/languages` — Matrix of supported languages, capabilities, and Monaco IDs
- `POST /api/v1/conversions` — Core translation endpoint (supports guest/authenticated modes and optional `apiKeys` fallback chain array; returns `502` `ALL_API_KEYS_FAILED` if all supplied keys fail)
- `GET  /api/v1/conversions` — Paginated history of conversions with search and filter
- `DELETE /api/v1/conversions/:id` — Delete a conversion record
- `POST /api/v1/projects` — Save code conversions to permanent projects library
- `GET  /api/v1/projects` — List saved projects
- `PUT  /api/v1/projects/:id` — Update project details or tags
- `DELETE /api/v1/projects/:id` — Remove saved project

---

## 🛡️ Security & Reliability

1. **Strict Code Sandboxing**: Input and converted code are treated strictly as data strings. No `eval()`, no shell script execution, and no uncontained dynamic execution occurs.
2. **Multi-Key Failover & Backoff Resilience**: Sequential failover across user-configured or server-configured API keys, plus up to 3 automatic retry attempts with incremental backoff delays when running in single-key Gemini mode (`503`/`429` surges).
3. **HTTP-Only JWT Authentication**: Tokens stored in secure HttpOnly cookies protected against XSS.
4. **Rate Limiting**: Defends endpoints against spamming and denial of service.
5. **Heuristic Syntax & Complexity Parity Verification**: Analyzes target outputs for balanced brackets/delimiters and verifies time/space complexity parity via static structural checks plus AI semantic auditing (with automatic repair passes on drift).

---

## 📄 License
MIT License. Built as an advanced production-ready MERN application showcase.
