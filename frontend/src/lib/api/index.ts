export { api, getErrorMessage } from "./client";
export type { PaginatedResponse, ApiError } from "./client";

export { authService }               from "./authService";
export { userService }               from "./userService";
export {
    employeeService, partnerService,
    resellerService, privilegeCatalogService,
} from "./rbacService";
export { subscriptionService }       from "./subscriptionService";
export { privilegeService }          from "./privilegeService";
export { commandService }            from "./commandService";
export { monitoringService }         from "./monitoringService";
export { cloudDashboardService }     from "./cloudDashboardService";
export type { CloudDashboardData }   from "./cloudDashboardService";
export { alertService }              from "./alertService";
export { auditService }              from "./auditService";
export type { AuditLog }             from "./auditService";

// ─── NEW BATCH 4 EXPORTS ────────────────────────────────────────

export { reportService }             from "./reportService";
export type { Report, ReportType, ReportStatus } from "./reportService";

export { settingsService }           from "./settingsService";
export type { 
    PricingTier, PricingConfig, RentalSettings, WhatsappSettings,
    WhatsAppTemplateItem, VariableSuggestionItem, PresetLabelItem,
    SmtpSettings, SecuritySettings, AlertThresholds, DatabaseSettings,
    LocalBackupFormat, PaymentConfig, PaymentMethodConfig,
    UserImportTemplateFormat, UserImportField, UserImportMapping,
    UserImportPreview, UserImportResult,
} from "./settingsService";

export { ticketService }             from "./ticketService";
export type { Ticket, TicketMessage, TicketStatus, TicketPriority } from "./ticketService";

export { noticeService }             from "./noticeService";
export { billingService } from "./billingService";
export type { Notice }               from "./noticeService";


//Privilege Group update
export * from "./privilegeGroupService";
export { privilegeGroupService } from "./privilegeGroupService";
