# Quality & Security Rules — 3D Anatomy Viewer (`main`)

Scope: client-side React 19, TypeScript, Vite, Three.js (`BatchedMesh` / `InstancedMesh` / `three-mesh-bvh`), and `localStorage` only. Defer server/DB/auth/RLS rules until a backend is reintroduced.

## TypeScript & Code Quality
- Avoid `any`; catch errors as `unknown` and narrow safely before reading properties.
- Keep zero leftover `console.log` calls and remove unused components/utilities promptly.
- Guard async imports and fetches with `.catch()`, cancellation flags (`active` / `AbortController`), and explicit loading, empty, error, and retry UI states.
- Run `npm run check` (`tsc --noEmit` + anatomy/physio tests) and `npm run build` before committing.

## Three.js & Mobile Performance
- Never call React `setState` inside the `requestAnimationFrame` loop; drive callout lines and optional pooled labels via direct DOM refs and throttled updates.
- Preserve `THREE.BatchedMesh` / `THREE.InstancedMesh` draw-call batching and progressive `three-mesh-bvh` raycasting.
- Keep `devicePixelRatio` capped at `<= 2` on init, resize, and WebGL context restore.
- Keep WebGL init error handling, `webglcontextlost` / `webglcontextrestored` listeners, and proper geometry/material/decoder disposal intact.

## Client Storage & Hygiene
- Treat `localStorage` payloads as untrusted: validate parsed shapes, cap card/field/tag sizes, and surface UI feedback whenever writes fail (`QuotaExceededError` or restricted storage).
- Never use `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function`.
- Never commit `.env` files, secrets, API keys, or build artifacts (`dist/`).
