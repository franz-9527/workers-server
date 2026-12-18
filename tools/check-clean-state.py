#!/usr/bin/env python3
"""Check staged repository contents after isolated validation has been cleaned up."""
import argparse
from pathlib import Path
import subprocess
import sys

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--require-acceptance", action="store_true",
                    help="Require the reviewed permanent acceptance workflow after installation.")
args = parser.parse_args()

root = Path(__file__).resolve().parents[1]
expected = {
    "README.md",
    ".gitignore",
    "tools/check-clean-state.py",
    ".github/workflows/actions-housekeeping.yml",
}
result = subprocess.run(
    ["git", "ls-files", "--stage", "-z"], cwd=root, check=True, capture_output=True
)
actual = set()
invalid = []
for entry in result.stdout.split(b"\0"):
    if not entry:
        continue
    metadata, raw_path = entry.split(b"\t", 1)
    mode, _, stage = metadata.split()
    path = raw_path.decode("utf-8", errors="surrogateescape")
    actual.add(path)
    if mode not in (b"100644", b"100755") or stage != b"0":
        invalid.append(path)

acceptance = ".github/workflows/isolated-acceptance.yml"
# Exactly one additional named infrastructure file is supported. During
# transition, its absence is allowed unless strict activation is requested.
request = ".github/acceptance-request.json"
avatar_build = {
    ".github/workflows/avatar-runtime.yml",
    ".github/workflows/chat-ocr-runtime.yml",
    "tools/verify-chat-ocr-runtime.py",
    "tools/build-avatar-runtime.sh",
    "tools/verify-avatar-runtime.sh",
    "tools/verify-avatar-runtime.py",
    "tools/avatar-runtime-requirements.lock",
}
allowed = expected | {acceptance, request} | avatar_build
required = expected | {acceptance} if args.require_acceptance else expected
unexpected = sorted(actual - allowed)
missing = sorted(required - actual)
if unexpected or missing or invalid:
    for label, paths in (("Unexpected tracked file", unexpected),
                         ("Missing infrastructure file", missing),
                         ("Invalid mode or unresolved merge", sorted(set(invalid)))):
        for path in paths:
            print(f"{label}: {path!r}", file=sys.stderr)
    print("Stage cleanup changes with git add -A before checking.", file=sys.stderr)
    sys.exit(1)

print(f"Clean-state check passed: {len(actual)} infrastructure files in the Git index.")
