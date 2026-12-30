#!/usr/bin/env bash
# Ubuntu runners often ship these packages. Only use apt's network path for
# missing packages; the same dependencies are required on Jog and GitHub.
set -euo pipefail

missing=()
for package do
  if [[ $(dpkg-query -W -f='${db:Status-Status}' "$package" 2>/dev/null) != installed ]]; then
    missing+=("$package")
  fi
done
if (("${#missing[@]}")); then
  sudo apt-get update -qq
  sudo apt-get install -y -qq "${missing[@]}"
fi
