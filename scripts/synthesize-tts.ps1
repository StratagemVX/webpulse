param(
  [Parameter(Mandatory=$true)][string]$ManifestPath
)

Add-Type -AssemblyName System.Speech
$items = Get-Content -Raw -Path $ManifestPath | ConvertFrom-Json

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$voices = $synth.GetInstalledVoices() | ForEach-Object { $_.VoiceInfo.Name }
if ($voices -contains "Microsoft David Desktop") {
  $synth.SelectVoice("Microsoft David Desktop")
} elseif ($voices -contains "Microsoft Zira Desktop") {
  $synth.SelectVoice("Microsoft Zira Desktop")
}
$synth.Rate = 1
$synth.Volume = 100

$results = @()
foreach ($item in $items) {
  $outWav = $item.wavPath
  $dir = Split-Path -Parent $outWav
  if (!(Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }

  $synth.SetOutputToWaveFile($outWav)
  $synth.Speak($item.text)
  $synth.SetOutputToNull()

  # Read exact WAV duration from RIFF header (bytes 28..31 = AvgBytesPerSec, fileLength - 44 = data bytes)
  $bytes = [System.IO.File]::ReadAllBytes($outWav)
  $byteRate = [BitConverter]::ToInt32($bytes, 28)
  $dataBytes = $bytes.Length - 44
  $durationSec = [Math]::Round($dataBytes / [Math]::Max(1, $byteRate), 3)

  $results += [PSCustomObject]@{
    id = $item.id
    sceneId = $item.sceneId
    wavPath = $outWav
    durationSec = $durationSec
  }
}

$synth.Dispose()
$results | ConvertTo-Json -Compress
