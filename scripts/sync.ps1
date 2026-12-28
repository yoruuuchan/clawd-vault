param(
    [string]$Slug = ""
)

# Refresh archived Clawd repositories listed in MANIFEST.json.
# Clones into a staging directory first so an upstream 404/takedown never deletes an existing backup.

$root = Split-Path -Parent $PSScriptRoot
$manifestPath = Join-Path $root "MANIFEST.json"
if (-not (Test-Path $manifestPath)) {
    Write-Error "MANIFEST.json not found at $manifestPath"
    exit 1
}

$manifest = Get-Content -Path $manifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
$targets = if ($Slug) {
    @($manifest.repos | Where-Object { $_.slug -eq $Slug })
} else {
    @($manifest.repos)
}

if ($targets.Count -eq 0) {
    Write-Error "No matching repository found for slug: $Slug"
    exit 1
}

$updated = 0
$unchanged = 0
$preservedOnFail = 0

foreach ($entry in $targets) {
    $relPath = $entry.local_path -replace '/', '\'
    $dest = Join-Path $root $relPath
    $stage = Join-Path $root ("_staging_" + $entry.slug)

    if (Test-Path $stage) {
        Remove-Item -Recurse -Force $stage
    }

    Write-Host ("Checking " + $entry.repo + " (" + $entry.branch + ") ...")
    $httpsUrl = "https://github.com/" + $entry.repo + ".git"
    & git -c core.longpaths=true clone -q --depth 1 --single-branch --branch $entry.branch $httpsUrl $stage
    if ($LASTEXITCODE -ne 0) {
        if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
        $sshUrl = "git@github.com:" + $entry.repo + ".git"
        & git -c core.longpaths=true clone -q --depth 1 --single-branch --branch $entry.branch $sshUrl $stage
    }

    if ($LASTEXITCODE -ne 0) {
        if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
        Write-Warning ("Upstream unavailable for " + $entry.repo + " - existing local copy preserved.")
        $preservedOnFail++
        continue
    }

    $newSha = (& git -C $stage rev-parse HEAD).Trim()
    $newDate = (& git -C $stage show -s --format=%ci HEAD).Trim()
    $tracked = @(& git -C $stage ls-files).Count
    Remove-Item -Recurse -Force (Join-Path $stage ".git")

    if ($newSha -eq $entry.commit -and (Test-Path $dest)) {
        Remove-Item -Recurse -Force $stage
        Write-Host ("  Unchanged at " + $newSha.Substring(0, 7))
        $unchanged++
        continue
    }

    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    if (Test-Path $dest) {
        Remove-Item -Recurse -Force $dest
    }
    Move-Item -Path $stage -Destination $dest

    $sizeBytes = (Get-ChildItem -Path $dest -Recurse -File -Force | Measure-Object -Property Length -Sum).Sum
    $entry.commit = $newSha
    $entry.commit_date = $newDate
    $entry.tracked_files = $tracked
    $entry.size_mb = [math]::Round($sizeBytes / 1MB, 2)
    $entry.archived_at = (Get-Date).ToString("yyyy-MM-dd")

    Write-Host ("  Updated to " + $newSha.Substring(0, 7) + " (" + $entry.size_mb + " MB)")
    $updated++
}

$manifest.updated_at = (Get-Date).ToString("yyyy-MM-ddTHH:mm:ssK")
$manifest.total_size_mb = [math]::Round((($manifest.repos | Measure-Object -Property size_mb -Sum).Sum), 2)
$json = $manifest | ConvertTo-Json -Depth 5
[System.IO.File]::WriteAllText($manifestPath, $json + "`n", (New-Object System.Text.UTF8Encoding($false)))

Write-Host ""
Write-Host ("Sync finished: updated=" + $updated + ", unchanged=" + $unchanged + ", preserved_on_fail=" + $preservedOnFail)
