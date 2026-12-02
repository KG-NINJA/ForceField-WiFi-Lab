param(
    [string]$Target = "AUTO_GATEWAY",
    [string]$Url = "ws://127.0.0.1:8080/sensor",
    [ValidateRange(100, 2000)][int]$IntervalMs = 250,
    [ValidateRange(2, 500)][int]$WindowSize = 40
)
$ErrorActionPreference = "Stop"
if ($Target -eq "AUTO_GATEWAY") {
    $wifi = @(Get-NetAdapter -Physical | Where-Object {
        $_.Status -eq "Up" -and [int]$_.NdisPhysicalMedium -in 1, 9
    })
    $hops = @(foreach ($adapter in $wifi) {
        (Get-NetIPConfiguration -InterfaceIndex $adapter.ifIndex).IPv4DefaultGateway.NextHop
    })
    $hops = @($hops | Where-Object { $_ } | Sort-Object -Unique)
    if ($hops.Count -ne 1) { throw "Select an IPv4 gateway with -Target. No unique active Wi-Fi gateway found." }
    $Target = $hops[0]
}
$ip = [ipaddress]::Parse($Target)
if ($ip.AddressFamily -ne [Net.Sockets.AddressFamily]::InterNetwork) { throw "Specify an IPv4 address." }
Write-Host "ICMP target: $ip. Ctrl+C stops measurement."
$ping = [Net.NetworkInformation.Ping]::new()
try {
    while ($true) {
        $socket = [Net.WebSockets.ClientWebSocket]::new()
        try {
            $socket.ConnectAsync([uri]$Url, [Threading.CancellationToken]::None).GetAwaiter().GetResult() | Out-Null
            while ($socket.State -eq 'Open') {
                $latency = $null
                try {
                    $reply = $ping.Send($ip, 750)
                    if ($reply.Status -eq 'Success') { $latency = $reply.RoundtripTime }
                } catch [Net.NetworkInformation.PingException] {}
                $json = @{target=$ip.ToString(); latency=$latency; window=$WindowSize} | ConvertTo-Json -Compress
                $bytes = [ArraySegment[byte]]::new([Text.Encoding]::UTF8.GetBytes($json))
                $socket.SendAsync($bytes, 'Text', $true, [Threading.CancellationToken]::None).GetAwaiter().GetResult() | Out-Null
                Start-Sleep -Milliseconds $IntervalMs
            }
        } catch {
            Write-Warning $_.Exception.Message
        } finally { $socket.Dispose() }
        Start-Sleep -Seconds 1
    }
} finally { $ping.Dispose() }
