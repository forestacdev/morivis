# 開発プロキシでのCORS確認

`buildViteProxyConfig()` が生成する外部配信向けプロキシは、GET/HEADに本番Originを付けて取得し、配信元の `Access-Control-Allow-Origin` を検査する。初期値は `https://forestacdev.github.io`。別の公開先を使う場合は、`frontend/.env.local` の `DEV_CORS_ORIGIN` にそのOriginを設定し、開発サーバーを再起動する。

許可値が本番Originまたは `*` なら通常どおり転送する。それ以外は、元の画像を転送せず502と `DEV_PROXY_CORS` のJSONを返す。開発サーバーには `[dev-cors]`、対象URL、上流のHTTPステータス、許可ヘッダーの値を表示する。同じ配信先・同じ理由の警告は起動中に一度だけ出す。URLのクエリはログとエラー本文に含めない。

認証なしのクロスオリジン取得を想定し、localhostのCookieは転送しない。条件付きGETのヘッダーも除き、304で許可ヘッダーが省略された応答を判定に使わない。ローカル素材サーバーと、本番サイトと同一Originの配信先は検査しない。

この検査は開発用プロキシを通るGET/HEADが対象。直接取得するURL、別実装の `/api/cog-proxy`、プリフライト、認証付き通信、リダイレクト先の取得までを再現するものではない。本番のURL変換は変えず、本番用の中継サービスも追加しない。

検証は `proxy.spec.ts` の架空のHTTP応答で行う。実データへの通信とブラウザ確認は含めない。
