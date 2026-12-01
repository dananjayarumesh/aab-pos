# vue-project

## Local development (Docker)

Requires Docker. The app talks to the AAB POS API (`../aab-pos-api`, http://localhost:8092/v1 by default; see `.env.example`).

```bash
cp .env.example .env
make start        # Vite dev server with hot reload at http://localhost:5173
```

Or open the folder in VS Code and choose **Reopen in Container** (`.devcontainer/`), then run `npm run dev`.

The container keeps its own `node_modules` in a Docker volume, so run npm through it (`make install`, `make bash`) rather than on the host.

| Target | What it does |
| --- | --- |
| `make start` / `stop` / `down` / `logs` / `bash` | Manage the dev container |
| `make install` | `npm install` in the container |
| `make test` | Unit tests (Vitest), single run |
| `make lint` / `make type-check` / `make format` | Code quality |
| `make build` | Production build into `dist/` |
| `make image API_URL=https://api.example.com/v1` | Production image (nginx on port 8080; the API URL is baked in at build time) |
| `make preview` | Build the image and serve it at http://localhost:8080 |

Port 5173 is fixed (`strictPort`): the API allows this origin for CORS and uses it in email links.

This template should help get you started developing with Vue 3 in Vite.

## Recommended IDE Setup

[VS Code](https://code.visualstudio.com/) + [Vue (Official)](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Recommended Browser Setup

- Chromium-based browsers (Chrome, Edge, Brave, etc.):
  - [Vue.js devtools](https://chromewebstore.google.com/detail/vuejs-devtools/nhdogjmejiglipccpnnnanhbledajbpd)
  - [Turn on Custom Object Formatter in Chrome DevTools](http://bit.ly/object-formatters)
- Firefox:
  - [Vue.js devtools](https://addons.mozilla.org/en-US/firefox/addon/vue-js-devtools/)
  - [Turn on Custom Object Formatter in Firefox DevTools](https://fxdx.dev/firefox-devtools-custom-object-formatters/)

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Run Unit Tests with [Vitest](https://vitest.dev/)

```sh
npm run test:unit
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```
