#!/bin/sh
ulimit -d 4194304
exec "$@"
