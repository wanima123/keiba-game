# 競馬ゲーム

架空の馬8頭の能力とオッズを見て馬券を買い、3D中継風のレースを観る、スマホ向けのブラウザゲームです。CPU 3人と、最後の所持金を競います。使うのはゲーム内のお金だけです。

## 動かす

```
npm install
npm start          # http://localhost:8080
npm test           # オッズ・着順・払い戻しの検算
npx playwright install chromium
npm run test:play  # スマホ幅での通しプレイ
```

ビルドは不要です。ファイルをそのまま置けば動きます。

## ファイル

| ファイル | 役割 |
|---|---|
| `index.html` | 画面の枠と、すべてのCSS |
| `engine.js` | レース生成、オッズ、着順、払い戻し、CPUの買い目（画面には触れない） |
| `race3d.js` | three.jsによるコース、馬、カメラ、タッチ操作 |
| `app.js` | 集会所、投票画面、レース画面、結果、保存 |
| `docs/spec.md` | 仕様と決定事項、未決事項 |
