#!/bin/sh
set -eu
cd -P "$(dirname "$0")"
for command in python3 python; do
    if command -v "$command" >/dev/null 2>&1 &&
       "$command" -I -c 'import sys; sys.exit(sys.version_info < (3, 10))' >/dev/null 2>&1; then
        exec "$command" -I runtime/bridge.py
    fi
done
printf '%s\n' 'Install Python 3.10+ for the local bridge or open Vertex.html offline.' \
              '使用本机服务需安装 Python 3.10 或更高版本。也可直接打开 Vertex.html 离线阅读。'
if command -v xdg-open >/dev/null 2>&1; then
    exec xdg-open ./Vertex.html
elif command -v open >/dev/null 2>&1; then
    exec open ./Vertex.html
fi
