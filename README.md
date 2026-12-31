# kdens 国標麻雀 (MCR)

麻雀AI **kdens3** とブラウザで対局できるWebアプリです。インストールも登録も要りません。
AIは端末の中で動きます。初回だけ約86MBのモデルをダウンロードします。

- 1局 / 4局 / 16局、8番縛り・花牌なし
- 牌譜の自動保存、kdensによる検討、成績の統計
- 牌譜と成績は、その端末のブラウザにだけ保存されます

iOS 16.4以降のSafari、または新しいChromeで動きます。

## 使っているもの

- kdens3: [Dannibal/ijcai-mahjong-ckpts-2026](https://huggingface.co/Dannibal/ijcai-mahjong-ckpts-2026) (MIT, `licenses/kdens3.txt`)。`weights/` は公開モデルの並びを変えただけで、値は同じです。
- 算番・向聴: [PyMahjongGB](https://github.com/ailab-pku/PyMahjongGB) (MIT, `licenses/PyMahjongGB.txt`) 同梱の mahjong-algorithm (MIT, `licenses/mahjong-algorithm.txt`)
- WASMのC標準ライブラリ: wasi-libc (`licenses/wasi-libc.txt`)
- 牌の文字: Noto Sans JP の字形 (SIL OFL 1.1, `licenses/noto-sans-jp.txt`)
- 牌の絵と画面: このアプリのために描いたもので、ほかのゲームの素材は使っていません。

個人が作った非公式のアプリです。大会の主催者、モデルの作者、ほかの麻雀ゲームとは関係ありません。
