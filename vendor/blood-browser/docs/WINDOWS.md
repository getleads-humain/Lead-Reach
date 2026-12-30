# Windows x64 CLI

## Install and update

Download [install.ps1](https://github.com/context-dot-dev/blood-browser/releases/latest/download/install.ps1) from the latest release and review it. In x64 PowerShell, run the following commands from its download directory.

```powershell
.\install.ps1 -AddToPath
blood-browser doctor
blood-browser html example.com
```

The installer checks the executable and notices against the release SHA-256 manifest, runs a version check, and installs under `%LOCALAPPDATA%\Programs\Blood Browser`. It needs no administrator rights. Omit `-AddToPath` to leave PATH unchanged. Rerun the installer to update. If your execution policy blocks scripts, download the standalone executable and verify the checksum manually.

The experimental CLI requires an x86-64-v3 CPU with AVX2. It supports HTML, text, Markdown, JavaScript, screenshots and PDFs. Use WSL or Docker for servers, CDP, WebDriver, MCP, agents and saved scripts.

For a specific release, put its `SHA256SUMS`, `NOTICES.txt` and `blood-browser-windows-x64.exe` in one directory. Use `.\install.ps1 -FromDirectory .` there. Use `-InstallDir` for a custom destination. To uninstall, run `.\install.ps1 -Uninstall`, with the same `-InstallDir` if you used one. This removes `blood-browser.exe` and `NOTICES.txt`. If nothing else is in the directory, it also removes the directory and its entry in your user PATH.

To download and install a specific release instead of the latest, pass its tag, for example `.\install.ps1 -Version v1.2.3`. The release must include the Windows executable.

## Standalone executable

Download `blood-browser-windows-x64.exe` and `SHA256SUMS` from the same GitHub release. The experimental executable is unsigned and requires an x86-64-v3 CPU, including AVX2. In PowerShell, check the hash before running it.

```powershell
$exe = 'blood-browser-windows-x64.exe'
$hash = (Get-FileHash $exe -Algorithm SHA256).Hash.ToLower()
if (-not ((Get-Content SHA256SUMS) -contains "$hash  $exe")) { throw 'Unexpected executable hash' }
.\blood-browser-windows-x64.exe text --html '<h1>Hello</h1>'
.\blood-browser-windows-x64.exe html example.com
```

Releases containing the Windows npm package also work with `npx -y @context-dot-dev/blood-browser html example.com`. Leave optional dependencies enabled. Node and the launcher resolve a matching `@context-dot-dev/blood-browser-win32-x64` package locally.

## Scope

Page commands include HTML, text, Markdown, JavaScript evaluation, screenshots and PDFs. Multiple URLs run sequentially. For more than fit on a command line, put them in a UTF-8 text file, one per line, and pass `--urls-file urls.txt`. Each invocation shares a process, so a crash ends the batch. Only open trusted pages. The service, agent, saved scripts, MCP, CDP and WebDriver still need Unix worker support. Windows uses the system DNS resolver. A slow DNS lookup can block the I/O thread.

A fresh Windows installation may have only a few cached trusted roots. On an unknown issuer during a direct handshake, the CLI asks Windows to resolve the chain under its automatic root update policy. The browser then repeats its normal certificate checks against the updated store. If an organization restricts root updates, ask the administrator to provision the required trusted roots. Use `blood-browser doctor` to inspect the count.

## Scripts and JSON from files

Windows PowerShell 5.1 removes the double quotes inside an argument when it starts a program, which breaks JSON. Put the JSON or script in a UTF-8 file and pass its name after `@`. Keep the quotes around `@`, which has its own meaning in PowerShell.

```powershell
'{"about":"p"}' | Set-Content -Encoding utf8 about.json
blood-browser extract example.com --spec '@about.json'
```

This works for `--spec`, `--actions` and `--script`. `'@-'` reads standard input. Don't create the file with `>` in Windows PowerShell 5.1: that writes UTF-16.

## Servers, MCP and agents through WSL

The Linux program runs all of these inside [WSL 2](https://learn.microsoft.com/windows/wsl/install), and Windows programs can connect to it. In a WSL terminal with Ubuntu 20.04 or newer, install it with the same line as on Linux.

```sh
curl -fsSL https://raw.githubusercontent.com/context-dot-dev/blood-browser/main/install.sh | sh
```

Then use it from Windows through `wsl.exe`. Give the full path, because `wsl.exe` doesn't load your shell profile and won't find `blood-browser` alone. Run this command in WSL to find the exact path.

```sh
realpath ~/.local/bin/blood-browser
```

Replace `/home/alex/.local/bin/blood-browser` with that output in the examples below. `--exec` runs that exact Linux path without shell expansion. To use a distribution other than your default one, add `-d` and its name before `--exec`.

```powershell
wsl.exe --exec /home/alex/.local/bin/blood-browser version
```

### MCP

Give an MCP client on Windows this entry. The client starts the server in WSL and talks to it over standard I/O.

```json
{
  "mcpServers": {
    "blood-browser": {
      "command": "wsl.exe",
      "args": ["--exec", "/home/alex/.local/bin/blood-browser", "mcp"]
    }
  }
}
```

For Claude Code, run this in PowerShell instead.

```powershell
claude mcp add blood-browser -- wsl.exe --exec /home/alex/.local/bin/blood-browser mcp
```

[MCP.md](MCP.md) covers the tools and how to allow only some of them.

### Playwright and other clients

Start the server from PowerShell and leave it running.

```powershell
wsl.exe --exec /home/alex/.local/bin/blood-browser serve --cdp --port 9222
```

With WSL's default network settings, a script on Windows connects to the same address as on Linux.

```js
const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
```

Press Ctrl+C to stop the server. `serve`, `serve --webdriver`, `run` and `agent` start the same way. If `agent` needs an API key, set the key and run it in a WSL terminal, because `wsl.exe` doesn't pass on Windows environment variables. Pages load from inside WSL, so `127.0.0.1` in a page address means WSL, not Windows. See [CDP.md](CDP.md) for the protocol and its options.

## Build and test

The Programs workflow cross-compiles on Ubuntu and runs the resulting file on Windows Server 2025. Select `windows_only` in the manual workflow to check this path without publishing. The full release also checks the exact version and SHA-256 of each platform file.

To reproduce the release build from a Linux x64 checkout with the pinned Blood toolchain, Clang, LLD and MinGW-w64 installed, run

```sh
blood pkg fetch
mkdir -p out/win-ir
blood build app.main --emit-ir --target x86_64-pc-windows-msvc -o out/win-ir
packaging/windows/build-x64.sh out/win-ir out/blood-browser-windows-x64.exe
```

Run `node packaging/npm/test/windows.mjs` for the quick packaging test on any host. It uses a synthetic PE header and checks package selection and invalid inputs. The release workflow runs the browser smoke suite on Windows, installs the two tarballs offline and checks the executable bytes, CLI output and exit status.

## Publishing

Keep the Windows npm package registered under the project's scope and configure its npm trusted publisher for `context-dot-dev/blood-browser`, workflow `publish.yml`, environment `npm`. Enable direct `npm publish` and [validate the trusted publisher](https://docs.npmjs.com/trusted-publishers/) with the first successful release within two days of setup. Use the same arrangement as the other platform packages. If registration needs an initial version, use a separate prerelease outside the stable version sequence. The workflow has no long-lived npm token.

Publish runs daily at 02:00 UTC when main has changed since the latest release, or can be dispatched manually from main for a hotfix. After CI passes, it attaches the verified executable and checksum to the GitHub release. The npm job publishes the Windows package first and verifies each platform's integrity before uploading the launcher. A failed Windows publication stops the npm job. Correct the registry configuration and rerun the workflow at the same commit to reuse the released files. Never replace a published version with different bytes.

## Tab completion

[completion.ps1](../packaging/windows/completion.ps1) completes commands, options and file names in Windows PowerShell 5.1 and PowerShell 7. It is not part of the releases or installed by `install.ps1`, so save it from this repository and review it. `blood-browser` must be on PATH. To turn completion on for the current session, run the script from its directory. If your execution policy blocks a downloaded copy, run `Unblock-File .\completion.ps1` first.

```powershell
.\completion.ps1
```

To turn it on for every session, add a line with the full path of your copy to the file named by `$PROFILE`.

```powershell
& 'C:\path\to\completion.ps1'
```

Type `blood-browser ` and press Tab for commands, or `blood-browser screenshot --f` and Tab for matching options. Windows PowerShell 5.1 needs at least one letter after `--`. The names and descriptions come from the program's own help, which is read once per session, so open a new session after an update. All page commands share one list of options.
