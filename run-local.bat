@echo off
title BondFlow Local Environment Launcher
echo ==========================================================
echo    Starting BondFlow Local Blockchain & Web3 Frontend
echo ==========================================================

powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run-local.ps1"
pause
