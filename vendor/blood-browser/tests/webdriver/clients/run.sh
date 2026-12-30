#!/usr/bin/env bash
# Resolve test dependencies outside the source tree. No patched bindings,
# Selenium Manager download or Chrome installation is required for Blood.
set -euo pipefail
cd "$(dirname "$0")/../../.."
exe=${1:?pass the Blood or ChromeDriver executable}
src=tests/webdriver/clients
mkdir -p out/selenium-js out/selenium-java
if [[ ! -s out/selenium-js/node_modules/selenium-webdriver/package.json ]]; then
    timeout 130 npm install --prefix out/selenium-js --save-exact --no-fund --no-audit --ignore-scripts selenium-webdriver@4.55.0
fi
export NODE_PATH="$PWD/out/selenium-js/node_modules"
node -e 'require("node:assert/strict").equal(require("selenium-webdriver/package.json").version, "4.55.0")'
timeout 30 node "$src/javascript.cjs" "$exe"
timeout 240 mvn -B -ntp -f "$src/pom.xml" org.apache.maven.plugins:maven-dependency-plugin:3.8.1:build-classpath "-Dmdep.outputFile=$PWD/out/selenium-java/cp"
cp="out/selenium-java:$(cat out/selenium-java/cp)"
timeout 25 javac -encoding UTF-8 -cp "$cp" -d out/selenium-java "$src/DriverSmoke.java"
timeout 40 java -cp "$cp" DriverSmoke "$exe"
