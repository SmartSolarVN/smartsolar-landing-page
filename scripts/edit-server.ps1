# Local web server for the text editor. Started by "Edit website.cmd".
# Serves the site at http://localhost:<Port>/ and lets /admin/ save the pages back into this folder.
# Before a page is overwritten, the old version is copied to .editor-backups\<time>\.
param([int]$Port = 4300, [switch]$NoBrowser)
$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path.TrimEnd('\')
$url = "http://localhost:$Port/admin/"
$mime = @{
  '.html'='text/html; charset=utf-8'; '.css'='text/css; charset=utf-8'; '.js'='text/javascript; charset=utf-8'
  '.json'='application/json; charset=utf-8'; '.svg'='image/svg+xml'; '.png'='image/png'; '.jpg'='image/jpeg'
  '.jpeg'='image/jpeg'; '.gif'='image/gif'; '.webp'='image/webp'; '.ico'='image/x-icon'; '.woff'='font/woff'
  '.woff2'='font/woff2'; '.txt'='text/plain; charset=utf-8'; '.xml'='application/xml'
}
$utf8 = New-Object System.Text.UTF8Encoding $false

function Send-Bytes($res, [int]$status, [string]$type, [byte[]]$bytes) {
  $res.StatusCode = $status
  $res.ContentType = $type
  $res.Headers['Cache-Control'] = 'no-store'
  $res.ContentLength64 = $bytes.Length
  $res.OutputStream.Write($bytes, 0, $bytes.Length)
}
function Send-Json($res, [int]$status, $value) {
  Send-Bytes $res $status 'application/json; charset=utf-8' ($utf8.GetBytes((ConvertTo-Json -InputObject $value -Compress)))
}
# Only existing .html pages inside the site folder may be written.
function Get-PagePath([string]$rel) {
  if ($rel -cnotmatch '^[a-z0-9-]+(/[a-z0-9-]+)*\.html$') { throw "Not a page: $rel" }
  $p = Join-Path $Root ($rel -replace '/', '\')
  if (-not (Test-Path -LiteralPath $p -PathType Leaf)) { throw "Page not found: $rel" }
  return $p
}
function Save-Pages($ctx) {
  # Another website can't send this header, so it can't write files through your browser.
  if ($ctx.Request.Headers['X-Site-Editor'] -ne '1') { Send-Json $ctx.Response 403 @{ error = 'Not allowed' }; return }
  $reader = New-Object System.IO.StreamReader $ctx.Request.InputStream, $utf8
  $data = ConvertFrom-Json $reader.ReadToEnd()
  $paths = @($data.files | ForEach-Object { Get-PagePath $_.path })
  $backup = Join-Path $Root (Join-Path '.editor-backups' (Get-Date -Format 'yyyy-MM-dd_HH-mm-ss-fff'))
  for ($i = 0; $i -lt $paths.Count; $i++) {
    $copy = Join-Path $backup ($data.files[$i].path -replace '/', '\')
    [void][IO.Directory]::CreateDirectory((Split-Path $copy))
    [IO.File]::Copy($paths[$i], $copy)
  }
  for ($i = 0; $i -lt $paths.Count; $i++) { [IO.File]::WriteAllText($paths[$i], $data.files[$i].content, $utf8) }
  Write-Host ("Saved {0} page(s) at {1}" -f $paths.Count, (Get-Date -Format 'HH:mm:ss'))
  Send-Json $ctx.Response 200 @{ saved = $paths.Count }
}

# A new image for a page: a/<Folder>/<name>.webp or .jpg. Never overwrites a file.
function Save-Image($ctx) {
  if ($ctx.Request.Headers['X-Site-Editor'] -ne '1') { Send-Json $ctx.Response 403 @{ error = 'Not allowed' }; return }
  $rel = $ctx.Request.QueryString['path']
  if ($rel -cnotmatch '^a/[A-Za-z0-9]+/[a-z0-9-]+\.(webp|jpg)$') { throw "Not an image path: $rel" }
  $p = Join-Path $Root ($rel -replace '/', '\')
  if (-not (Test-Path -LiteralPath (Split-Path $p) -PathType Container)) { throw "Folder not found: $rel" }
  if ($ctx.Request.ContentLength64 -gt 10MB) { throw 'The image is too large.' }
  $bytes = New-Object System.IO.MemoryStream
  $ctx.Request.InputStream.CopyTo($bytes)
  $out = [IO.File]::Open($p, [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite)
  try {
    # the same image again: an earlier save stopped halfway
    if ($out.Length -and $out.Length -ne $bytes.Length) { throw "This image already exists: $rel" }
    if (-not $out.Length) { $bytes.WriteTo($out) }
  } finally { $out.Close() }
  Send-Json $ctx.Response 200 @{ saved = $rel }
}

$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
try { $listener.Start() } catch {
  # Most likely the editor is already open in another window: just show it.
  Write-Host "The editor seems to be running already. Opening $url"
  if (-not $NoBrowser) { Start-Process $url }
  return
}
Write-Host ''
Write-Host "  SmartSolar website editor: $url"
Write-Host '  Keep this window open while you edit. Close it when you are done.'
Write-Host ''
if (-not $NoBrowser) { Start-Process $url }

while ($listener.IsListening) {
  $ctx = $listener.GetContext(); $res = $ctx.Response
  try {
    $path = $ctx.Request.Url.AbsolutePath
    if ($path -eq '/__editor/save' -and $ctx.Request.HttpMethod -eq 'POST') { Save-Pages $ctx; continue }
    if ($path -eq '/__editor/image' -and $ctx.Request.HttpMethod -eq 'POST') { Save-Image $ctx; continue }
    if ($path -eq '/__editor/status') { Send-Json $res 200 @{ local = $true }; continue }
    $p = [IO.Path]::GetFullPath((Join-Path $Root ([Uri]::UnescapeDataString($path).TrimStart('/') -replace '/', '\')))
    $hidden = $path -match '/\.'   # .git, .editor-backups
    if (-not $hidden -and $p.StartsWith("$Root\") -and (Test-Path -LiteralPath $p -PathType Container)) {
      if (-not $path.EndsWith('/')) { $res.StatusCode = 301; $res.RedirectLocation = "$path/"; continue }
      $p = Join-Path $p 'index.html'
    } elseif ($path -eq '/') { $p = Join-Path $Root 'index.html' }
    $status = 200
    if ($hidden -or -not $p.StartsWith("$Root\") -or -not (Test-Path -LiteralPath $p -PathType Leaf)) { $status = 404; $p = Join-Path $Root '404.html' }
    $type = $mime[[IO.Path]::GetExtension($p).ToLower()]
    if (-not $type) { $type = 'application/octet-stream' }
    Send-Bytes $res $status $type ([IO.File]::ReadAllBytes($p))
  } catch {
    Write-Host "Problem: $($_.Exception.Message)"
    try { Send-Json $res 500 @{ error = $_.Exception.Message } } catch { }
  } finally { try { $res.Close() } catch { } }
}
