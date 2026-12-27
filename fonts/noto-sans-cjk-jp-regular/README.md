# 地図ラベル用フォント

Noto Sans CJK JP Regularを、よく使う文字だけの2ファイルに分割している。

- `common-regions.woff2`: 英数字・かな・国や都道府県名などの文字
- `common-towns.woff2`: 市町村名などの文字とJIS第1水準漢字（上のファイルと重複しない文字）

MapLibreの `font-faces` に文字範囲を指定し、実際に表示する文字が必要になった時点で取得する。未収録の文字や読み込み失敗時は、従来の `glyphs` PBF配信を使う。UIのWebフォントとは別の設定。

元フォントのURL・SHA-256は `source.json`、SIL Open Font License 1.1は `LICENSE.txt` に記載している。分割方法と地名の文字リストは gpm-dpr-3d を参考にした。

再生成は元のRegular OTFを用意して、リポジトリルートで実行する。

```sh
uv run --with 'fonttools[woff]==4.62.1' python frontend/scripts/fonts/subset-map-font.py --font path/to/NotoSansCJKjp-Regular.otf
```

生成物はこのディレクトリのWOFF2・`source.json` と、`frontend/src/routes/map/utils/style/map-font-faces.json`。ライセンス文はそのまま同梱する。
