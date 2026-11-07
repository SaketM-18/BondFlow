# ==============================================================
# BondFlow: One-Click Local Launcher
# ==============================================================
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   Starting BondFlow Local Blockchain & Web3 Frontend    " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Ensure Foundry and Node are in PATH
$foundryDir = "C:\Users\medas\.foundry\bin"
if (Test-Path $foundryDir) {
    $env:PATH = "$foundryDir;" + $env:PATH
}
$anvilExe = if (Test-Path "$foundryDir\anvil.exe") { "$foundryDir\anvil.exe" } else { "anvil" }
$forgeExe = if (Test-Path "$foundryDir\forge.exe") { "$foundryDir\forge.exe" } else { "forge" }

# 2. Check if Anvil is already running
$anvilPort = Get-NetTCPConnection -LocalPort 8545 -ErrorAction SilentlyContinue
if (-not $anvilPort) {
    Write-Host "`n[1/3] Launching Anvil local Ethereum node on http://127.0.0.1:8545..." -ForegroundColor Yellow
    Start-Process -FilePath $anvilExe -ArgumentList "--host 127.0.0.1 --port 8545" -WindowStyle Minimized
    
    # Wait for Anvil to respond to RPC
    $ready = $false
    for ($i = 0; $i -lt 15; $i++) {
        Start-Sleep -Milliseconds 800
        try {
            $testRpc = Invoke-RestMethod -Uri "http://127.0.0.1:8545" -Method Post -ContentType "application/json" -Body '{"jsonrpc":"2.0","method":"eth_blockNumber","params":[],"id":1}' -ErrorAction Stop
            if ($testRpc.result) {
                $ready = $true
                break
            }
        } catch {}
    }
    if ($ready) {
        Write-Host "   -> Anvil is running and responding to JSON-RPC on port 8545." -ForegroundColor Green
    } else {
        Write-Host "   -> Warning: Anvil did not respond within 12 seconds. Continuing..." -ForegroundColor DarkYellow
    }
} else {
    Write-Host "`n[1/3] Anvil is already running on port 8545." -ForegroundColor Green
}

# 3. Deploy contracts to Anvil
Write-Host "`n[2/3] Deploying smart contract suite (BondFlow, NFT, Vault, Oracle)..." -ForegroundColor Yellow
& $forgeExe script script/DeployCompleteSuite.s.sol --broadcast --rpc-url http://127.0.0.1:8545

# 4. Print instructions
Write-Host "`n==========================================================" -ForegroundColor Cyan
Write-Host "   METAMASK CONFIGURATION & ACCOUNTS (10,000 ETH EACH)    " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "Network Name : Anvil Local" -ForegroundColor White
Write-Host "RPC URL      : http://127.0.0.1:8545" -ForegroundColor White
Write-Host "Chain ID     : 31337" -ForegroundColor White
Write-Host "Currency     : ETH`n" -ForegroundColor White
Write-Host "Account 0 (Landlord / Deployer):" -ForegroundColor Green
Write-Host "  Address    : 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266" -ForegroundColor Gray
Write-Host "  Private Key: 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" -ForegroundColor Yellow
Write-Host "Account 1 (Tenant):" -ForegroundColor Green
Write-Host "  Address    : 0x70997970C51812dc3A010C7d01b50e0d17dc79C8" -ForegroundColor Gray
Write-Host "  Private Key: 0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d" -ForegroundColor Yellow
Write-Host "`n* NOTE: If MetaMask shows 'Internal JSON-RPC error' due to stale nonces:" -ForegroundColor Cyan
Write-Host "  Open MetaMask -> Settings -> Advanced -> 'Clear activity tab data' (Reset Account)." -ForegroundColor White
Write-Host "==========================================================`n" -ForegroundColor Cyan

# 5. Start Vite Frontend
Write-Host "`n[3/3] Launching Web3 Frontend DApp on http://localhost:3000..." -ForegroundColor Green
Write-Host "`nPress Ctrl+C to stop the server when done.`n" -ForegroundColor Gray
npm run dev
