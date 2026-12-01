export type SubscriptionStatus =
  | "ACTIVE"
  | "EXPIRED"
  | "SUSPENDED"
  | "CANCELLED";

export interface Subscription {
  id:               string;
  user:             string;
  user_name:        string | null;
  user_email:       string | null;
  plan_name:        string;
  status:           SubscriptionStatus;
  valid_from:       string;
  valid_until:      string;
  price:            number | string;
  currency:         string;
  auto_renew:       boolean;
  renewed_at:       string | null;
  created_at:       string;
  updated_at:       string;
  days_remaining:   number;
  is_expiring_soon: boolean;
}

export interface RenewPayload {
  extend_days: number;
}