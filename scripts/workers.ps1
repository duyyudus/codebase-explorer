param(
    [Parameter(Mandatory)][string]$Root,
    [switch]$SerialRecovery,
    [ValidateRange(1,16)][int[]]$Counts = @(8,2,16,4,12,6,6,12,4,16,2,8)
)
$ErrorActionPreference = "Stop"
$baseline = $null
foreach ($count in $Counts) {
    $info = [Diagnostics.ProcessStartInfo]::new("node")
    $info.UseShellExecute = $false
    $info.RedirectStandardOutput = $true
    foreach ($arg in @("--import","tsx","scripts/worker-run.ts",$Root,"$count")) { $info.ArgumentList.Add($arg) }
    if ($SerialRecovery) { $info.ArgumentList.Add("--serial-recovery") }
    $parent = [Diagnostics.Process]::Start($info)
    $children = @()
    $peak = 0L
    $line = $parent.StandardOutput.ReadLineAsync()
    try {
        while ($true) {
            if ($line.IsCompleted) {
                $msg = $line.Result
                if ($msg -eq "end") { break }
                if ($msg -notmatch "^pid (\d+)$") { throw "Unexpected benchmark response $msg" }
                $child = [Diagnostics.Process]::GetProcessById([int]$Matches[1])
                $null = $child.Handle
                $children += $child
                $line = $parent.StandardOutput.ReadLineAsync()
                continue
            }
            $parent.Refresh()
            $bytes = $parent.WorkingSet64
            foreach ($child in $children) {
                $child.Refresh()
                if (!$child.HasExited) {
                    try { $bytes += $child.WorkingSet64 } catch { if (!$child.HasExited) { throw } }
                }
            }
            $peak = [Math]::Max($peak,$bytes)
            $null = $line.Wait(50)
        }
        $result = $parent.StandardOutput.ReadLine() | ConvertFrom-Json
        $parent.WaitForExit()
        # Serial indexing runs in the parent process.
        $expectedChildren = if ($count -eq 1) { 0 } else { $count }
        if ($parent.ExitCode -ne 0 -or $children.Count -ne $expectedChildren) { throw "Unexpected process count or exit code" }
        $cpu = $result.parentCpu
        foreach ($child in $children) {
            $child.WaitForExit()
            $cpu += $child.TotalProcessorTime.TotalSeconds
        }
        if (!$baseline) { $baseline = $result.hash }
        if ($result.hash -ne $baseline) { throw "Snapshot mismatch" }
        [pscustomobject]@{
            workers=$count
            seconds=[Math]::Round($result.seconds,3)
            peakMiB=[Math]::Round($peak/1MB,1)
            cpuSeconds=[Math]::Round($cpu,2)
            cpuPercent=[Math]::Round(100*$cpu/$result.seconds/$result.threads,1)
            hash=$result.hash
        } | ConvertTo-Json -Compress
    } finally {
        foreach ($child in $children) { $child.Dispose() }
        $parent.Dispose()
    }
}
