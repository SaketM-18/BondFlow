# ==============================================================
# BondFlow: One-Click Local Launcher
# ==============================================================
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   Starting BondFlow Local Blockchain & Web3 Frontend    " -ForegroundColor Cyan
Write-Host "==========================================================" -ForegroundColor Cyan

# 1. Ensure Foundry and Node are in PATH
$env:PATH = "C:\Users\medas\.foundry\bin;" + $env:PATH
$env:Path = [System.Environment]::GetEnvironmentVariable("Path","Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path","User") + ";" + $env:PATH

# 2. Check if Anvil is already running
$anvilPort = Get-NetTCPConnection -LocalPort 8545 -ErrorAction SilentlyContinue
if (-not $anvilPort) {
    Write-Host "`n[1/3] Launching Anvil local Ethereum node in background..." -ForegroundColor Yellow
    Start-Process -FilePath "anvil" -ArgumentList "--host 127.0.0.1 --port 8545" -WindowStyle Minimized
    Start-Sleep -Seconds 2
} else {
    Write-Host "`n[1/3] Anvil is already running on port 8545." -ForegroundColor Green
}

# 3. Deploy contracts to Anvil
Write-Host "`n[2/3] Deploying smart contract suite (BondFlow, NFT, Vault, Oracle)..." -ForegroundColor Yellow
forge script script/DeployCompleteSuite.s.sol --broadcast --rpc-url http://127.0.0.1:8545

# 4. Start Vite Frontend
Write-Host "`n[3/3] Launching Web3 Frontend DApp on http://localhost:3000..." -ForegroundColor Green
Write-Host "`nPress Ctrl+C to stop the server when done.`n" -ForegroundColor Gray
npm run dev
