import { Badge } from "@/components/ui/Badge";
import { USER_STATUS } from "@/lib/utils";
import type { UserStatus } from "@/types/user.types";

export function UserStatusBadge({ status }: { status: UserStatus }) {
    const cfg = USER_STATUS[status];
    return (
        <Badge variant={cfg.variant} dot>
            {cfg.label}
        </Badge>
    );
}