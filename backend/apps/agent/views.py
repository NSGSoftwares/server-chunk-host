import hashlib
import json
import os
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.http import FileResponse, HttpResponse, Http404
from django.views.decorators.http import require_http_methods
from apps.servers.models import Server
from apps.agent.utils import make_uninstall_creds


def _get_backend_url(request):
    """
    Public backend base URL that Windows machines can reach when downloading
    the Agent installer / config. BACKEND_PORT is deliberately NOT appended.
    """
    # 1. Prefer reverse-proxy forwarded domain/proto if available
    forwarded_host = request.headers.get('x-forwarded-host') or request.get_host()
    forwarded_proto = request.headers.get('x-forwarded-proto') or ('https' if request.is_secure() else 'http')
    host_clean = forwarded_host.split(':')[0]

    # If accessed through a public domain or FQDN (like console.cyberpixeltech.com)
    if host_clean not in ('localhost', '127.0.0.1', 'backend', 'web', 'frontend') and '.' in host_clean:
        return f"{forwarded_proto}://{forwarded_host}".rstrip('/')

    # 2. Check configured settings.BACKEND_URL
    configured = (getattr(settings, 'BACKEND_URL', None) or '').strip().rstrip('/')
    if configured and not any(h in configured for h in ('localhost', '127.0.0.1')):
        return configured

    # 3. Fallback
    uri = request.build_absolute_uri('/').rstrip('/')
    return uri.replace('://localhost', '://127.0.0.1').replace('://[::1]', '://127.0.0.1')


def _get_uninstall_credentials():
    """
    Derive per-agent PBKDF2 credentials from the configured master password.
    The random salt and hash are returned to the agent; neither is configured
    separately in the backend environment.
    """
    plain_password = getattr(settings, 'AGENT_UNINSTALL_PASSWORD', None)

    if not plain_password:
        raise ImproperlyConfigured(
            "Agent Uninstall Configuration Missing! "
            "Define 'AGENT_UNINSTALL_PASSWORD' in your .env file."
        )

    credentials = make_uninstall_creds(plain_password)
    return credentials["PasswordHash"], credentials["Salt"]


# ─── HTML Landing Page ──────────────────────────────────────────────────────
@require_http_methods(["GET"])
def download_page(request):
    server_id = request.GET.get('server_id', '')
    api_key = request.GET.get('key', '')

    server = None
    if server_id:
        try:
            server = Server.objects.get(id=server_id)
            if not api_key:
                api_key = server.api_key
        except Server.DoesNotExist:
            pass

    base_url = _get_backend_url(request)
    version = getattr(settings, 'AGENT_VERSION', '1.0.0')

    ps_command = (
        f'iwr -useb "{base_url}/agent/install.ps1?server_id={server_id}" | iex'
    )

    html = f"""
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>CloudPanel Agent Installer</title>
    <style>
        body {{
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
            background: #0f0f19;
            color: #e5e7eb;
            padding: 40px 20px;
            max-width: 720px;
            margin: 0 auto;
            line-height: 1.6;
        }}
        h1 {{ color: #3b82f6; margin: 0 0 8px; }}
        .subtitle {{ color: #9ca3af; margin-bottom: 32px; }}
        .card {{
            background: #1a1a2e;
            border: 1px solid #2d2d44;
            border-radius: 12px;
            padding: 24px;
            margin-bottom: 20px;
        }}
        .field {{ margin-bottom: 16px; }}
        .label {{
            font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em;
            color: #6b7280; font-weight: 600; margin-bottom: 6px;
        }}
        .value {{
            background: #0f0f19; padding: 10px 14px; border-radius: 8px;
            font-family: "Consolas", "Monaco", monospace; font-size: 13px;
            word-break: break-all; border: 1px solid #2d2d44;
        }}
        .btn {{
            display: inline-flex; align-items: center; gap: 8px;
            background: #3b82f6; color: white; padding: 12px 24px;
            border-radius: 8px; text-decoration: none; font-weight: 600;
            margin-top: 8px; transition: background 0.2s;
        }}
        .btn:hover {{ background: #2563eb; }}
        .btn-outline {{
            background: transparent; border: 1px solid #3b82f6; color: #3b82f6;
        }}
        .warn {{
            background: rgba(245, 158, 11, 0.1);
            border: 1px solid rgba(245, 158, 11, 0.3);
            color: #fbbf24;
            padding: 12px 16px; border-radius: 8px; margin-bottom: 20px;
            font-size: 14px;
        }}
        ol {{ padding-left: 20px; }}
        ol li {{ margin-bottom: 8px; }}
        code {{
            background: #0f0f19; padding: 2px 6px; border-radius: 4px;
            font-size: 13px; color: #a78bfa;
        }}
    </style>
</head>
<body>
    <h1>🛡 CloudPanel Agent Installer</h1>
    <p class="subtitle">Windows Server Management Agent — v{version}</p>

    {"" if server else '<div class="warn">⚠ No server context provided. Register a server first from the CloudPanel dashboard.</div>'}

    {'''
    <div class="card">
        <div class="field">
            <div class="label">Server</div>
            <div class="value">''' + (server.name if server else '—') + '''</div>
        </div>
        <div class="field">
            <div class="label">Server ID</div>
            <div class="value">''' + server_id + '''</div>
        </div>
        <div class="field">
            <div class="label">API Key</div>
            <div class="value">''' + api_key + '''</div>
        </div>
    </div>
    ''' if server else ''}

    <div class="card">
        <h3 style="margin-top: 0;">📦 Quick Install (Recommended)</h3>
        <p style="color: #9ca3af; font-size: 14px;">
            Open <b>PowerShell as Administrator</b> and paste this command:
        </p>
        <div class="value" style="font-size: 12px;">{ps_command}</div>
        <p style="color: #6b7280; font-size: 13px; margin-top: 12px;">
            The script downloads the installer, pre-configures the API key, and installs the Windows service.
        </p>
    </div>

    <div class="card">
        <h3 style="margin-top: 0;">📥 Manual Install</h3>
        <ol>
            <li>Download the installer: <a href="{base_url}/agent/setup.exe" class="btn btn-outline">Download setup.exe</a></li>
            <li>Download the pre-configured settings:
                {'<a href="' + base_url + '/agent/config/' + server_id + '/" class="btn btn-outline">Download appsettings.json</a>' if server else '<i style="color:#6b7280">(register a server first)</i>'}
            </li>
            <li>Run <code>setup.exe</code> as Administrator to install</li>
            <li>Replace <code>C:\\CloudPanel\\Agent\\appsettings.json</code> with the downloaded file</li>
            <li>Restart the <code>CloudPanelAgent</code> service</li>
        </ol>
    </div>
</body>
</html>
    """
    return HttpResponse(html, content_type="text/html; charset=utf-8")


_INSTALLER_CACHE = {}


def _get_installer_path():
    return getattr(
        settings, 'AGENT_INSTALLER_PATH',
        os.path.join(settings.BASE_DIR, 'agent_dist', 'CloudPanelAgent-Setup.exe')
    )


def _get_installer_info():
    """Return (path, size_bytes, sha256_hex) with mtime+size caching."""
    installer_path = _get_installer_path()
    if not os.path.exists(installer_path):
        return installer_path, 0, ""

    stat = os.stat(installer_path)
    cache_key = (installer_path, stat.st_mtime_ns, stat.st_size)
    cached = _INSTALLER_CACHE.get(installer_path)
    if cached and cached[0] == cache_key:
        return installer_path, stat.st_size, cached[1]

    digest = hashlib.sha256()
    with open(installer_path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b''):
            digest.update(chunk)
    sha256_hex = digest.hexdigest()
    _INSTALLER_CACHE[installer_path] = (cache_key, sha256_hex)
    return installer_path, stat.st_size, sha256_hex


# ─── Raw Installer Download ─────────────────────────────────────────────────
@require_http_methods(["GET", "HEAD"])
def setup_exe(request):
    installer_path, file_size, _ = _get_installer_info()
    if not file_size:
        raise Http404(f"Agent installer not found at {installer_path}")

    response = FileResponse(
        open(installer_path, 'rb'),
        as_attachment=True,
        filename='CloudPanelAgent-Setup.exe',
        content_type='application/vnd.microsoft.portable-executable',
    )
    response['Content-Length'] = str(file_size)
    response['Cache-Control'] = 'no-store, no-transform'
    return response


# ─── Server-specific Pre-configured appsettings.json ────────────────────────
@require_http_methods(["GET"])
def agent_config(request, server_id):
    try:
        server = Server.objects.get(id=server_id)
    except Server.DoesNotExist:
        raise Http404("Server not registered")

    uninstall_hash, uninstall_salt = _get_uninstall_credentials()
    backend_url = _get_backend_url(request)

    config = {
        "Logging": {
            "LogLevel": {
                "Default": "Information",
                "Microsoft.Hosting.Lifetime": "Information",
            }
        },
        "Agent": {
            "ServerId": str(server.id),
            "ServerName": server.name,
            "BackendUrl": backend_url,
            "Port": server.port,
            "ApiKey": server.api_key,
            "UseHttps": server.use_https,
            "TimestampToleranceSeconds": 300,
            "Uninstall": {
                "PasswordHash": uninstall_hash,
                "Salt": uninstall_salt,
            },
            "Tray": {
                "Enabled": True,
                "PollIntervalMs": 5000,
                "ShowFirstRunPrompt": False,
            },
        },
    }

    response = HttpResponse(
        json.dumps(config, indent=2),
        content_type="application/json",
    )
    response['Content-Disposition'] = 'attachment; filename="appsettings.json"'
    return response


# ─── PowerShell One-liner Installer Script ──────────────────────────────────
@require_http_methods(["GET"])
def install_script(request):
    server_id = request.GET.get('server_id', '')

    if not server_id:
        return HttpResponse("# Missing server_id parameter", status=400, content_type="text/plain")

    try:
        server = Server.objects.get(id=server_id)
    except Exception:
        return HttpResponse("# Invalid server_id", status=404, content_type="text/plain")

    backend_url = _get_backend_url(request)
    _, expected_size, expected_sha256 = _get_installer_info()
    size_mb_label = f"~{max(1, round(expected_size / (1024 * 1024)))} MB" if expected_size else "~57 MB"

    script = f"""# ═══════════════════════════════════════════════════════════
# CloudPanel Agent — Silent Professional Installer
# Server: {server.name}
# ═══════════════════════════════════════════════════════════
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Write-Host "▶ CloudPanel Agent Installer" -ForegroundColor Cyan
Write-Host "  Server: {server.name}" -ForegroundColor Gray
Write-Host ""

# Admin check
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $isAdmin) {{
    Write-Host "✘ Run PowerShell as Administrator" -ForegroundColor Red
    exit 1
}}

$installDir  = "C:\\CloudPanel\\Agent"
$exePath     = "$installDir\\CloudPanel.Agent.exe"
$serviceName = "CloudPanelAgent"
$tempDir     = Join-Path $env:TEMP "CloudPanelAgent-Install"

# Cleanup & unlock old instances completely
Write-Host "▶ Stopping old processes and unlocking..." -ForegroundColor Yellow
try {{
    & sc.exe failure $serviceName reset= 0 actions= "" 2>$null | Out-Null
    & sc.exe config $serviceName start= disabled 2>$null | Out-Null
    & sc.exe stop $serviceName 2>$null | Out-Null
    Stop-Service -Name $serviceName -Force -ErrorAction SilentlyContinue
}} catch {{}}

Get-Process -Name "CloudPanel.Agent","CloudPanelAgent","setup" -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 1

# If previous installation locked the directory, remove DENY ACLs and attributes
if (Test-Path "C:\\CloudPanel") {{
    try {{
        & attrib.exe -h -s "C:\\CloudPanel" 2>$null
        & attrib.exe -h -s "$installDir" 2>$null
        & takeown.exe /F "C:\\CloudPanel" /R /A /D Y 2>$null
        & icacls.exe "$installDir" /remove:d "BUILTIN\\Administrators" /T /Q 2>$null
        & icacls.exe "$installDir" /remove:d "BUILTIN\\Users" /T /Q 2>$null
        & icacls.exe "$installDir" /remove:d "Everyone" /T /Q 2>$null
        & icacls.exe "$installDir" /inheritance:e /grant "BUILTIN\\Administrators:(OI)(CI)F" /T /Q 2>$null
        & icacls.exe "$installDir" /grant "NT AUTHORITY\\SYSTEM:(OI)(CI)F" /T /Q 2>$null
    }} catch {{}}
}}

if (Test-Path $tempDir) {{ Remove-Item $tempDir -Recurse -Force -ErrorAction SilentlyContinue }}
New-Item -ItemType Directory -Path $tempDir -Force | Out-Null

# Download setup + config
Write-Host "▶ Downloading installer and configuration..." -ForegroundColor Yellow
$setupPath      = Join-Path $tempDir "setup.exe"
$configPath     = Join-Path $tempDir "appsettings.json"
$logPath        = Join-Path $tempDir "install_inno.log"
$expectedSize   = {expected_size}
$expectedSha256 = "{expected_sha256}"

[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

function Download-SetupBinary {{
    param([string]$Url, [string]$Dest)
    $curlCmd = Get-Command curl.exe -ErrorAction SilentlyContinue
    if ($curlCmd) {{
        & $curlCmd.Source -fSL --connect-timeout 30 --retry 2 --retry-delay 2 -A "CloudPanelInstaller/1.0" -o $Dest $Url
        if ($LASTEXITCODE -eq 0 -and (Test-Path $Dest)) {{
            return
        }}
        Remove-Item $Dest -Force -ErrorAction SilentlyContinue
    }}
    $wc = New-Object System.Net.WebClient
    $wc.Headers.Add("User-Agent", "CloudPanelInstaller/1.0")
    try {{
        $wc.DownloadFile($Url, $Dest)
    }} finally {{
        $wc.Dispose()
    }}
}}

$downloadOk = $false
for ($attempt = 1; $attempt -le 3; $attempt++) {{
    Remove-Item $setupPath -Force -ErrorAction SilentlyContinue
    try {{
        Write-Host "   Downloading setup.exe ({size_mb_label}) [attempt $attempt/3]..." -ForegroundColor Gray
        Download-SetupBinary -Url "{backend_url}/agent/setup.exe" -Dest $setupPath
    }} catch {{
        Write-Host "   Download attempt $attempt failed: $_" -ForegroundColor Yellow
        Start-Sleep -Seconds 2
        continue
    }}

    if (-not (Test-Path $setupPath)) {{
        Start-Sleep -Seconds 2
        continue
    }}

    $dlSize = (Get-Item $setupPath).Length
    if ($expectedSize -gt 0 -and $dlSize -ne $expectedSize) {{
        Write-Host "   Incomplete download ($dlSize of $expectedSize bytes), retrying..." -ForegroundColor Yellow
        Start-Sleep -Seconds 2
        continue
    }}
    if ($expectedSize -eq 0 -and $dlSize -lt 10MB) {{
        Write-Host "   Download too small ($dlSize bytes), retrying..." -ForegroundColor Yellow
        Start-Sleep -Seconds 2
        continue
    }}
    if ($expectedSha256 -ne "") {{
        $actualHash = (Get-FileHash -Path $setupPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actualHash -ne $expectedSha256) {{
            Write-Host "   SHA-256 mismatch ($actualHash), retrying..." -ForegroundColor Yellow
            Start-Sleep -Seconds 2
            continue
        }}
    }}

    $downloadOk = $true
    break
}}

if (-not $downloadOk) {{
    $finalSize = if (Test-Path $setupPath) {{ (Get-Item $setupPath).Length }} else {{ 0 }}
    Write-Host "✘ setup.exe download failed or corrupted ($finalSize bytes, expected $expectedSize bytes)" -ForegroundColor Red
    exit 1
}}

$dlSize = (Get-Item $setupPath).Length
Write-Host "   setup.exe verified ($dlSize bytes)" -ForegroundColor Gray

$wcCfg = New-Object System.Net.WebClient
$wcCfg.Headers.Add("User-Agent", "CloudPanelInstaller/1.0")
try {{
    Write-Host "   Downloading appsettings.json..." -ForegroundColor Gray
    $wcCfg.DownloadFile("{backend_url}/agent/config/{server_id}/", $configPath)
}} catch {{
    Write-Host "✘ Config download failed: $_" -ForegroundColor Red
    exit 1
}} finally {{
    $wcCfg.Dispose()
}}

if (-not (Test-Path $configPath)) {{
    Write-Host "✘ appsettings.json download failed" -ForegroundColor Red
    exit 1
}}

# Validate JSON config
try {{ $null = Get-Content $configPath -Raw | ConvertFrom-Json }} catch {{
    Write-Host "✘ Invalid appsettings.json from backend" -ForegroundColor Red
    exit 1
}}

Write-Host "▶ Installing Agent (fully silent)..." -ForegroundColor Yellow
$installArgs = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART /SP- /CLOSEAPPLICATIONS /FORCECLOSEAPPLICATIONS /DIR=`"$installDir`" /CONFIG=`"$configPath`" /LOG=`"$logPath`""

$proc = Start-Process -FilePath $setupPath -ArgumentList $installArgs -PassThru -WindowStyle Hidden

if (-not $proc.WaitForExit(90000)) {{
    Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
    Write-Host "✘ Installer timed out after 90s" -ForegroundColor Red
    exit 1
}}
$proc.WaitForExit()

if ($proc.ExitCode -ne 0) {{
    Write-Host "⚠ Inno installer reported exit code $($proc.ExitCode)." -ForegroundColor Yellow
    if (Test-Path $logPath) {{
        Write-Host "--- Installer Log Output ---" -ForegroundColor Cyan
        Get-Content $logPath -Tail 30 | ForEach-Object {{ Write-Host "   $_" -ForegroundColor White }}
    }} else {{
        Write-Host "   No Inno Setup log was created (installer failed during initialization)." -ForegroundColor Yellow
    }}
    
    # Fallback: if binaries are present in installDir, configure and install service directly
    if (Test-Path $exePath) {{
        Write-Host "▶ Attempting direct service configuration..." -ForegroundColor Yellow
        & "$exePath" --import-config "$configPath" | Out-Null
        & "$exePath" --install | Out-Null
    }} else {{
        Write-Host "✘ Setup failed and agent binary is missing. Check $logPath" -ForegroundColor Red
        exit $proc.ExitCode
    }}
}}

if (-not (Test-Path $exePath)) {{
    Write-Host "✘ Agent not found at $exePath after install" -ForegroundColor Red
    exit 1
}}

# Confirm the service is actually running. --install already verified this
# before returning exit code 0 above, so this is a quick sanity re-check,
# not the primary success signal.
$svc = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if ($null -eq $svc -or $svc.Status -ne 'Running') {{
    Write-Host "✘ Service is not running after install. Check $installDir\\logs" -ForegroundColor Red
    exit 1
}}
Write-Host "✔ Service RUNNING" -ForegroundColor Green

# Cleanup
Remove-Item $tempDir -Recurse -Force -ErrorAction SilentlyContinue

Write-Host ""
Write-Host "===========================================================" -ForegroundColor Green
Write-Host "✔ CloudPanel Agent installed and running" -ForegroundColor Green
Write-Host "  Server:  {server.name}"
Write-Host "  ID:      {server_id}"
Write-Host "  Path:    $installDir"
Write-Host "===========================================================" -ForegroundColor Green
Write-Host ""
Write-Host "This window will close automatically in 5 seconds..." -ForegroundColor DarkGray
Start-Sleep -Seconds 5
Stop-Process -Id $PID -Force
"""
    return HttpResponse(script, content_type="text/plain; charset=utf-8")
