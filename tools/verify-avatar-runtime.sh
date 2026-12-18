#!/usr/bin/env bash
set -Eeuo pipefail
test "$(getconf GNU_LIBC_VERSION)" = 'glibc 2.17'
export PATH="/opt/python/cp313-cp313/bin:$PATH"
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1
mkdir -p /work/check/chat/helpers/images /work/check/chat/bin/current
cp /source/chat/helpers/images/inspect.py /work/check/chat/helpers/images/inspect.py
python -m venv /work/check/venv
py=/work/check/venv/bin/python
"$py" -m pip install --no-index --find-links=/source/chat/wheels313 --require-hashes -r /source/chat/wheels313/requirements.lock
"$py" -I -S /source/chat/deploy/avatar-text-runtime.py install /work/out/avatar-text-runtime.zip /work/check/chat/bin/current
"$py" -I -S /source/chat/deploy/avatar-text-runtime.py install /work/out/avatar-text-runtime.zip /work/check/chat/bin/current
"$py" /work/check/chat/helpers/images/inspect.py avatar-text-preflight /work/check/chat/bin/current/avatar-text | "$py" -c 'import json,sys; assert json.load(sys.stdin)["avatar_text"] is True'
"$py" /infra/tools/verify-avatar-runtime.py
printf '%s\n' 'CentOS 7 glibc 2.17, CPython 3.13, network disabled: archive install, idempotent install, actual preflight, Chinese/English text, plain image and QR checks passed.' | tee /work/out/INFERENCE-VERIFIED.txt
