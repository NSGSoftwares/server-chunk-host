import { redirect } from "next/navigation";

export default function AccessControlIndex() {
    redirect("/access-control/privileges");
}