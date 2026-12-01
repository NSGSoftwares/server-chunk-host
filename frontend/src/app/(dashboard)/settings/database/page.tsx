"use client";

import { useEffect, useState } from "react";
import { Save, Database, Download, Upload, FileDown } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/Card";
import { SettingsNav } from "@/components/settings/SettingsNav";
import { settingsService, type DatabaseSettings, type LocalBackupFormat, type UserImportField, type UserImportPreview, type UserImportResult, type UserImportTemplateFormat } from "@/lib/api";
import { toast } from "sonner";
import { PageGuard } from "@/components/rbac/PageGuard";
import { Privilege } from "@/lib/privileges";
import { formatDateTime } from "@/lib/utils";
import { useAuthStore } from "@/store/authStore";
import { Select } from "@/components/ui/Select";
import { useServerOptions } from "@/lib/queries/useServers";

export const dynamic = "force-dynamic";

export default function DatabaseSettingsPage() {
    const isSuperAdmin = useAuthStore((s) => s.hasRole("SUPER_ADMIN"));
    const canManage = useAuthStore((s) => s.can)(Privilege.MANAGE_DATABASE);
    const canBackup = useAuthStore((s) => s.can)(Privilege.BACKUP_DATABASE);
    const [form, setForm] = useState<DatabaseSettings>({
        last_backup_at: null,
        last_server_backup_at: null,
        last_local_backup_at: null,
        last_remote_backup_at: null,
        auto_backup_enabled: false,
        auto_backup_hour: 2,
        auto_backup_frequency: "DAILY",
        auto_backup_weekday: 0,
        auto_backup_month_day: 1,
        retention_days: 14,
        remote_backup_enabled: false,
        remote_backup_protocol: "SFTP",
        remote_backup_host: "",
        remote_backup_port: 22,
        remote_backup_username: "",
        remote_backup_password: "",
        clear_remote_backup_password: false,
        remote_backup_password_configured: false,
        remote_backup_path: "/",
        ftp_use_tls: true,
        sftp_host_key_fingerprint: "",
    });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [backingUp, setBackingUp] = useState(false);
    const [downloading, setDownloading] = useState<LocalBackupFormat | null>(null);

    useEffect(() => {
        settingsService.getDatabase()
            .then((settings) => setForm((current) => ({
                ...current,
                ...settings,
                remote_backup_password: "",
                clear_remote_backup_password: false,
            })))
            .catch(() => toast.error("Failed to load database settings"))
            .finally(() => setLoading(false));
    }, []);

    const set = <K extends keyof DatabaseSettings>(k: K, v: DatabaseSettings[K]) =>
        setForm((p) => ({ ...p, [k]: v }));

    const refreshBackupTimestamps = async () => {
        const settings = await settingsService.getDatabase();
        setForm((current) => ({
            ...current,
            last_backup_at: settings.last_backup_at,
            last_server_backup_at: settings.last_server_backup_at,
            last_local_backup_at: settings.last_local_backup_at,
            last_remote_backup_at: settings.last_remote_backup_at,
        }));
        return settings;
    };

    const handleFormSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const saved = await settingsService.saveDatabase(form);
            setForm((current) => ({
                ...current,
                ...saved,
                remote_backup_password: "",
                clear_remote_backup_password: false,
            }));
            toast.success("Database backup settings saved.");
        } catch {
            toast.error("Failed to save database settings.");
        } finally {
            setSaving(false);
        }
    };

    const handleDownloadBackup = async (format: LocalBackupFormat) => {
        setDownloading(format);
        try {
            await settingsService.downloadLocalBackup(format);
            toast.success(
                format === "accdb"
                    ? "Microsoft Access backup downloaded."
                    : "Local JSON backup downloaded."
            );
            try {
                await refreshBackupTimestamps();
            } catch {
                toast.error("Backup downloaded, but its timestamp could not be refreshed.");
            }
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Failed to download backup.");
        } finally {
            setDownloading(null);
        }
    };

    const handleRunBackup = async () => {
        setBackingUp(true);
        try {
            const started = await settingsService.runBackup();
            if (!started.task_id) throw new Error("The backup task was not queued.");
            toast.info(started.message || "Database backup started.");

            for (let attempt = 0; attempt < 120; attempt += 1) {
                await new Promise((resolve) => setTimeout(resolve, 5000));
                const status = await settingsService.getBackupStatus(started.task_id);
                if (status.status === "SUCCESS") {
                    await refreshBackupTimestamps();
                    toast.success(
                        status.result?.remote_uploaded
                            ? `Server and ${status.result.remote_protocol} backups completed.`
                            : "Server backup completed.",
                    );
                    return;
                }
                if (status.status === "FAILURE" || status.status === "REVOKED") {
                    await refreshBackupTimestamps();
                    throw new Error(status.message || "Database backup did not complete.");
                }
            }

            await refreshBackupTimestamps();
            toast.info("Backup is still running. Reload this page later to refresh its timestamp.");
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Failed to run database backup.");
        } finally {
            setBackingUp(false);
        }
    };

    return (
        <PageGuard privilege={[Privilege.MANAGE_DATABASE, Privilege.BACKUP_DATABASE]}>
            <div className="space-y-5 max-w-5xl px-2 sm:px-0 pb-10">
                <div>
                    <h2 className="text-xl font-bold text-[var(--color-foreground)]">Settings</h2>
                    <p className="text-sm text-[var(--color-muted-foreground)] mt-0.5">Automated database backups & retention</p>
                </div>

                <SettingsNav />

                <form onSubmit={handleFormSubmit} className="space-y-5 dashboard-sticky-form">
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Database Backup Configuration</CardTitle>
                            <CardDescription>
                                {canManage
                                    ? "Scheduled SQL snapshots are kept on the server’s persistent backup volume."
                                    : "View backup status and run a manual server backup."}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            {loading ? (
                                <p className="text-sm text-[var(--color-muted-foreground)] py-8 text-center animate-pulse">Loading…</p>
                            ) : (
                                <>
                                    <div className="rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-3 flex items-center justify-between">
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">Most Recent Backup</p>
                                            <p className="text-sm font-medium text-[var(--color-foreground)] mt-0.5">
                                                {form.last_backup_at ? formatDateTime(form.last_backup_at) : "No completed backup"}
                                            </p>
                                        </div>
                                        {canBackup && (
                                            <Button type="button" variant="outline" size="sm" loading={backingUp} icon={<Database className="h-4 w-4" />} onClick={handleRunBackup}>
                                                Server Backup Now
                                            </Button>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        {[
                                            { label: "Server SQL", timestamp: form.last_server_backup_at },
                                            { label: "Local JSON / Access", timestamp: form.last_local_backup_at },
                                            { label: "FTP / SFTP", timestamp: form.last_remote_backup_at },
                                        ].map(({ label, timestamp }) => (
                                            <div key={label} className="rounded-lg border border-[var(--color-border)] p-3">
                                                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--color-muted-foreground)]">{label}</p>
                                                <p className="text-sm font-medium text-[var(--color-foreground)] mt-1">
                                                    {timestamp ? formatDateTime(timestamp) : "No completed backup"}
                                                </p>
                                            </div>
                                        ))}
                                    </div>

                                    {canManage && <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <label className="flex flex-col gap-1.5">
                                            <span className="text-xs font-medium text-[var(--color-foreground)]">Schedule Frequency</span>
                                            <select
                                                value={form.auto_backup_frequency}
                                                onChange={(e) => set("auto_backup_frequency", e.target.value as DatabaseSettings["auto_backup_frequency"])}
                                                className="h-10 rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-3 text-sm text-[var(--color-foreground)]"
                                            >
                                                <option value="DAILY">Daily</option>
                                                <option value="WEEKLY">Weekly</option>
                                                <option value="MONTHLY">Monthly</option>
                                            </select>
                                        </label>
                                        <Input
                                            label="Backup Schedule Hour (UTC 0-23)"
                                            type="number" min="0" max="23"
                                            value={String(form.auto_backup_hour)}
                                            onChange={(e) => set("auto_backup_hour", Number(e.target.value))}
                                        />
                                        {form.auto_backup_frequency === "WEEKLY" && (
                                            <label className="flex flex-col gap-1.5">
                                                <span className="text-xs font-medium text-[var(--color-foreground)]">Day of Week (UTC)</span>
                                                <select
                                                    value={String(form.auto_backup_weekday)}
                                                    onChange={(e) => set("auto_backup_weekday", Number(e.target.value))}
                                                    className="h-10 rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-3 text-sm text-[var(--color-foreground)]"
                                                >
                                                    {["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].map((day, index) => (
                                                        <option key={day} value={index}>{day}</option>
                                                    ))}
                                                </select>
                                            </label>
                                        )}
                                        {form.auto_backup_frequency === "MONTHLY" && (
                                            <Input
                                                label="Day of Month (1-28)"
                                                type="number" min="1" max="28"
                                                value={String(form.auto_backup_month_day)}
                                                onChange={(e) => set("auto_backup_month_day", Number(e.target.value))}
                                            />
                                        )}
                                        <Input
                                            label="Backup Retention (Days)"
                                            type="number" min="1" max="365"
                                            value={String(form.retention_days)}
                                            onChange={(e) => set("retention_days", Number(e.target.value))}
                                        />
                                    </div>

                                    <label className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)]/20 transition-colors cursor-pointer">
                                        <div>
                                            <p className="text-sm font-medium text-[var(--color-foreground)]">Enable Scheduled Backups</p>
                                            <p className="text-xs text-[var(--color-muted-foreground)]">Runs the selected schedule from the database-backed task scheduler.</p>
                                        </div>
                                        <input
                                            type="checkbox"
                                            checked={form.auto_backup_enabled}
                                            onChange={(e) => set("auto_backup_enabled", e.target.checked)}
                                            className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                        />
                                    </label>
                                    </>}
                                </>
                            )}
                        </CardContent>
                    </Card>

                    {!loading && canManage && (
                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">FTP / SFTP Remote Backup</CardTitle>
                                <CardDescription>
                                    Select one transfer method. Enabled server backups are copied to the configured remote directory.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-4">
                                <label className="flex flex-col gap-1.5">
                                    <span className="text-xs font-medium text-[var(--color-foreground)]">Select Transfer Protocol</span>
                                    <select
                                        value={form.remote_backup_protocol}
                                        onChange={(e) => {
                                            const protocol = e.target.value as DatabaseSettings["remote_backup_protocol"];
                                            set("remote_backup_protocol", protocol);
                                            set("remote_backup_port", protocol === "FTP" ? 21 : 22);
                                        }}
                                        className="h-10 rounded-lg border border-[var(--color-input)] bg-[var(--color-card)] px-3 text-sm text-[var(--color-foreground)]"
                                    >
                                        <option value="FTP">FTP</option>
                                        <option value="SFTP">SFTP</option>
                                    </select>
                                </label>
                                <label className="flex items-center justify-between rounded-lg border border-[var(--color-border)] p-3 hover:bg-[var(--color-muted)]/20 transition-colors cursor-pointer">
                                    <div>
                                        <p className="text-sm font-medium text-[var(--color-foreground)]">Enable remote backup uploads</p>
                                        <p className="text-xs text-[var(--color-muted-foreground)]">Uses the selected FTP or SFTP method.</p>
                                    </div>
                                    <input
                                        type="checkbox"
                                        checked={form.remote_backup_enabled}
                                        onChange={(e) => set("remote_backup_enabled", e.target.checked)}
                                        className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                    />
                                </label>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <Input
                                        label={`${form.remote_backup_protocol} Host`}
                                        value={form.remote_backup_host}
                                        onChange={(e) => set("remote_backup_host", e.target.value)}
                                        placeholder="backup.example.com"
                                    />
                                    <Input
                                        label={`${form.remote_backup_protocol} Port`}
                                        type="number" min="1" max="65535"
                                        value={String(form.remote_backup_port)}
                                        onChange={(e) => set("remote_backup_port", Number(e.target.value))}
                                    />
                                    <Input
                                        label="Username"
                                        value={form.remote_backup_username}
                                        onChange={(e) => set("remote_backup_username", e.target.value)}
                                    />
                                    <Input
                                        label="Password"
                                        type="password"
                                        value={form.remote_backup_password || ""}
                                        onChange={(e) => {
                                            set("remote_backup_password", e.target.value);
                                            set("clear_remote_backup_password", false);
                                        }}
                                        placeholder={form.remote_backup_password_configured ? "Saved; leave blank to keep" : "Remote backup password"}
                                        hint="The saved password is never returned by the API."
                                    />
                                    <Input
                                        label="Remote Directory"
                                        value={form.remote_backup_path}
                                        onChange={(e) => set("remote_backup_path", e.target.value)}
                                        placeholder="/backups"
                                    />
                                    {form.remote_backup_protocol === "SFTP" ? (
                                        <Input
                                            label="Server Host-Key Fingerprint"
                                            value={form.sftp_host_key_fingerprint}
                                            onChange={(e) => set("sftp_host_key_fingerprint", e.target.value)}
                                            placeholder="SHA256:..."
                                            hint="Pin the SHA256 fingerprint shown by your SFTP server."
                                        />
                                    ) : (
                                        <label className="flex items-center gap-2 text-sm text-[var(--color-foreground)]">
                                            <input
                                                type="checkbox"
                                                checked={form.ftp_use_tls}
                                                onChange={(e) => set("ftp_use_tls", e.target.checked)}
                                                className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                            />
                                            Use explicit TLS (FTPS) for FTP
                                        </label>
                                    )}
                                </div>
                                {form.remote_backup_protocol === "FTP" && !form.ftp_use_tls && (
                                    <p className="text-xs text-[var(--color-destructive)]">
                                        Plain FTP sends credentials and backup data without encryption.
                                    </p>
                                )}
                                {form.remote_backup_password_configured && (
                                    <label className="flex items-center gap-2 text-sm text-[var(--color-foreground)]">
                                        <input
                                            type="checkbox"
                                            checked={Boolean(form.clear_remote_backup_password)}
                                            onChange={(e) => {
                                                set("clear_remote_backup_password", e.target.checked);
                                                if (e.target.checked) set("remote_backup_password", "");
                                            }}
                                            className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-primary)]"
                                        />
                                        Clear the saved remote backup password
                                    </label>
                                )}
                            </CardContent>
                        </Card>
                    )}

                    {!loading && canManage && (
                        <div className="flex justify-end dashboard-sticky-actions">
                            <Button type="submit" loading={saving} icon={<Save className="h-4 w-4" />}>
                                Save Database Settings
                            </Button>
                        </div>
                    )}
                </form>

                {!loading && canBackup && (
                    <Card>
                        <CardHeader>
                            <CardTitle className="text-base">Immediate Local Backup</CardTitle>
                            <CardDescription>
                                Download a JSON or Microsoft Access export of the current application database.
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="flex flex-wrap gap-3">
                            <Button
                                type="button"
                                variant="outline"
                                loading={downloading === "json"}
                                disabled={downloading !== null}
                                icon={<Download className="h-4 w-4" />}
                                onClick={() => handleDownloadBackup("json")}
                            >
                                Download JSON Backup
                            </Button>
                            <Button
                                type="button"
                                variant="outline"
                                loading={downloading === "accdb"}
                                disabled={downloading !== null}
                                icon={<Download className="h-4 w-4" />}
                                onClick={() => handleDownloadBackup("accdb")}
                            >
                                Download Access Backup (.accdb)
                            </Button>
                        </CardContent>
                    </Card>
                )}
                {!loading && isSuperAdmin && <UserImportPanel />}
            </div>
        </PageGuard>
    );
}

function UserImportPanel() {
    const { data: serverOptions = [] } = useServerOptions(true, true);
    const [fields, setFields] = useState<UserImportField[]>([]);
    const [mapping, setMapping] = useState<Record<string, string>>({});
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<UserImportPreview | null>(null);
    const [tableName, setTableName] = useState("");
    const [defaultServerId, setDefaultServerId] = useState("");
    const [loading, setLoading] = useState(false);
    const [importing, setImporting] = useState(false);
    const [templateLoading, setTemplateLoading] = useState<UserImportTemplateFormat | null>(null);
    const [result, setResult] = useState<UserImportResult | null>(null);

    useEffect(() => {
        settingsService.getUserImportMapping()
            .then((data) => {
                setFields(data.fields);
                setMapping(data.mapping || {});
            })
            .catch(() => toast.error("Failed to load user import mapping."));
    }, []);

    const autoMapColumns = (columns: string[]) => {
        setMapping((current) => {
            const next = { ...current };
            const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
            for (const field of fields) {
                if (next[field.key] && columns.includes(next[field.key])) continue;
                const match = columns.find((column) => normalize(column) === normalize(field.key));
                if (match) next[field.key] = match;
            }
            return next;
        });
    };

    useEffect(() => {
        if (fields.length && preview?.columns?.length) autoMapColumns(preview.columns);
        // Mapping is also updated when the file or Access table changes.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fields, preview?.columns]);

    const loadPreview = async (selectedFile: File, selectedTable = "") => {
        setLoading(true);
        setPreview(null);
        setResult(null);
        try {
            const data = await settingsService.previewUserImport(selectedFile, selectedTable || undefined);
            setPreview(data);
            if (data.columns) autoMapColumns(data.columns);
            if (data.tables?.length && !selectedTable) {
                const preferred = data.tables.find((table) => /clouduser|users/i.test(table.name)) || data.tables[0];
                setTableName(preferred.name);
                const tablePreview = await settingsService.previewUserImport(selectedFile, preferred.name);
                setPreview(tablePreview);
                if (tablePreview.columns) autoMapColumns(tablePreview.columns);
            }
        } catch (error: any) {
            setFile(null);
            toast.error(error?.response?.data?.detail || error?.message || "Could not preview this import file.");
        } finally {
            setLoading(false);
        }
    };

    const saveMapping = async () => {
        try {
            const saved = await settingsService.saveUserImportMapping(mapping);
            setMapping(saved.mapping || {});
            toast.success("User import mapping saved.");
        } catch (error: any) {
            toast.error(error?.response?.data?.detail || "Failed to save field mapping.");
        }
    };

    const startImport = async () => {
        if (!file || !preview) return toast.error("Choose and preview an import file first.");
        if (!mapping.subscription_type || !mapping.username || !mapping.email || !mapping.start_date || !mapping.end_date) {
            return toast.error("Map subscription type, username, email, start date, and end date before importing.");
        }
        const unavailable = ["subscription_type", "username", "email", "start_date", "end_date"]
            .filter((key) => !currentColumns.includes(mapping[key]));
        if (unavailable.length) return toast.error("Some required mappings point to columns that are not in this file. Update the mapping before importing.");
        if (!defaultServerId && !mapping.target_server) {
            return toast.error("Choose a default server or map a target server column.");
        }
        if (!window.confirm(`Import up to ${preview.row_count ?? "all"} existing VM/Rental records? This creates CloudPanel records and subscription history; it will not create or modify Windows accounts.`)) return;
        setImporting(true);
        setResult(null);
        try {
            await settingsService.saveUserImportMapping(mapping);
            const imported = await settingsService.importUsers(file, tableName, defaultServerId);
            setResult(imported);
            toast.success(`Import finished: ${imported.created} created, ${imported.skipped} skipped.`);
        } catch (error: any) {
            toast.error(error?.response?.data?.detail || error?.message || "User import failed.");
        } finally {
            setImporting(false);
        }
    };

    const downloadTemplate = async (format: UserImportTemplateFormat) => {
        setTemplateLoading(format);
        try {
            await settingsService.downloadUserImportTemplate(format);
        } catch (error: any) {
            toast.error(error?.response?.data?.detail || error?.message || "Could not download the import template.");
        } finally {
            setTemplateLoading(null);
        }
    };

    const currentColumns = preview?.columns || [];
    const defaultServerOptions = [
        { label: "No default (map a server per row)", value: "" },
        ...serverOptions.map((option) => ({ label: option.label, value: option.value })),
    ];

    return (
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base"><Upload className="h-4 w-4 text-[var(--color-primary)]" />Import Existing VM / Rental Users</CardTitle>
                <CardDescription>Import existing account records and subscriptions, map source columns to CloudPanel fields, and associate each row with a registered server. This does not send commands to Windows servers or import passwords.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
                <div className="flex flex-wrap gap-3">
                    <Button type="button" variant="outline" icon={<FileDown className="h-4 w-4" />} loading={templateLoading === "json"} onClick={() => downloadTemplate("json")}>Download JSON Sample</Button>
                    <Button type="button" variant="outline" icon={<FileDown className="h-4 w-4" />} loading={templateLoading === "accdb"} onClick={() => downloadTemplate("accdb")}>Download Access Sample</Button>
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                    <label className="flex flex-col gap-1.5 text-xs font-medium text-[var(--color-foreground)]">
                        Select JSON or Microsoft Access file
                        <input type="file" accept=".json,.accdb,.mdb,application/json,application/vnd.ms-access" className="rounded-lg border border-[var(--color-border)] bg-[var(--color-control)] px-3 py-2 text-sm" onChange={(event) => {
                            const selected = event.target.files?.[0] || null;
                            setFile(selected);
                            setTableName("");
                            setPreview(null);
                            if (selected) void loadPreview(selected);
                        }} />
                        <span className="font-normal text-[var(--color-muted-foreground)]">Maximum 10 MB and 5,000 rows. JSON arrays, CloudPanel user backups, .accdb, and .mdb are supported.</span>
                    </label>
                    <Select label="Default Target Server" value={defaultServerId} onChange={(event) => setDefaultServerId(event.target.value)} options={defaultServerOptions} hint="Used when a row has no mapped target server. Choose a server per row in the mapping to import across multiple servers." />
                </div>

                {preview?.tables && preview.tables.length > 0 && (
                    <Select label="Access Table" value={tableName} onChange={(event) => {
                        setTableName(event.target.value);
                        if (file) void loadPreview(file, event.target.value);
                    }} options={preview.tables.map((table) => ({ label: `${table.name} (${table.columns.length} columns)`, value: table.name }))} />
                )}

                {currentColumns.length > 0 && <div className="space-y-3 rounded-xl border border-[var(--color-border)] p-4">
                    <div>
                        <h3 className="text-sm font-semibold text-[var(--color-foreground)]">Source to CloudPanel field mapping</h3>
                        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">Mappings are saved in Settings and reused for future imports. Fields left unmapped are ignored; the target server can instead be selected above.</p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {fields.map((field) => <Select key={field.key} label={`${field.label}${field.required ? " *" : ""}`} value={mapping[field.key] || ""} onChange={(event) => setMapping((current) => ({ ...current, [field.key]: event.target.value }))} options={[{ label: "— Ignore / use default —", value: "" }, ...currentColumns.map((column) => ({ label: column, value: column }))]} />)}
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" onClick={() => void saveMapping()}>Save Field Mapping</Button>
                        <Button type="button" loading={importing} disabled={loading || !file} icon={<Upload className="h-4 w-4" />} onClick={() => void startImport()}>Import Existing Users</Button>
                    </div>
                </div>}

                {loading && <p className="text-sm text-[var(--color-muted-foreground)]">Reading file and preparing a preview…</p>}
                {preview && <div className="rounded-xl border border-[var(--color-border)] p-4">
                    <p className="mb-2 text-sm font-medium text-[var(--color-foreground)]">Preview · {preview.row_count ?? 0} records · {currentColumns.length} columns</p>
                    <pre className="max-h-48 overflow-auto rounded-lg bg-[var(--color-muted)]/30 p-3 text-xs text-[var(--color-muted-foreground)]">{JSON.stringify(preview.rows || [], null, 2)}</pre>
                </div>}
                {result && <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-4 text-sm">
                    <p className="font-semibold text-[var(--color-foreground)]">Created {result.created} of {result.total}; skipped {result.skipped}.</p>
                    {result.errors.length > 0 && <ul className="mt-2 max-h-40 list-inside list-disc overflow-auto text-xs text-amber-600">{result.errors.slice(0, 20).map((item) => <li key={`${item.row}-${item.username}`}>Row {item.row} ({item.username || "unknown"}): {item.message}</li>)}</ul>}
                </div>}
            </CardContent>
        </Card>
    );
}
