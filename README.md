# ForceField WiFi Lab

Windows PCからWi-FiルーターへのICMP往復時間を計測し、ブラウザの六角形アニメーションで揺らぎを可視化します。元版の幾何学表示、音声通知、0〜20の平滑化スコアを引き継いでいます。人物や侵入を識別する精度は検証されていません。電波強度やCSIを取得する機能はありません。

## Windowsで起動

1. Windows 10/11にNode.js 22以上（npmを含む）をインストールし、Wi-Fiに接続します。
2. 展開したフォルダーの `start-forcefield.bat` を実行します。初回は依存パッケージ取得にインターネット接続が必要です。
3. ブラウザで測定先とLatencyを確認します。Voice alertsで音声を有効化できます。終了時はセンサーとサーバーの各ウィンドウでCtrl+Cを押します。

アクティブな物理Wi-FiアダプターからIPv4ゲートウェイを1つに決められない場合は、次の手動起動を使います。VPN・有線LAN併用時はWindowsの経路選択も確認してください。

## 手動起動・切り分け

プロジェクトフォルダーで以下を実行します。

```powershell
npm ci
npm start
```

http://127.0.0.1:8080 を開き、別のPowerShellで次を実行します。`192.168.1.1` は自身のルーターのIPv4アドレスに置き換えてください。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\powershell-sensor.ps1 -Target 192.168.1.1
```

`-Target 127.0.0.1` は表示・通信の動作確認用です。Wi-Fi区間を通りません。8080が使用中の場合、起動バッチはヘルス応答が一致するサーバーだけを再利用します。センサーは同時に1本までです。

## 結果の読み方

- LatencyはICMPの往復時間（整数ms）。0 msはタイマー分解能以内の応答を含みます。
- 既定で直近40回の平均からの偏差と標準偏差を使い、変動スコアを指数平滑化します。3以上をUNSTABLE、5以上をHIGH JITTERと表示します。閾値は経験的な表示用の値です。
- NO REPLYはタイムアウト・測定失敗です。直前の窓とスコアをリセットし、次の成功から再開します。ICMP応答を無効にしているルーターでは継続して欠測になります。
- 受信が5秒途絶えるとNO DATAになります。画面にデータが届く前はWAITINGです。
- Export recent JSONで、そのタブが受信した最新5,000イベントを保存できます。timeはサーバー受信時刻（UTC）。タブを閉じると履歴は消えます。欠測区間は補間しません。

## 検証

`npm test` でローカルHTTP・WebSocket経路、連続測定、欠測後の復帰、切断、およびブラウザの接続元制限を検証します。実機ではループバックで数値表示を確認してから、Wi-Fiゲートウェイを指定して観測してください。

[元のForceFieldプロジェクト](https://github.com/KG-NINJA/ForceField-Wi-Fi-fluctuation-detection) · [License](LICENSE)
