"""Reconstruct the original QA-verified R2 .blend from the repository's R1.

Install zstandard==0.25.0, then run ``python restore_scene.py``.
"""
from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import struct
import tempfile
from pathlib import Path

try:
    import zstandard as zstd
except ImportError as exc:
    raise SystemExit("Install the decoder with: python -m pip install zstandard==0.25.0") from exc


HERE = Path(__file__).resolve().parent
R1_SHA256 = "18f2818dde1dc8a712a8f15d4df012f6398b367c6163288ea1c3846d454a92bf"
R2_SHA256 = "9ee79d5ddb5444e27ddfbadd622042e168a881b7a7dfb890e976a204df186e40"
MAGIC = b"TQ-R2PD1"


def file_hash(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def restore(base: Path, patch: Path, output: Path) -> None:
    if output.exists():
        if file_hash(output) == R2_SHA256:
            print(f"Already verified: {output}  {R2_SHA256}")
            return
        raise ValueError(f"Choose another output path; an existing file differs: {output}")
    if zstd.ZSTD_VERSION != (1, 5, 7):
        raise ValueError("Byte-exact frame encoding requires zstandard==0.25.0 (libzstd 1.5.7).")
    if file_hash(base) != R1_SHA256:
        raise ValueError(f"R1 SHA-256 mismatch: {base}")
    with patch.open("rb") as stream:
        if stream.read(len(MAGIC)) != MAGIC:
            raise ValueError(f"Unexpected R2 delta header: {patch}")
        size = struct.unpack("<I", stream.read(4))[0]
        if not 0 < size <= 65536:
            raise ValueError("Invalid R2 delta header length")
        header = json.loads(stream.read(size))
        delta = stream.read()
    if hashlib.sha256(delta).hexdigest() != header["delta_sha256"]:
        raise ValueError("Delta checksum mismatch")
    with base.open("rb") as source:
        with zstd.ZstdDecompressor().stream_reader(source, read_across_frames=True) as reader:
            base_data = reader.read()
    dictionary = zstd.ZstdCompressionDict(base_data, dict_type=zstd.DICT_TYPE_RAWCONTENT)
    decoder = zstd.ZstdDecompressor(dict_data=dictionary, max_window_size=1 << 18)
    target = decoder.decompress(delta)
    frame_sizes = header["frame_sizes"]
    if len(target) != sum(frame_sizes):
        raise ValueError("R2 data length differs from its frame table")
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, temp_name = tempfile.mkstemp(prefix=output.name + ".", suffix=".tmp", dir=output.parent)
    tmp = Path(temp_name)
    try:
        encoder = zstd.ZstdCompressor(level=3)
        data = memoryview(target)
        offset = 0
        with os.fdopen(fd, "wb") as stream:
            for size in frame_sizes:
                stream.write(encoder.compress(data[offset : offset + size]))
                offset += size
            stream.write(base64.b64decode(header["seek_index_b64"], validate=True))
        if file_hash(tmp) != R2_SHA256:
            raise ValueError("Reconstructed R2 SHA-256 differs; check the pinned zstandard version.")
        os.replace(tmp, output)
    finally:
        tmp.unlink(missing_ok=True)
    print(f"Restored: {output}  {R2_SHA256}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", type=Path, default=HERE.parents[1] / "tingqing-cliff-walkable.blend")
    parser.add_argument("--patch", type=Path, default=HERE / "tingqing-cliff-r2.patch")
    parser.add_argument("--output", type=Path, default=HERE.parent / "out" / "tingqing-cliff-r2-full.blend")
    args = parser.parse_args()
    try:
        restore(args.base, args.patch, args.output)
    except (OSError, ValueError, zstd.ZstdError) as exc:
        parser.exit(1, f"{exc}\n")
