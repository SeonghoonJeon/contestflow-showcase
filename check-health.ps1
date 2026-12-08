param(
    [Parameter(Mandatory = $true)]
    [uri]$LocalBaseUrl,
    [uri]$PublicBaseUrl
)

$ErrorActionPreference = 'Stop'

if ($LocalBaseUrl.Scheme -notin @('http', 'https') -or -not $LocalBaseUrl.IsLoopback) {
    throw 'LocalBaseUrl must use HTTP or HTTPS on a loopback address.'
}
if ($PublicBaseUrl -and ($PublicBaseUrl.Scheme -ne 'https' -or $PublicBaseUrl.IsLoopback)) {
    throw 'PublicBaseUrl must use HTTPS on an external address.'
}

Add-Type -AssemblyName System.Net.Http
$handler = New-Object System.Net.Http.HttpClientHandler
$handler.AllowAutoRedirect = $false
$handler.UseCookies = $false
$client = New-Object System.Net.Http.HttpClient($handler)
$client.Timeout = [TimeSpan]::FromSeconds(10)
$client.DefaultRequestHeaders.Add('ngrok-skip-browser-warning', '1')

function Get-ServiceHealth {
    param([string]$Scope, [uri]$BaseUrl)

    $result = [ordered]@{
        scope = $Scope
        httpStatus = $null
        server = 'UNKNOWN'
        database = 'UNKNOWN'
        ready = $false
    }
    try {
        $healthUrl = [uri]::new($BaseUrl, '/api/health')
        $response = $client.GetAsync($healthUrl).GetAwaiter().GetResult()
        try {
            $result.httpStatus = [int]$response.StatusCode
            if ($response.IsSuccessStatusCode) {
                $payload = $response.Content.ReadAsStringAsync().GetAwaiter().GetResult() | ConvertFrom-Json
                $result.server = if ($payload.status -eq 'UP') { 'UP' } else { 'DOWN' }
                $result.database = if ($payload.database -eq 'UP') { 'UP' } else { 'DOWN' }
                $result.ready = $result.server -eq 'UP' -and $result.database -eq 'UP'
            }
        } finally {
            $response.Dispose()
        }
    } catch {
        $result.error = 'Health response was unavailable or invalid.'
    }
    [pscustomobject]$result
}

try {
    $results = @(Get-ServiceHealth -Scope 'local' -BaseUrl $LocalBaseUrl)
    if ($PublicBaseUrl) {
        $results += Get-ServiceHealth -Scope 'public' -BaseUrl $PublicBaseUrl
    }
    ConvertTo-Json -InputObject $results
    if ($results.ready -contains $false) { exit 1 }
} finally {
    $client.Dispose()
}
