param(
  [Parameter(Mandatory = $true)]
  [string]$InputPath,

  [Parameter(Mandatory = $true)]
  [string]$OutputDirectory,

  [switch]$PreserveBackground
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$resolvedInput = (Resolve-Path -LiteralPath $InputPath).Path
[System.IO.Directory]::CreateDirectory($OutputDirectory) | Out-Null

$source = [System.Drawing.Bitmap]::FromFile($resolvedInput)

try {
  # Image generation uses a flat chroma-key background. Sampling the top-left
  # pixel keeps this script reusable if a later icon draft uses a different key.
  if (-not $PreserveBackground) {
    $chromaKey = $source.GetPixel(0, 0)
    $source.MakeTransparent($chromaKey)
  }

  $sizes = @(16, 32, 48, 96, 128)
  foreach ($size in $sizes) {
    $output = New-Object System.Drawing.Bitmap(
      $size,
      $size,
      [System.Drawing.Imaging.PixelFormat]::Format32bppArgb
    )

    try {
      $graphics = [System.Drawing.Graphics]::FromImage($output)
      try {
        $graphics.Clear([System.Drawing.Color]::Transparent)
        $graphics.CompositingMode = [System.Drawing.Drawing2D.CompositingMode]::SourceCopy
        $graphics.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
        $graphics.DrawImage($source, 0, 0, $size, $size)
      }
      finally {
        $graphics.Dispose()
      }

      # The generated key is visually flat but contains small compression/color
      # variations. Remove the whole magenta family after resizing so icon edges do
      # not keep an opaque pink square.
      if (-not $PreserveBackground) {
        for ($x = 0; $x -lt $size; $x++) {
          for ($y = 0; $y -lt $size; $y++) {
            $pixel = $output.GetPixel($x, $y)
            $isMagentaKey =
              $pixel.R -gt 120 -and
              $pixel.B -gt 100 -and
              $pixel.G -lt 140 -and
              ($pixel.R - $pixel.G) -gt 35 -and
              ($pixel.B - $pixel.G) -gt 35 -and
              [Math]::Abs($pixel.R - $pixel.B) -lt 120

            if ($isMagentaKey) {
              $output.SetPixel($x, $y, [System.Drawing.Color]::Transparent)
            }
          }
        }
      }

      $outputPath = Join-Path $OutputDirectory "$size.png"
      $output.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)

      if ($size -in @(16, 32, 48)) {
        $activePath = Join-Path $OutputDirectory "$size-active.png"
        $output.Save($activePath, [System.Drawing.Imaging.ImageFormat]::Png)
      }
    }
    finally {
      $output.Dispose()
    }
  }
}
finally {
  $source.Dispose()
}
