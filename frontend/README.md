# Frontend

The CloudPanel web application is a Next.js App Router project. For the complete repository architecture, environment setup, Docker commands, migrations, realtime behavior, and troubleshooting, see the [root README](../README.md).

## Local development

The recommended way to run the full application is from the repository root with Docker Compose:

```powershell
Copy-Item .env.example .env   # run from the repository root, once
.\start.ps1
```

To run only the frontend outside Docker, install Node.js 20 or newer, start the backend separately, then run:

```powershell
npm ci
npm run dev
```

Set `NEXT_PUBLIC_API_URL` in the environment to the Django API base URL before starting Next.js. The local development server listens on port 3000 by default.

## Available scripts

```text
npm run dev    Start Next.js with Turbopack
npm run build  Create the production build
npm run start  Serve a previously built application
npm run lint   Run ESLint
```
