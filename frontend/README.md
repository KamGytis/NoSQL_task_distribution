# Issue Tracker: frontend

React 19, TypeScript and Vite. How to run the whole application, the demo accounts and the test commands are in the [main README](../README.md).

```bash
npm install
npm run dev
```

The app runs on `http://localhost:5173`. `vite.config.ts` passes `/api`, including the live board WebSocket, on to the backend at `http://localhost:8080`.

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Component and hook tests (Vitest) |
| `npm run lint` | ESLint |
| `npm run build` | Type check and production build into `dist/` |
| `npm run e2e` | Browser tests (Playwright), needs the backend running |
