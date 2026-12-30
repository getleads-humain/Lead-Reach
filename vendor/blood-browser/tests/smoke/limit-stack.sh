#!/bin/sh
# Run the Unix depth test with less stack than a typical page gets.
ulimit -s "$1" 2>/dev/null || :
shift
exec "$@"
