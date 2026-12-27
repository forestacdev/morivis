"""地名でよく使う文字をNoto Sans CJK JP Regularから2つのWOFF2へ抽出する。

gpm-dpr-3dの文字グループ分けを参考にしている。参考コードのライセンスは
REFERENCE-LICENSE.txt。残りの文字はアプリの既存glyphs配信を利用する。
"""

import argparse
import hashlib
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

FRONTEND = Path(__file__).resolve().parents[2]
OUTPUT = FRONTEND / "static/fonts/noto-sans-cjk-jp-regular"
MANIFEST = FRONTEND / "src/routes/map/utils/style/map-font-faces.json"
SOURCE_URL = "https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf"


def unicode_ranges(characters):
    ranges = []
    for code in sorted(characters):
        if ranges and code == ranges[-1][1] + 1:
            ranges[-1][1] = code
        else:
            ranges.append([code, code])
    return [f"U+{a:X}" if a == b else f"U+{a:X}-{b:X}" for a, b in ranges]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--font", type=Path, required=True)
    args = parser.parse_args()
    characters = json.loads(Path(__file__).with_name("place-label-characters.json").read_text())
    with TTFont(args.font) as font:
        available = set(font.getBestCmap())
    regions = {*range(0x20, 0x7F), *range(0xA0, 0x180), *range(0x3000, 0x3100)}
    regions |= {ord(character) for character in characters["regions"]}
    level1 = {
        ord(character)
        for row in range(0xB0, 0xD0)
        for cell in range(0xA1, 0xFF)
        for character in bytes([row, cell]).decode("euc_jp", "ignore")
    }
    towns = {ord(character) for character in characters["towns"]} | level1
    regions &= available
    towns = (towns & available) - regions
    OUTPUT.mkdir(parents=True, exist_ok=True)
    faces = []
    for name, codes in [("common-regions", regions), ("common-towns", towns)]:
        options = subset.Options()
        options.layout_features = ["kern", "palt"]
        options.name_IDs = ["*"]
        options.notdef_outline = True
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=codes)
        with TTFont(args.font) as font:
            subsetter.subset(font)
            font.flavor = "woff2"
            font.save(OUTPUT / f"{name}.woff2")
        faces.append({
            "url": f"fonts/noto-sans-cjk-jp-regular/{name}.woff2",
            "unicode-range": unicode_ranges(codes),
        })
        print(f"{name}: {len(codes)} characters, {(OUTPUT / f'{name}.woff2').stat().st_size} bytes")
    MANIFEST.write_text(json.dumps({"Noto Sans CJK JP Regular": faces}, indent=2) + "\n")
    (OUTPUT / "source.json").write_text(json.dumps({
        "url": SOURCE_URL,
        "sha256": hashlib.sha256(args.font.read_bytes()).hexdigest(),
        "license": "SIL Open Font License 1.1",
        "generator": "frontend/scripts/fonts/subset-map-font.py",
    }, indent=2) + "\n")


if __name__ == "__main__":
    main()
