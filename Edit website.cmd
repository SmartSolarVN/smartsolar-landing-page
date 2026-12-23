@echo off
title SmartSolar website editor
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\edit-server.ps1" %*
if errorlevel 1 pause
