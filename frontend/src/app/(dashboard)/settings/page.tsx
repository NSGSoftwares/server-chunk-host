//(dashboard)/settings/page.tsx
import { redirect } from "next/navigation";
import { ROUTES } from "@/lib/routes";

export default function SettingsIndexPage() {
    redirect(ROUTES.SETTINGS.PRICING);
}