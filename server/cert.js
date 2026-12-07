/**
 * Makes a self-signed certificate so the game can be served over HTTPS.
 *
 * Browsers only allow microphone access on secure origins (https:// or
 * localhost), so LAN voice chat needs this. On Windows we generate a PFX once
 * with PowerShell's built-in New-SelfSignedCertificate. Elsewhere we simply
 * skip HTTPS and the game keeps working over plain HTTP (without voice).
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const PFX_PATH = path.join(__dirname, '..', 'cert.pfx');
const PFX_PASS = 'northwind';

let attempted = false;

function ensureCert() {
  if (fs.existsSync(PFX_PATH)) return true;
  if (attempted) return false;
  attempted = true;
  if (process.platform !== 'win32') return false;

  const target = PFX_PATH.replace(/'/g, "''");
  const script = [
    "$ErrorActionPreference = 'Stop'",
    "$c = New-SelfSignedCertificate -DnsName 'northwind','localhost','127.0.0.1' " +
      '-CertStoreLocation Cert:\\CurrentUser\\My -NotAfter (Get-Date).AddYears(10) ' +
      '-KeyExportPolicy Exportable',
    "$sec = ConvertTo-SecureString -String 'northwind' -Force -AsPlainText",
    `Export-PfxCertificate -Cert $c -FilePath '${target}' -Password $sec | Out-Null`,
    'Remove-Item ("Cert:\\CurrentUser\\My\\" + $c.Thumbprint) -Force',
  ].join('; ');

  try {
    execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], {
      stdio: 'ignore',
      timeout: 25000,
    });
    return fs.existsSync(PFX_PATH);
  } catch {
    return false;
  }
}

module.exports = { ensureCert, PFX_PATH, PFX_PASS };
