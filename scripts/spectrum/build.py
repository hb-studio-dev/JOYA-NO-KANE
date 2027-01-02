"""Rebuild the embedded Spectrum modules. Tested with Zig 0.14.1.

    python3 scripts/spectrum/build.py
    python3 scripts/spectrum/build.py --check

Set ZIG to the path of the zig executable if needed. The player loads
the embedded modules directly and works offline without a C compiler.
"""
import base64
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

here = Path(__file__).resolve().parent
page = here.parents[1] / "index.html"
modules = {}
with tempfile.TemporaryDirectory() as tmp:
    for name in ("modes", "meter", "fft", "shell", "field"):
        target = Path(tmp) / f"{name}.wasm"
        # No reassociation or fused operations. The reference JS rounds
        # products and sums separately, including inside each recurrence.
        subprocess.run([
            os.environ.get("ZIG", "zig"), "cc", "--target=wasm32-freestanding",
            "-O3", "-fno-slp-vectorize", "-msimd128", "-ffp-contract=off",
            "-fno-fast-math", "-fno-builtin", "-nostdlib", "-Wl,--no-entry",
            "-Wl,--export-memory", "-Wl,--strip-all", "-Wl,-z,stack-size=65536",
            str(here / f"{name}.c"), "-o", str(target),
        ], check=True)
        modules[name] = base64.b64encode(target.read_bytes()).decode("ascii")

original = page.read_text(encoding="utf-8")
line = "const spectrumModules=" + json.dumps(modules, separators=(",", ":")) + ";"
result, count = re.subn(r"^const spectrumModules=.*;$", line, original, flags=re.M)
if count != 1:
    sys.exit("Expected one inline module declaration")
shaders = {name: (here / f"{name}.wgsl").read_text(encoding="utf-8")
           for name in ("double", "fft", "field")}
line = "const spectrumShaders=" + json.dumps(shaders, separators=(",", ":")) + ";"
result, count = re.subn(r"^const spectrumShaders=.*;$", lambda _: line, result, flags=re.M)
if count != 1:
    sys.exit("Expected one inline shader declaration")
if "--check" in sys.argv:
    if result != original:
        sys.exit("Embedded modules differ from the current build")
else:
    page.write_text(result, encoding="utf-8")
