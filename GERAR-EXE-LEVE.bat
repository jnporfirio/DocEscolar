@echo off
setlocal EnableDelayedExpansion
chcp 65001 >nul
title DocEscolar - Criador do .EXE leve (Tauri)

echo ========================================================
echo   DocEscolar - Criador do .EXE leve (Tauri)
echo ========================================================
echo.
echo   Esse .EXE e leve porque usa o navegador que ja vem
echo   no Windows (WebView2). Nao e o Electron, que e pesado.
echo.

REM ---------- 1. Node.js ----------
echo Procurando o Node...
REM O Node pode estar instalado, mas o Windows nao acha ele.
REM Isso acontece muito. Por isso procuramos em TODAS as
REM pastas onde ele costuma ficar, antes de abrir o site.
set "NODE_FOUND="
for %%D in ("%ProgramFiles%\nodejs" "%ProgramFiles(x86)%\nodejs" "%LOCALAPPDATA%\Programs\nodejs" "%USERPROFILE%\scoop\apps\nodejs\current" "%ProgramData%\chocolatey\bin" "C:\nodejs") do (
  if exist "%%~D\node.exe" (
    echo   Achei em: %%~D
    set "PATH=!PATH!;%%~D"
    set "NODE_FOUND=1"
  )
)
REM Versoes instaladas pelo nvm (uma pasta por versao)
for /D %%D in ("%APPDATA%\nvm\v*") do (
  if exist "%%D\node.exe" (
    echo   Achei em: %%D
    set "PATH=!PATH!;%%D"
    set "NODE_FOUND=1"
  )
)
for /D %%D in ("%USERPROFILE%\AppData\Local\nvm\v*") do (
  if exist "%%D\node.exe" (
    echo   Achei em: %%D
    set "PATH=!PATH!;%%D"
    set "NODE_FOUND=1"
  )
)
call node -v >nul 2>nul
if %errorlevel% neq 0 (
  echo.
  echo [AVISO] Nao achei o Node, mesmo procurando em tudo.
  echo.
  echo Nao vou abrir o site sozinho. Faz assim:
  echo.
  echo 1. Fecha esta janela e REINICIA o computador.
  echo    (Depois de instalar o Node, o Windows so acha ele
  echo     depois de reiniciar.)
  echo 2. Abre o GERAR-EXE-LEVE.bat de novo.
  echo.
  echo Se mesmo depois de reiniciar nao der certo, abre o
  echo menu Iniciar, escreve cmd, aperta Enter, escreve
  echo node -v e aperta Enter. Me manda o que apareceu.
  echo.
  echo Quer abrir o site do Node agora para instalar de novo?
  echo Digita S e aperta Enter, ou so aperta Enter para sair.
  set /p "ABRIR= Abrir o site do Node? (S para sim) "
  if /i "!ABRIR!"=="S" start "" "https://nodejs.org/pt"
  pause
  exit /b 1
)
echo Node encontrado:
call node -v
call npm -v
echo.

REM ---------- 2. Rust ----------
where cargo >nul 2>nul
if %errorlevel% neq 0 (
  echo [1/5] O Rust ainda nao esta instalado. Vou instalar agora...
  echo       (Ele e baixado do site oficial rustup.rs. Pode demorar alguns minutos.)
  echo.
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri https://win.rustup.rs/x86_64 -OutFile %TEMP%\rustup-init.exe"
  if %errorlevel% neq 0 (
    echo.
    echo [ERRO] Nao consegui baixar o instalador do Rust.
    echo       Verifique a internet e tente de novo.
    pause
    exit /b 1
  )
  echo       Instalando o Rust... clique em Avancar quando aparecer a tela.
  start /wait "" "%TEMP%\rustup-init.exe"
  del "%TEMP%\rustup-init.exe" >nul 2>nul
  echo.
  echo [AVISO] Feche esta janela e abra este arquivo de novo,
  echo         para o Windows reconhecer o Rust instalado.
  pause
  exit /b 0
)

REM ---------- 3. Ferramentas do Windows (só na 1a vez) ----------
echo [2/5] Verificando as ferramentas do Windows...
REM O compilador C++ (cl.exe) nao fica no caminho normal do Windows,
REM mesmo depois de instalado. Por isso procuramos pelo "vswhere",
REM um programinha da Microsoft que diz onde o Visual Studio esta.
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
set "VS_FOUND="
if exist "%VSWHERE%" (
  for /f "delims=" %%i in ('"%VSWHERE%" -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath 2^>nul') do set "VS_FOUND=%%i"
)
if "%VS_FOUND%"=="" (
  echo.
  echo [AVISO] Falta o "Visual Studio Build Tools" (ferramenta da Microsoft
  echo         para compilar programas). Vou abrir a pagina oficial.
  echo.
  echo 1. Na pagina, baixe o "Build Tools" e instale.
  echo 2. Na instalacao, marque a opcao "Desenvolvimento para desktop com C++".
  echo 3. Depois de instalar, feche esta janela e abra este arquivo de novo.
  echo.
  start "" "https://visualstudio.microsoft.com/visual-cpp-build-tools/"
  pause
  exit /b 1
)

echo.
echo.
echo [3/5] Limpando a montagem antiga e instalando as partes do projeto...
echo       (Apaga a pasta dist para montar tudo do zero, sem arquivo velho.)
if exist dist rmdir /s /q dist
call npm ci
if %errorlevel% neq 0 (
  echo.
  echo [ERRO] Falha ao instalar as partes do projeto.
  echo       Verifique a internet e tente de novo.
  pause
  exit /b 1
)

echo.
echo [4/5] Montando o DocEscolar...
call npm run build
if %errorlevel% neq 0 (
  echo.
  echo [ERRO] Falha ao montar o aplicativo.
  pause
  exit /b 1
)

echo.
echo [5/5] Gerando o .EXE leve...
call npx tauri build
if %errorlevel% neq 0 (
  echo.
  echo [ERRO] Falha ao gerar o .EXE.
  pause
  exit /b 1
)

echo.
echo ========================================================
echo   PRONTO! Seu .EXE leve foi criado!
echo   Pasta: %cd%\src-tauri\target\release
echo   Arquivo: DocEscolar.exe
echo.
echo   Ele tambem tem um instalador em:
echo   src-tauri\target\release\bundle\nsis
echo ========================================================
echo.
if exist "src-tauri\target\release\DocEscolar.exe" (
  explorer /select,"%cd%\src-tauri\target\release\DocEscolar.exe"
) else (
  explorer "%cd%\src-tauri\target\release"
)
pause
