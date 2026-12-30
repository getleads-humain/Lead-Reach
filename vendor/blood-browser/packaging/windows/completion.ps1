# Tab completion of blood-browser commands and options for Windows PowerShell 5.1 and PowerShell 7.
# Run it once per session, for example from $PROFILE. The names and tooltips come from the built-in help
# of the blood-browser on PATH, which loads no page. Each help text is read once per session.
$null = New-Module {
    $cache = @{}

    # What the program prints for these arguments: no lines if it fails or takes too long.
    function Read-Help([string]$Exe, [string]$Arguments) {
        $key = "$Exe $Arguments"
        if (-not $cache.ContainsKey($key)) {
            $cache[$key] = @()
            $info = New-Object Diagnostics.ProcessStartInfo $Exe, $Arguments
            $info.UseShellExecute = $false
            $info.CreateNoWindow = $true
            $info.RedirectStandardInput = $true
            $info.RedirectStandardOutput = $true
            $info.RedirectStandardError = $true
            $info.StandardOutputEncoding = [Text.Encoding]::UTF8
            $process = $null
            try {
                $watch = [Diagnostics.Stopwatch]::StartNew()
                $process = [Diagnostics.Process]::Start($info)
                $process.StandardInput.Close()
                $null = $process.StandardError.ReadToEndAsync()
                $output = $process.StandardOutput.ReadToEndAsync()
                $ended = $output.Wait(3000) -and $process.WaitForExit([Math]::Max(0, 3000 - [int]$watch.ElapsedMilliseconds))
                if ($ended -and $process.ExitCode -eq 0) { $cache[$key] = $output.Result -split '\r?\n' }
            } finally {
                if ($process) {
                    if (-not $process.HasExited) {
                        $treeKill = $process.GetType().GetMethod('Kill', [Type[]]@([bool]))
                        if ($treeKill) { $null = $treeKill.Invoke($process, @($true)) } else { $process.Kill() }
                        $null = $process.WaitForExit(1000)
                    }
                    $process.Close()
                    $process.Dispose()
                }
            }
        }
        $cache[$key]
    }

    # Commands and their descriptions, from the first paragraph of the help:
    #   html: page markup; text: plain text
    #   tables --format json|csv; run FILE.js: execute a page script
    function Read-Commands([string]$Exe) {
        $commands = [ordered]@{}
        foreach ($line in Read-Help $Exe '--help') {
            if (-not $line.Trim()) { break }
            foreach ($entry in $line.Trim() -split ';\s+') {
                if ($entry -cmatch '^([a-z][a-z-]*)(:| --| [A-Z]\S*:)' -and -not $commands.Contains($Matches[1])) {
                    $commands[$Matches[1]] = $entry
                }
            }
        }
        $commands
    }

    # Options and their descriptions. Two spaces separate them, and long descriptions continue on the next line:
    #   -o, --output <OUTPUT>    File, or - for stdout (default)
    function Read-Options([string]$Exe, [string]$Command) {
        $options = New-Object Collections.Specialized.OrderedDictionary ([StringComparer]::Ordinal)
        $names = @()
        foreach ($line in Read-Help $Exe "$Command --help") {
            if ($line -match '^\s+(-.*?)\s{2,}(\S.*)$') {
                $head, $text = $Matches[1], $Matches[2]
                $names = @([regex]::Matches($head, '(?<=^|, )--?[A-Za-z][\w-]*') | ForEach-Object { $_.Value })
                foreach ($name in $names) { $options[$name] = "$head  $text" }
            } elseif ($line -match '^\s+(\S.*)$') {
                foreach ($name in $names) { $options[$name] += " $($Matches[1])" }
            } else {
                $names = @()
            }
        }
        $options
    }

    # No result makes PowerShell complete a file name, as it does without this script.
    Register-ArgumentCompleter -Native -CommandName 'blood-browser', 'blood-browser.exe' -ScriptBlock {
        param($word, $ast, $cursor)
        try {
            $exe = (Get-Command blood-browser -CommandType Application -TotalCount 1 -ErrorAction Ignore).Path
            if (-not $exe) { return }
            $before = @($ast.CommandElements | Where-Object { $_.Extent.EndOffset -lt $cursor })
            $found = Read-Commands $exe
            $type = 'ParameterValue'
            if ($before.Count -gt 1) {
                $command = $before[1].Extent.Text
                if ("$word" -notlike '-*' -or -not $found.Contains($command)) { return }
                $found = Read-Options $exe $command
                $type = 'ParameterName'
            }
            foreach ($name in $found.Keys) {
                if ($name.StartsWith("$word", [StringComparison]::Ordinal)) {
                    New-Object Management.Automation.CompletionResult $name, $name, $type, $found[$name]
                }
            }
        } catch { }
    }
    Export-ModuleMember
}
