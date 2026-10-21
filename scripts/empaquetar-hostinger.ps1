# Empaqueta out/ en un .zip listo para subir a public_html en Hostinger.
#
# Por que este script y no Compress-Archive:
# el estandar ZIP exige separadores "/" en las rutas. La API
# ZipFile::CreateFromDirectory de Windows PowerShell escribe "\", y el
# extractor de Hostinger entonces crea archivos llamados "404\index.html"
# en vez de carpetas: el sitio queda sin estilos porque _next/static/
# nunca existe. Aqui las entradas se escriben una por una con "/".

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$raiz = Split-Path -Parent $PSScriptRoot
$origen = Join-Path $raiz "out"
$destino = Join-Path (Split-Path -Parent $raiz) "barbaragamiz-hostinger.zip"

if (-not (Test-Path $origen)) {
  throw "No existe la carpeta out/. Corre primero: npm run build"
}

if (Test-Path $destino) { Remove-Item $destino -Force }

$origenFull = (Get-Item $origen).FullName
$fs = [System.IO.File]::Open($destino, [System.IO.FileMode]::CreateNew)
$zip = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create)

$total = 0
foreach ($f in (Get-ChildItem -Path $origen -Recurse -File -Force)) {
  $rel = $f.FullName.Substring($origenFull.Length + 1).Replace('\', '/')
  [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
    $zip, $f.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  $total++
}
$zip.Dispose(); $fs.Dispose()

# Verificacion: si quedara alguna ruta con "\", el zip esta mal.
$rev = [System.IO.Compression.ZipFile]::OpenRead($destino)
$malas = ($rev.Entries | Where-Object { $_.FullName -like '*\*' }).Count
$rev.Dispose()
if ($malas -gt 0) { throw "El zip quedo con $malas rutas invalidas." }

$mb = [math]::Round((Get-Item $destino).Length / 1MB, 1)
Write-Host "Listo: $total archivos, $mb MB"
Write-Host $destino
