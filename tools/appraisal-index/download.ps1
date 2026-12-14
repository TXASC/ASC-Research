# Download the TxGIO StratMap Land Parcels county zips (the newest "Land Parcels" release) into a cache folder.
# Step 1 of the appraisal ID index rebuild; build.py is step 2. About 6 GB for the 253 county files (Donley is not in the 2026 release).
# A zip already in the cache at the published size is skipped, so a rerun only fetches what is missing.
#   powershell -File tools\appraisal-index\download.ps1 -Cache C:\path\to\txgio-parcels
#   powershell -File tools\appraisal-index\download.ps1 -Cache C:\path\to\txgio-parcels -Counties 48365,48209
param(
  [Parameter(Mandatory=$true)][string]$Cache,
  [string]$Counties = ""
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"   # the progress bar slows Invoke-WebRequest badly
$api = "https://api.tnris.org/api/v1"
$cat = Invoke-RestMethod "$api/collections_catalog?limit=24&offset=0&ordering=-acquisition_date&search=land%20parcels" -TimeoutSec 120
$col = $cat.results | Where-Object { $_.name.Trim() -eq "Land Parcels" } | Select-Object -First 1
if (-not $col) { throw "no Land Parcels collection in the TxGIO catalog" }
# county zips only: the release also has one statewide zip (_48_lp.zip, 2.7 GB) with the same parcels
$res = (Invoke-RestMethod "$api/resources/?collection_id=$($col.collection_id)&limit=1000" -TimeoutSec 120).results |
  Where-Object { $_.resource -match "_48\d{3}_lp\.zip$" }
$want = if ($Counties) { $Counties.Split(",") } else { @() }
New-Item -ItemType Directory -Force $Cache | Out-Null
# build.py reads this to name the release and to find the files
$res | ForEach-Object { [pscustomobject]@{ name = $_.area_type_name; url = $_.resource; size = $_.filesize } } |
  ConvertTo-Json -Depth 3 | Set-Content -Encoding utf8 (Join-Path $Cache "resources.json")
@{ name = $col.name; acquisition_date = $col.acquisition_date; collection_id = $col.collection_id } |
  ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $Cache "collection.json")
"$($col.name) $($col.acquisition_date): $($res.Count) county files"
Add-Type -AssemblyName System.IO.Compression.FileSystem
# The catalog's file size is sometimes stale (Hunt, 2026 release: listed 49.7 MB, served 30.8 MB, a complete zip).
# A zip whose size differs is kept only if every entry reads back with a good CRC; its size goes in sizes.json.
$sizesPath = Join-Path $Cache "sizes.json"
$sizes = @{}
if (Test-Path $sizesPath) { (Get-Content $sizesPath -Raw | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $sizes[$_.Name] = [int64]$_.Value } }
function Test-Zip($p) {
  try { $z = [System.IO.Compression.ZipFile]::OpenRead($p)
    try { foreach ($e in $z.Entries) { $st = $e.Open(); try { $st.CopyTo([System.IO.Stream]::Null) } finally { $st.Dispose() } }; return $true } finally { $z.Dispose() }
  } catch { return $false } }
$i = 0
$failed = @()
foreach ($r in ($res | Sort-Object resource)) {
  $i++
  $file = Split-Path $r.resource -Leaf
  $fips = ($file -split "_")[-2]
  if ($want.Count -and $want -notcontains $fips) { continue }
  $path = Join-Path $Cache $file
  if ((Test-Path $path) -and ((Get-Item $path).Length -eq $r.filesize -or (Get-Item $path).Length -eq $sizes[$file])) { continue }
  for ($try = 1; $try -le 4; $try++) {
    try {
      Invoke-WebRequest -UseBasicParsing $r.resource -OutFile "$path.part" -TimeoutSec 1800
      $got = (Get-Item "$path.part").Length
      if ($got -ne $r.filesize) {
        if (-not (Test-Zip "$path.part")) { throw "size mismatch ($got, catalog $($r.filesize)) and the zip doesn't read back" }
        $sizes[$file] = $got; $sizes | ConvertTo-Json | Set-Content -Encoding utf8 $sizesPath
        "   $file is $got bytes, not the catalog's $($r.filesize); the zip reads back whole, so it is kept"
      }
      Move-Item -Force "$path.part" $path
      "{0,3}/{1} {2,-14} {3,8:N1} MB" -f $i, $res.Count, $r.area_type_name, ($r.filesize / 1MB)
      break
    } catch {
      "   retry $file ($try): $($_.Exception.Message)"
      Start-Sleep -Seconds (5 * $try)
      if ($try -eq 4) { $failed += $file; Remove-Item -ErrorAction SilentlyContinue "$path.part" }
    }
  }
}
if ($failed.Count) { "not downloaded, run again: $($failed -join ', ')"; exit 1 }
"downloads complete"
