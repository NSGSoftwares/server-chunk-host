"use client";

import { useEffect, useState } from "react";
import { Save, Send, Plus, Trash2, Pencil, ChevronDown, ChevronUp, Info } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Select } from "@/components/ui/Select";
import { Modal } from "@/components/ui/Modal";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { SettingsNav } from "@/components/settings/SettingsNav";
import {
    settingsService,
    type WhatsappSettings,
    type WhatsAppTemplateItem,
    type VariableSuggestionItem,
    type PresetLabelItem,
} from "@/lib/api";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";

export const dynamic = "force-dynamic";

type TestKind = "message" | "otp";

const CATEGORY_OPTIONS: { value: WhatsAppTemplateItem["category"]; label: string }[] = [
    { value: "AUTHENTICATION", label: "Authentication" },
    { value: "UTILITY", label: "Utility" },
    { value: "MARKETING", label: "Marketing" },
];

const LANGUAGE_OPTIONS = [
    { value: "en", label: "English (en)" },
    { value: "en_US", label: "English US (en_US)" },
    { value: "hi", label: "Hindi (hi)" },
    { value: "ta", label: "Tamil (ta)" },
    { value: "te", label: "Telugu (te)" },
    { value: "kn", label: "Kannada (kn)" },
    { value: "ml", label: "Malayalam (ml)" },
    { value: "mr", label: "Marathi (mr)" },
    { value: "bn", label: "Bengali (bn)" },
    { value: "gu", label: "Gujarati (gu)" },
    { value: "pa", label: "Punjabi (pa)" },
    { value: "ar", label: "Arabic (ar)" },
    { value: "fr", label: "French (fr)" },
    { value: "de", label: "German (de)" },
    { value: "es", label: "Spanish (es)" },
    { value: "pt_BR", label: "Portuguese BR (pt_BR)" },
];

const CATEGORY_BADGE: Record<WhatsAppTemplateItem["category"], string> = {
    AUTHENTICATION: "bg-purple-500/15 text-purple-600 border-purple-500/30",
    UTILITY: "bg-blue-500/15 text-blue-600 border-blue-500/30",
    MARKETING: "bg-orange-500/15 text-orange-600 border-orange-500/30",
};

const errorText = (err: unknown, fallback: string): string => {
    const e = err as { response?: { data?: { message?: string } }; message?: string };
    return e?.response?.data?.message || e?.message || fallback;
};

function nanoid() {
    return Math.random().toString(36).slice(2, 10);
}

/* ------------------------------------------------------------------ */
/*  Template Modal                                                      */
/* ------------------------------------------------------------------ */
interface TemplateModalProps {
    initial?: WhatsAppTemplateItem | null;
    presetLabels: PresetLabelItem[];
    variableSuggestions: Record<string, VariableSuggestionItem[]>;
    onSave: (item: WhatsAppTemplateItem) => void;
    onClose: () => void;
}

function TemplateModal({ initial, presetLabels, variableSuggestions, onSave, onClose }: TemplateModalProps) {
    const [name, setName] = useState(initial?.name ?? "");
    const [language, setLanguage] = useState(initial?.language ?? "en");
    const [category, setCategory] = useState<WhatsAppTemplateItem["category"]>(initial?.category ?? "UTILITY");
    const [label, setLabel] = useState(initial?.label ?? "");
    const [description, setDescription] = useState(initial?.description ?? "");

    const suggestions: VariableSuggestionItem[] = label ? (variableSuggestions[label] ?? []) : [];

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim()) { toast.error("Template name is required."); return; }
        if (!label) { toast.error("Please select a system condition label."); return; }
        onSave({
            id: initial?.id ?? nanoid(),
            name: name.trim(),
            language,
            category,
            label,
            description: description.trim() || undefined,
            is_active: initial?.is_active ?? true,
        });
    };

    const selectedLabelTitle = presetLabels.find((l) => l.label === label)?.title ?? "";

    return (
        <Modal
            open
            onClose={onClose}
            title={initial ? "Edit Template" : "Add WhatsApp Template"}
            description="Link a WhatsApp-approved template to a system condition."
            size="lg"
            footer={
                <>
                    <Button type="button" variant="outline" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" form="whatsapp-template-form" icon={<Save className="h-3.5 w-3.5" />}>
                        {initial ? "Update Template" : "Add Template"}
                    </Button>
                </>
            }
        >
            <form id="whatsapp-template-form" onSubmit={handleSubmit} className="space-y-4">
                {/* Template Name */}
                <Input
                    label="Template Name"
                    placeholder="e.g. expiry_reminder_v1"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    hint="Must match the template name exactly as approved on the WhatsApp gateway portal."
                />

                {/* Language & Category */}
                <div className="grid gap-4 sm:grid-cols-2">
                    <Select
                        label="Template Language"
                        options={LANGUAGE_OPTIONS}
                        value={language}
                        onChange={(e) => setLanguage(e.target.value)}
                    />
                    <Select
                        label="Template Category"
                        options={CATEGORY_OPTIONS}
                        value={category}
                        onChange={(e) => setCategory(e.target.value as WhatsAppTemplateItem["category"])}
                    />
                </div>

                {/* System Condition Label */}
                <Select
                    label="System Condition Label"
                    placeholder="— Select condition —"
                    options={presetLabels.map((pl) => ({ value: pl.label, label: pl.title }))}
                    value={label}
                    onChange={(e) => setLabel(e.target.value)}
                    required
                    hint="The system automatically sends this template when this condition is triggered."
                />

                {/* Optional description */}
                <Input
                    label="Internal Description (optional)"
                    placeholder="e.g. Expiry reminder for Indian users (Hindi)"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                />

                {/* Variable Suggestions Panel */}
                {suggestions.length > 0 && (
                    <div className="rounded-xl border border-blue-500/30 bg-blue-500/5 p-3.5 space-y-2">
                        <div className="flex items-center gap-1.5 text-blue-600 text-xs font-semibold">
                            <Info className="h-3.5 w-3.5 shrink-0" />
                            Parameter Variables for <span className="font-bold">{selectedLabelTitle}</span>
                        </div>
                        <p className="text-xs text-[var(--color-muted-foreground)] leading-relaxed">
                            Use these variable placeholders when configuring the body of this template on your
                            WhatsApp gateway portal (e.g. WaBstack / Meta Business Manager).
                        </p>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs border-separate border-spacing-0">
                                <thead>
                                    <tr>
                                        <th className="text-left pb-1 pr-3 text-[var(--color-muted-foreground)] font-medium">Param</th>
                                        <th className="text-left pb-1 pr-3 text-[var(--color-muted-foreground)] font-medium">Variable</th>
                                        <th className="text-left pb-1 pr-3 text-[var(--color-muted-foreground)] font-medium">Description</th>
                                        <th className="text-left pb-1 text-[var(--color-muted-foreground)] font-medium">Example</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {suggestions.map((s) => (
                                        <tr key={s.param} className="border-t border-blue-500/10">
                                            <td className="py-1 pr-3">
                                                <code className="rounded bg-blue-500/10 px-1 py-0.5 font-mono text-blue-700">{s.param}</code>
                                            </td>
                                            <td className="py-1 pr-3">
                                                <code className="rounded bg-[var(--color-muted)]/30 px-1 py-0.5 font-mono text-[var(--color-foreground)]">{s.variable}</code>
                                            </td>
                                            <td className="py-1 pr-3 text-[var(--color-muted-foreground)]">{s.description}</td>
                                            <td className="py-1 text-[var(--color-muted-foreground)] italic">{s.example}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </form>
        </Modal>
    );
}

/* ------------------------------------------------------------------ */
/*  Template Row                                                        */
/* ------------------------------------------------------------------ */
interface TemplateRowProps {
    item: WhatsAppTemplateItem;
    labelTitle: string;
    variableSuggestions: VariableSuggestionItem[];
    onEdit: () => void;
    onDelete: () => void;
}

function TemplateRow({ item, labelTitle, variableSuggestions, onEdit, onDelete }: TemplateRowProps) {
    const [expanded, setExpanded] = useState(false);
    return (
        <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-background)] overflow-hidden">
            <div className="flex items-center gap-3 px-4 py-3">
                {/* Category badge */}
                <span className={`shrink-0 rounded border px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${CATEGORY_BADGE[item.category]}`}>
                    {item.category}
                </span>

                {/* Info */}
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-[var(--color-foreground)] truncate">{item.name}</p>
                    <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                        <span className="text-xs text-[var(--color-muted-foreground)]">{item.language}</span>
                        <span className="text-[var(--color-border)]">·</span>
                        <span className="text-xs rounded bg-[var(--color-muted)]/30 px-1.5 py-0.5 text-[var(--color-foreground)] font-mono">{item.label}</span>
                        <span className="text-[var(--color-border)]">·</span>
                        <span className="text-xs text-[var(--color-muted-foreground)]">{labelTitle}</span>
                    </div>
                    {item.description && (
                        <p className="text-xs text-[var(--color-muted-foreground)] mt-0.5 truncate">{item.description}</p>
                    )}
                </div>

                {/* Actions */}
                <div className="flex items-center gap-1 shrink-0">
                    {variableSuggestions.length > 0 && (
                        <button
                            type="button"
                            onClick={() => setExpanded((p) => !p)}
                            className="rounded-md p-1.5 text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]/30 transition-colors"
                            title="View parameter variables"
                        >
                            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onEdit}
                        className="rounded-md p-1.5 text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]/30 transition-colors"
                        title="Edit template"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={onDelete}
                        className="rounded-md p-1.5 text-red-500 hover:bg-red-500/10 transition-colors"
                        title="Remove template"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            </div>

            {/* Expanded variable suggestions */}
            {expanded && variableSuggestions.length > 0 && (
                <div className="border-t border-[var(--color-border)] bg-blue-500/5 px-4 py-3 space-y-1.5">
                    <p className="text-xs font-semibold text-blue-600 flex items-center gap-1">
                        <Info className="h-3 w-3" /> Body variable reference for this template
                    </p>
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs border-separate border-spacing-0">
                            <thead>
                                <tr>
                                    <th className="text-left pb-1 pr-3 text-[var(--color-muted-foreground)] font-medium">Param</th>
                                    <th className="text-left pb-1 pr-3 text-[var(--color-muted-foreground)] font-medium">Variable</th>
                                    <th className="text-left pb-1 pr-3 text-[var(--color-muted-foreground)] font-medium">Description</th>
                                    <th className="text-left pb-1 text-[var(--color-muted-foreground)] font-medium">Example</th>
                                </tr>
                            </thead>
                            <tbody>
                                {variableSuggestions.map((s) => (
                                    <tr key={s.param}>
                                        <td className="py-1 pr-3">
                                            <code className="rounded bg-blue-500/10 px-1 py-0.5 font-mono text-blue-700">{s.param}</code>
                                        </td>
                                        <td className="py-1 pr-3">
                                            <code className="rounded bg-[var(--color-muted)]/30 px-1 py-0.5 font-mono text-[var(--color-foreground)]">{s.variable}</code>
                                        </td>
                                        <td className="py-1 pr-3 text-[var(--color-muted-foreground)]">{s.description}</td>
                                        <td className="py-1 text-[var(--color-muted-foreground)] italic">{s.example}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                           */
/* ------------------------------------------------------------------ */
export default function WhatsappSettingsPage() {
    const [form, setForm] = useState<WhatsappSettings>({
        api_url: "",
        api_token: "",
        api_token_configured: false,
        clear_api_token: false,
        vendor_uid: "",
        phone_number_id: "",
        otp_template_name: "",
        otp_template_language: "en",
        otp_template_category: "AUTHENTICATION",
        notification_template_name: "",
        notification_template_language: "en",
        is_enabled: false,
        templates: [],
        variable_suggestions: {},
        preset_labels: [],
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [dirty, setDirty] = useState(false);

    // Template manager state
    const [modalOpen, setModalOpen] = useState(false);
    const [editTarget, setEditTarget] = useState<WhatsAppTemplateItem | null>(null);

    // Test panel
    const [testKind, setTestKind] = useState<TestKind>("message");
    const [testPhone, setTestPhone] = useState("");
    const [testMessage, setTestMessage] = useState("");
    const [testing, setTesting] = useState(false);
    const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

    useEffect(() => {
        settingsService.getWhatsapp()
            .then((data) => {
                setForm({ templates: [], variable_suggestions: {}, preset_labels: [], ...data });
                setDirty(false);
            })
            .catch(() => toast.error("Failed to load WhatsApp settings"))
            .finally(() => setLoading(false));
    }, []);

    const set = <K extends keyof WhatsappSettings>(k: K, v: WhatsappSettings[K]) => {
        setForm((p) => ({ ...p, [k]: v }));
        setDirty(true);
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const saved = await settingsService.saveWhatsapp(form);
            setForm({ templates: [], variable_suggestions: {}, preset_labels: [], ...saved, clear_api_token: false });
            setDirty(false);
            toast.success("WhatsApp settings saved.");
        } catch (err) {
            toast.error(errorText(err, "Failed to save WhatsApp settings."));
        } finally {
            setSaving(false);
        }
    };

    /* Template CRUD -------------------------------------------------- */
    const handleSaveTemplate = (item: WhatsAppTemplateItem) => {
        setForm((prev) => {
            const existing = prev.templates ?? [];
            const idx = existing.findIndex((t) => t.id === item.id);
            const updated = idx >= 0
                ? existing.map((t, i) => (i === idx ? item : t))
                : [...existing, item];
            return { ...prev, templates: updated };
        });
        setDirty(true);
        setModalOpen(false);
        setEditTarget(null);
        toast.success(editTarget ? "Template updated." : "Template added.");
    };

    const handleDeleteTemplate = (id: string) => {
        setForm((prev) => ({
            ...prev,
            templates: (prev.templates ?? []).filter((t) => t.id !== id),
        }));
        setDirty(true);
    };

    const openAdd = () => { setEditTarget(null); setModalOpen(true); };
    const openEdit = (item: WhatsAppTemplateItem) => { setEditTarget(item); setModalOpen(true); };

    /* Test panel ----------------------------------------------------- */
    const configured = Boolean(form.api_url && form.vendor_uid && form.api_token_configured);
    const canTest = !loading && configured && !dirty;

    const handleTest = async (e: React.FormEvent) => {
        e.preventDefault();
        const phone = testPhone.replace(/[\s\-()+]/g, "");
        if (!/^\d{8,15}$/.test(phone)) {
            setResult({ ok: false, text: "Enter the number with country code, digits only (for example 919876543210)." });
            return;
        }
        setTesting(true);
        setResult(null);
        try {
            const res = await settingsService.testWhatsapp({
                phone,
                type: testKind,
                message: testKind === "message" ? testMessage.trim() || undefined : undefined,
            });
            setResult({ ok: true, text: res.message });
            toast.success(testKind === "otp" ? "Test OTP sent." : "Test message sent.");
        } catch (err) {
            setResult({ ok: false, text: errorText(err, "The test could not be sent.") });
        } finally {
            setTesting(false);
        }
    };

    const kindButton = (kind: TestKind, label: string) => (
        <button
            type="button"
            aria-pressed={testKind === kind}
            onClick={() => { setTestKind(kind); setResult(null); }}
            className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors ${testKind === kind
                ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-foreground)]"
                : "border-[var(--color-border)] text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]/20"
                }`}
        >
            {label}
        </button>
    );

    const templates = form.templates ?? [];
    const presetLabels = form.preset_labels ?? [];
    const variableSuggestions = form.variable_suggestions ?? {};

    return (
        <PageGuard privilege={Privilege.MANAGE_WHATSAPP_SETTINGS}>
            <div className="space-y-5 max-w-5xl px-2 sm:px-0 pb-10">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)]">Settings</h2>
                    <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">WhatsApp integration for user notifications</p>
                </div>

                <SettingsNav />

                <form onSubmit={handleFormSubmit} className="space-y-5 dashboard-sticky-form">
                    {/* ── Gateway Configuration ──────────────────────────── */}
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">WhatsApp Gateway Configuration</CardTitle>
                            <CardDescription>
                                Configure the gateway credentials once. These settings are shared across all templates and
                                notification conditions.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {loading ? (
                                <p className="text-sm text-[var(--color-muted-foreground)] py-8 text-center animate-pulse">Loading…</p>
                            ) : (
                                <>
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Input
                                            label="API Base URL"
                                            type="url"
                                            placeholder="https://wabstack.in/api"
                                            value={form.api_url}
                                            onChange={(e) => set("api_url", e.target.value)}
                                            required={form.is_enabled}
                                        />
                                        <Input
                                            label="Vendor UID"
                                            placeholder="Gateway vendor UID"
                                            value={form.vendor_uid}
                                            onChange={(e) => set("vendor_uid", e.target.value)}
                                            required={form.is_enabled}
                                        />
                                    </div>

                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <Input
                                            label="API Token"
                                            type="password"
                                            autoComplete="new-password"
                                            placeholder={form.api_token_configured ? "Leave blank to keep the saved token" : "Enter gateway API token"}
                                            value={form.api_token}
                                            onChange={(e) => set("api_token", e.target.value)}
                                        />
                                        <Input
                                            label="Phone Number ID (optional)"
                                            placeholder="Leave blank to use the gateway default"
                                            value={form.phone_number_id ?? ""}
                                            onChange={(e) => set("phone_number_id", e.target.value)}
                                        />
                                    </div>

                                    {form.api_token_configured && (
                                        <label className="flex items-center gap-2 text-sm text-[var(--color-muted-foreground)]">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(form.clear_api_token)}
                                                onChange={(e) => set("clear_api_token", e.target.checked)}
                                                className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                            />
                                            Clear the saved API token
                                        </label>
                                    )}

                                    <label className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)]/20 transition-colors cursor-pointer">
                                        <div>
                                            <p className="text-sm font-medium text-[var(--color-foreground)]">Enable WhatsApp Notifications</p>
                                            <p className="text-xs text-[var(--color-muted-foreground)]">Send account registration, password reset, and expiry alerts via WhatsApp</p>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={form.is_enabled}
                                            onChange={(e) => set("is_enabled", e.target.checked)}
                                            className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                        />
                                    </label>
                                </>
                            )}
                        </CardContent>
                    </Card>

                    {/* ── Template Manager ───────────────────────────────── */}
                    {!loading && (
                        <Card>
                            <CardHeader>
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <CardTitle className="text-base">Message Templates</CardTitle>
                                        <CardDescription>
                                            Link your WhatsApp-approved templates to system conditions. Each template is sent
                                            automatically when the linked condition occurs (OTP, expiry warning, suspension, etc.).
                                            Configure gateway credentials above first, then add templates below.
                                        </CardDescription>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={openAdd}
                                        className="shrink-0 flex items-center gap-1.5 rounded-lg border border-[var(--color-primary)] bg-[var(--color-primary)]/10 px-3 py-1.5 text-sm font-medium text-[var(--color-primary)] hover:bg-[var(--color-primary)]/20 transition-colors"
                                    >
                                        <Plus className="h-3.5 w-3.5" />
                                        Add Template
                                    </button>
                                </div>
                            </CardHeader>
                            <CardContent className="space-y-3">
                                {templates.length === 0 ? (
                                    <div className="rounded-lg border border-dashed border-[var(--color-border)] py-10 text-center space-y-1">
                                        <p className="text-sm font-medium text-[var(--color-foreground)]">No templates configured</p>
                                        <p className="text-xs text-[var(--color-muted-foreground)]">
                                            Click <strong>Add Template</strong> to link a WhatsApp template to a system condition.
                                        </p>
                                    </div>
                                ) : (
                                    templates.map((item) => (
                                        <TemplateRow
                                            key={item.id}
                                            item={item}
                                            labelTitle={presetLabels.find((l) => l.label === item.label)?.title ?? item.label}
                                            variableSuggestions={variableSuggestions[item.label] ?? []}
                                            onEdit={() => openEdit(item)}
                                            onDelete={() => handleDeleteTemplate(item.id)}
                                        />
                                    ))
                                )}

                                {/* System Labels reference */}
                                {presetLabels.length > 0 && (
                                    <details className="group rounded-lg border border-[var(--color-border)] overflow-hidden">
                                        <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-2.5 text-xs font-semibold text-[var(--color-muted-foreground)] hover:bg-[var(--color-muted)]/20 select-none">
                                            <span className="flex items-center gap-1.5"><Info className="h-3 w-3" /> Available System Condition Labels</span>
                                            <span className="text-[var(--color-border)] group-open:hidden">▸</span>
                                            <span className="text-[var(--color-border)] hidden group-open:inline">▾</span>
                                        </summary>
                                        <div className="border-t border-[var(--color-border)] px-4 py-3 space-y-1.5">
                                            {presetLabels.map((pl) => (
                                                <div key={pl.label} className="flex items-start gap-2 text-xs">
                                                    <code className="shrink-0 rounded bg-[var(--color-muted)]/30 px-1.5 py-0.5 font-mono text-[var(--color-foreground)]">{pl.label}</code>
                                                    <span className="text-[var(--color-muted-foreground)]">{pl.title}</span>
                                                    {variableSuggestions[pl.label]?.length > 0 && (
                                                        <span className="shrink-0 text-blue-500">
                                                            ({variableSuggestions[pl.label].map((s) => s.variable).join(", ")})
                                                        </span>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </details>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {!loading && (
                        <div className="flex justify-end dashboard-sticky-actions">
                            <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                                Save Settings
                            </Button>
                        </div>
                    )}
                </form>

                {/* ── Test Panel ─────────────────────────────────────────── */}
                {!loading && (
                    <form onSubmit={handleTest}>
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Send a test</CardTitle>
                                <CardDescription>
                                    Check that the gateway works before relying on it for OTPs and notifications.
                                    The test uses the saved settings and works even while notifications are switched off.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {!configured ? (
                                    <p className="text-sm text-[var(--color-muted-foreground)]">
                                        Save the API URL, API token and Vendor UID to enable testing.
                                    </p>
                                ) : dirty ? (
                                    <p className="text-sm text-amber-600">
                                        You have unsaved changes. Save the settings first, because the test uses the saved values.
                                    </p>
                                ) : null}

                                <div className="flex flex-wrap gap-2">
                                    {kindButton("message", "Test message")}
                                    {kindButton("otp", "Test OTP")}
                                </div>

                                <Input
                                    label="WhatsApp number"
                                    type="tel"
                                    inputMode="numeric"
                                    placeholder="919876543210"
                                    value={testPhone}
                                    onChange={(e) => setTestPhone(e.target.value)}
                                    required
                                />
                                <p className="-mt-2 text-xs text-[var(--color-muted-foreground)]">
                                    Country code followed by the number, digits only. Works for any country.
                                </p>

                                {testKind === "message" ? (
                                    <Input
                                        label="Message (optional)"
                                        placeholder="Leave blank to send the default test message"
                                        maxLength={500}
                                        value={testMessage}
                                        onChange={(e) => setTestMessage(e.target.value)}
                                    />
                                ) : (
                                    <p className="text-xs text-[var(--color-muted-foreground)]">
                                        Sends a random 6-digit test code. It is not saved and cannot be used to sign in.
                                    </p>
                                )}

                                {result && (
                                    <div
                                        role="status"
                                        className={`rounded-lg border p-3 text-sm ${result.ok
                                            ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600"
                                            : "border-red-500/30 bg-red-500/10 text-red-600"
                                            }`}
                                    >
                                        {result.text}
                                    </div>
                                )}

                                <div className="flex justify-end">
                                    <Button
                                        type="submit"
                                        loading={testing}
                                        disabled={!canTest || testing}
                                        icon={<Send className="h-4 w-4" />}
                                    >
                                        {testKind === "otp" ? "Send test OTP" : "Send test message"}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    </form>
                )}
            </div>

            {/* Template Modal */}
            {modalOpen && (
                <TemplateModal
                    initial={editTarget}
                    presetLabels={presetLabels}
                    variableSuggestions={variableSuggestions}
                    onSave={handleSaveTemplate}
                    onClose={() => { setModalOpen(false); setEditTarget(null); }}
                />
            )}
        </PageGuard>
    );
}
