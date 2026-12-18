#!/usr/bin/env bash
set -Eeuo pipefail
test "$(getconf GNU_LIBC_VERSION)" = "glibc 2.17"
test "$(uname -m)" = x86_64
export PATH="/opt/python/cp313-cp313/bin:$PATH"
python --version
test "$(python -c 'import sys;print(sys.version_info[:2])')" = "(3, 13)"
mkdir -p /work/wheelhouse/licenses /work/out
cp /infra/tools/avatar-runtime-requirements.lock /work/wheelhouse/requirements.lock
# All deployed PyPI dependency bytes are locked against upstream published hashes.
python -m pip download --only-binary=:all: --require-hashes --no-deps -r /work/wheelhouse/requirements.lock -d /work/wheelhouse
python -m pip install --no-index --find-links=/work/wheelhouse --require-hashes -r /work/wheelhouse/requirements.lock
python -m pip install 'cmake==3.31.6' 'ninja==1.11.1.4' 'setuptools==78.1.1' 'wheel==0.45.1'
git clone --branch v1.22.0 --depth 1 https://github.com/microsoft/onnxruntime.git /work/onnxruntime
cd /work/onnxruntime
test "$(git rev-parse HEAD)" = f217402897f40ebba457e2421bc0a4702771968e
git submodule update --init --recursive --depth 1
# CPU-only full ONNX graph support; no transformer training or accelerator providers.
python tools/ci_build/build.py --build_dir /work/ort-build --config Release --update --build --build_wheel --skip_tests --skip_submodule_sync --allow_running_as_root --parallel 2 --cmake_generator Ninja --compile_no_warning_as_error
shopt -s nullglob
wheels=(/work/ort-build/Release/dist/*.whl)
test "${#wheels[@]}" = 1
auditwheel show "${wheels[0]}"
auditwheel repair --plat manylinux_2_17_x86_64 -w /work/wheelhouse "${wheels[0]}"
built=(/work/wheelhouse/onnxruntime-1.22.0-*.whl)
test "${#built[@]}" = 1
printf 'onnxruntime==1.22.0 --hash=sha256:%s\n' "$(sha256sum "${built[0]}" | cut -d' ' -f1)" >> /work/wheelhouse/requirements.lock
cp LICENSE /work/wheelhouse/licenses/ONNXRuntime-LICENSE.txt
cp ThirdPartyNotices.txt /work/wheelhouse/licenses/ONNXRuntime-ThirdPartyNotices.txt
curl -fsSL --retry 3 --max-time 180 https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_det_onnx/resolve/main/inference.onnx -o /work/wheelhouse/inference.onnx
echo 'a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d  /work/wheelhouse/inference.onnx' | sha256sum -c -
curl -fsSL --retry 3 https://raw.githubusercontent.com/PaddlePaddle/PaddleOCR/31dd1984000a3823eb2b71a399feda63b22bf0e0/LICENSE -o /work/wheelhouse/licenses/PaddleOCR-LICENSE.txt
printf '%s\n' 'Model: PaddlePaddle/PP-OCRv5_mobile_det_onnx (Apache-2.0), inference.onnx SHA-256 a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d' 'ONNX Runtime source: https://github.com/microsoft/onnxruntime/commit/f217402897f40ebba457e2421bc0a4702771968e' 'Build image: quay.io/pypa/manylinux2014_x86_64@sha256:87d00d62fe5a878c2ac82a1b6dd025b930ff665db6204298eff11f5d13cd0c35' 'PyPI dependencies: exact versions and wheel SHA-256 in requirements.lock; wheel dist-info carries dependency license notices.' > /work/wheelhouse/licenses/SOURCES.txt
cd /work
python /source/chat/deploy/avatar-text-runtime.py pack /work/wheelhouse /work/out/avatar-text-runtime.zip
python /source/chat/deploy/avatar-text-runtime.py verify /work/out/avatar-text-runtime.zip
(cd /work/out; sha256sum avatar-text-runtime.zip > SHA256SUMS.txt)
