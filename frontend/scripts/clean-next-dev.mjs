import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

// Docker keeps /app/.next in a persistent volume across container restarts.
// Remove generated Next.js output before dev startup so the server never serves
// route or chunk manifests left behind by a different process/source snapshot.
const nextDir = resolve(process.cwd(), ".next");
mkdirSync(nextDir, { recursive: true });

// In Docker, .next can be a volume mount point. Removing the directory itself
// fails with EBUSY, so remove only its children and keep the mount intact.
for (const entry of readdirSync(nextDir)) {
    rmSync(join(nextDir, entry), { recursive: true, force: true });
}
