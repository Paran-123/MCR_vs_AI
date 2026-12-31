# kdens 国標麻雀 (MCR)

麻雀AI **kdens3** とブラウザで対局できるWebアプリです。インストールも登録も要りません。
AIは端末の中で動きます。初回だけ約86MBのモデルをダウンロードします。

- 1局 / 4局 / 16局、8番縛り・花牌なし
- 牌譜の自動保存、kdensによる検討、成績の統計
- 牌譜と成績は、その端末のブラウザにだけ保存されます

iOS 16.4以降のSafari、または新しいChromeで動きます。

## 使っているもの

- kdens3: [Dannibal/ijcai-mahjong-ckpts-2026](https://huggingface.co/Dannibal/ijcai-mahjong-ckpts-2026) (MIT)。`weights/` は公開モデルの並びを変えただけで、値は同じです。
- 算番・向聴: [PyMahjongGB](https://github.com/ailab-pku/PyMahjongGB) 同梱の mahjong-algorithm (MIT, `licenses/mahjong-algorithm.txt`)
- 牌の文字: Noto Sans JP の字形 (SIL OFL 1.1, `licenses/noto-sans-jp.txt`)
