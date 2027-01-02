# kdens 国標麻雀 (MCR)

麻雀AI **kdens3** とブラウザで対局できるWebアプリです。インストールも登録も要りません。
AIは端末の中で動きます。初回だけ約73MBをダウンロードします。2回目からは端末に保存したものを使います。

- 1局 / 半荘戦 / 一荘戦、8番縛り・花牌なし
- 牌譜の自動保存、kdensによる検討(切る牌ごとの和了率と放銃率)、成績の統計(強さの判定、役の割合、打ち方の癖と苦手な局面)
- 牌譜と成績は、その端末のブラウザに保存されます。最初の画面で「同意して始める」を選ぶと、その後に打った牌譜と検討結果の要約が、統計のために作者にも送られます(プレイヤー名を設定していればそれも送ります。公開はしません。「送らずに遊ぶ」も選べ、設定でいつでもやめられますが、送った分は残ります)。くわしくは[利用規約とデータの扱い](https://paran-123.github.io/MCR_vs_AI/terms.html)にあります

iOS 16.4以降のSafari、または新しいChromeで動きます。

## 使っているもの

- kdens3: [Dannibal/ijcai-mahjong-ckpts-2026](https://huggingface.co/Dannibal/ijcai-mahjong-ckpts-2026) (MIT, `licenses/kdens3.txt`)。`weights/` は公開モデルの並びを変えただけで、値は同じです。
- 和了率・期待点・放銃率・鳴かれる確率のモデル(`estimates.bin`)の学習データ: 同じ作者の [ijcai-mahjong-corpora-2026](https://huggingface.co/datasets/Dannibal/ijcai-mahjong-corpora-2026) (MIT) と [ijcai-mahjong-round2](https://huggingface.co/datasets/Dannibal/ijcai-mahjong-round2) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))。対局から局面を抜き出して学習しました。対局記録やプレイヤー名は含みません(`licenses/estimates.txt`)。
- 算番・向聴: [PyMahjongGB](https://github.com/ailab-pku/PyMahjongGB) (MIT, `licenses/PyMahjongGB.txt`) 同梱の mahjong-algorithm (MIT, `licenses/mahjong-algorithm.txt`)
- WASMのC標準ライブラリ: wasi-libc (`licenses/wasi-libc.txt`)
- 牌の隅の数字: Noto Sans JP の字形 (SIL OFL 1.1, `licenses/noto-sans-jp.txt`)
- 牌の絵: [riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) (CC0、パブリックドメイン)。色を調整しています。
- 画面: このアプリのために作ったもので、ほかのゲームの素材は使っていません。

個人が作った非公式のアプリです。大会の主催者、モデルの作者、ほかの麻雀ゲームとは関係ありません。
