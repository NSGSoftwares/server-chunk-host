export const qk = {
  auth:      ["auth", "me"] as const,
  privileges:["auth", "privileges"] as const,

  users:     (params?: object) => ["users",  params] as const,
  user:      (id: string)      => ["user", id] as const,

  employees: (params?: object) => ["employees", params] as const,
  employee:  (id: string)      => ["employee", id] as const,

  partners:  (params?: object) => ["partners",  params] as const,
  partner:   (id: string)      => ["partner", id] as const,

  resellers: (params?: object) => ["resellers", params] as const,
  reseller:  (id: string)      => ["reseller", id] as const,

  privilegeCatalog: ["privileges", "catalog"] as const,

  subscriptions: (params?: object) => ["subscriptions", params] as const,
  subscription:  (id: string)      => ["subscription", id] as const,

  userPrivileges: (params?: object) => ["userPrivileges", params] as const,

  commands: (params?: object) => ["commands", params] as const,
  command:  (id: string)      => ["command", id] as const,

  metricsCurrent:              ["metrics", "current"] as const,
  metricsHistory: (period: string) => ["metrics", "history", period] as const,

  alerts:   (params?: object) => ["alerts", params] as const,
  audit:    (params?: object) => ["audit", params] as const,
} as const;