# 📬 Dakiya

**Dakiya** is a real-time collaboration and communication platform engineered with a **local-first architecture** and a high-performance **Fastify 5 & NATS JetStream** backend. It delivers low-latency messaging, offline-first synchronization via **Hybrid Logical Clocks (HLC)**, granular group governance, and a Bring-Your-Own-Storage (BYOS) backup model.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE.md)
[![Security Policy](https://img.shields.io/badge/Security-Policy-brightgreen.svg)](SECURITY.md)
![Node.js](https://img.shields.io/badge/Node.js-%3E%3D26-339933?logo=nodedotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react)
![Fastify](https://img.shields.io/badge/Fastify-5.x-Black?logo=fastify)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript)
![NATS](https://img.shields.io/badge/NATS-JetStream-27AE60)

---

## 📦 Workspaces

Dakiya is organized as an npm workspaces monorepo. See each workspace's documentation for architecture details, environment variables, and local commands:

| Workspace | Package Name | Description | Documentation |
| :--- | :--- | :--- | :--- |
| `client/` | `dakiya-client` | React 19 SPA with SCSS Modules, Web Workers, and local-first SQLite | [client/README.md](client/README.md) |
| `server/` | `dakiya-server` | Fastify 5 API & WebSocket server with PostgreSQL, NATS KV, and Worker Threads | [server/README.md](server/README.md) |
| `packages/schemas/` | `@dakiya/schemas` | AOT-compiled TypeBox schemas, validators, and shared entity/API types | [packages/schemas/README.md](packages/schemas/README.md) |
| `packages/utils/` | `@dakiya/utils` | Minimal-dependency data structures, HLC, type guards, and chrono/error utilities | [packages/utils/README.md](packages/utils/README.md) |

---

## 🏗️ Architecture & Core Philosophy

Dakiya is designed around **Consistency**, **Partition Tolerance**, and **Low Latency**:

* **Local-First & BYOS:** The client treats local SQLite (`op-sqlite` / `sqlite-wasm`) as its primary read/write store for instant UI responsiveness, syncing deltas with PostgreSQL via **Hybrid Logical Clocks (HLC)**.
* **NATS JetStream & KV Backbone:** Uses NATS KV for distributed caching, session storage, and token-bucket rate limiting (`Throttler`), alongside JetStream for event-driven delivery.
* **AOT Schema Validation (`@dakiya/schemas`):** Compiles TypeBox schemas Ahead-of-Time into standalone validators and serializers so client and server share strict runtime contracts with minimal overhead.
* **Custom `esbuild` Orchestration:** Both `client/client.js` and `server/server.js` are custom, minimal-dependency build and dev runners powered directly by `esbuild`.
* **Off-Main-Thread Processing:** Uses a custom Node.js Worker Thread pool (`Thread` / `ThreadStack`) on the backend and Web Workers on the frontend to keep event loops responsive.

---

## ✨ Features

### 💬 Messaging & Collaboration
* **Conversation Types:** Direct, Group, Channel, System, and Self conversations.
* **Rich Content:** Text, images, audio, video, documents, contacts (vCard), locations, interactive polls, and calendar events.
* **Message Lifecycle:** Versioned message chains (`root_id` + `version`), replies, forwarding, emoji reactions, pinning, and localized vs. global deletions (`message_exclusions` and tombstone chains).
* **Group Governance:** Role-based access control (`owner`, `admin`, `member`) with automated ownership transfer and tombstone immutability enforced directly via PostgreSQL triggers.
* **Media & Calls (Planned/In Progress):** Duplex WebRTC audio/video calling, screen sharing, and call recording.

### 🔐 Identity, Privacy & Controls
* **Authentication:** Email/username/mobile + scrypt-hashed password login, JWT (`jws`) session tokens backed by NATS KV, and device registration/revocation.
* **Privacy & Settings:** Granular visibility (`everyone` / `contacts` / `nobody`) for email, profile picture, DOB, bio, and last seen; 2FA (SMS, email, TOTP) and BYOS backup preferences.

---

## 🛠️ Technology Stack

| Layer | Technology | Primary Role |
| :--- | :--- | :--- |
| **Frontend** | React 19, React Router 7, SCSS / SCSS Modules | SPA framework, routing, and modular styling (`sass` + custom `esbuild` plugin). |
| **Backend** | Node.js `>=26`, Fastify 5, `ws` | High-throughput HTTP/1.1, HTTP/2, and WebSocket server. |
| **Message Broker & Cache** | NATS JetStream & NATS KV | Distributed caching, session store, token-bucket rate limiting, and messaging. |
| **Cloud Database** | PostgreSQL (`postgres`) | Remote source of truth with PL/pgSQL triggers and HLC sync indexes. |
| **Local Database** | `@op-engineering/op-sqlite`, `@sqlite.org/sqlite-wasm` | Local-first client persistence. |
| **Validation** | TypeBox (`@dakiya/schemas`) | AOT-compiled validation, serialization, and OpenAPI/Swagger schema generation. |
| **Testing** | `node:test`, `node:assert/strict`, Happy DOM, React Testing Library | Built-in Node 26 test runner, V8 coverage (`lcov`), and lightweight React component testing. |
| **Tooling** | TypeScript 7, `esbuild`, Biome, `tsx` | Type checking, custom bundling, formatting/linting, and script execution. |

---

## 📂 Repository Structure

```text
Dakiya/
├── client/                 # React 19 SPA (see client/README.md)
├── server/                 # Fastify 5 Backend API (see server/README.md)
├── packages/
│   ├── schemas/            # @dakiya/schemas (see packages/schemas/README.md)
│   └── utils/              # @dakiya/utils (see packages/utils/README.md)
├── docs/                   # Database design, architecture specs, SSL cert guide, static JSON data
├── biome.json              # Unified monorepo linter and formatter rules
├── codebook.toml           # Spellchecker dictionary
└── package.json            # Root workspace scripts and hoisted dependencies
```

---

## 📜 Root Workspace Scripts

Run these commands from the repository root:

| Script | Description |
| :--- | :--- |
| `npm start` | Concurrently starts both the `server` and `client` development servers. |
| `npm run build` | Runs development builds for both `server` and `client`. |
| `npm run build:prod` | Runs production builds for `server` and `client`. |
| `npm run packages:build` | Builds `@dakiya/utils` and AOT-compiles `@dakiya/schemas`. |
| `npm run lint` | Runs Biome checks across `server/src` and `client/src`. |
| `npm test` | Runs unit and integration tests across all four workspaces (`utils`, `schemas`, `server`, `client`). |
| `npm run coverage` | Runs tests with Node 26 V8 coverage across all workspaces and emits `coverage/lcov.info` reports. |
| `npm run reinstall` | Clean reinstall: wipes `node_modules` & lockfile, installs dependencies, audits, and builds packages. |
| `npm run update` | Updates external dependencies via `npm-check-updates` (excluding `@dakiya/*`) and runs `reinstall`. |

Scoped scripts are also available for each workspace (`client:start`, `client:build`, `client:lint`, `client:test`, `client:coverage`, `server:start`, `server:start:process`, `server:build`, `server:build:prod`, `server:lint`, `server:test`, `server:coverage`, `utils:build`, `utils:test`, `utils:coverage`, `schemas:build`, `schemas:test`, `schemas:coverage`).

---

## ⚙️ Getting Started

### Prerequisites
* **Node.js** `>=26` (enforced via `engine-strict`)
* **PostgreSQL** (running instance)
* **NATS Server** with JetStream enabled

### Setup & Run
```bash
# 1. Clone the repository
git clone [https://github.com/pawankr101/Dakiya.git](https://github.com/pawankr101/Dakiya.git)
cd Dakiya

# 2. Install dependencies and build workspace packages
npm install
npm run packages:build

# 3. Configure server environment variables (see server/README.md)

# 4. Start both client and server in development mode
npm start
```

> On first startup, the server connects to PostgreSQL and initializes required databases, enums, tables, indexes, and PL/pgSQL triggers.

---

## 🛡️ Security & License

* **Security:** Do not report vulnerabilities via public issues. Follow the instructions in [SECURITY.md](SECURITY.md).
* **License:** Licensed under the [MIT License](LICENSE.md).
