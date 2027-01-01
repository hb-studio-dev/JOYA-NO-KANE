# 実物写真から見直した梵鐘の形と音

[知恩院で聴き比べる](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=chion&compare=1)　[増上寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=zojoji&compare=1)　[永観堂](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=eikan&compare=1)　[ハワイ平等院](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=hawaii&compare=1)

通常の16口のうち14口と、検証画面の録音比較用6口を修正。通常画面は修正後の設定で開く。比較画面の「修正前」は [6f32730](https://github.com/hb-studio-dev/JOYA-NO-KANE/commit/6f327309ecaf59bfea4cda90830f947af1547900) の物理条件、「今回版」は写真を反映した条件。「初期比較版」と「反射のみ変更」は [前回の検証](COMPARISON.md) 用の2条件。資料の断面図をそのまま復元する機能は維持した。

![写真と旧版・今回版の輪郭の比較](photo-profiles.svg)

## 外形と資料

幅の単位は cm。表は肩と胴の中間点に指定した基準径。局所的な断面補正があると、描画した幅はわずかに異なる。画面と振動計算が使う補正済み外径を101点で評価し、図はそのうち51点を結んだ。各図で口径をそろえ、縦横比を保った。図中の黒丸は左右対称と仮定し、写真から読み取った幅を示す。

写真のうち14口では複数の高さで胴の左右端を読み、鐘口の見かけの楕円と仮定した画角で遠近を概算した。口からの高さと幅を口径で割り、肩より上は除外。表の「写真との差」はこれらの位置での外径の平均絶対差を口径の百分率で示す。撮影条件・装飾・読み取りの不確かさを含む同じ写真への当てはまりで、実寸の誤差ではない。見切れなどがある6口は目視による概算。

| 鐘と試奏 | 肩の幅 | 中部の幅 | 写真との差 | 写真と判断 |
|:---|---:|---:|---:|:---|
| <a name="bell-0"></a>[知恩院](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=chion&compare=1) | 248.8 → 226.3 | 248.8 → 257.2 | 4.2% → 2.3% | [写真](https://www.chion-in.or.jp/special/joya/)　ほぼ同じ幅だった肩と中部に差をつけ、上部から胴にかけて広げた。 |
| <a name="bell-1"></a>[東大寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=東大寺&compare=1) | 229.0 → 209.4 | 262.0 → 253.8 | 6.2% → 3.4% | [写真](https://ameblo.jp/gutenmorgen-herr/entry-12550924609.html)　肩を絞り、下部の長い垂直部分を短縮。[別角度](https://peapix.com/bing/41333)も参照。 |
| <a name="bell-2"></a>[方広寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=方広寺&compare=1) | 222.1 → 201.5 | 260.6 → 250.5 | 6.3% → 2.7% | [写真](https://ameblo.jp/shigekanazawa/entry-12807174442.html)　肩の絞りを強め、下帯近くまで緩やかに広げた。[別角度](https://www.bokushinan.com/post/%E6%96%B9%E5%BA%83%E5%AF%BA%E3%81%AE%E9%90%98)。 |
| <a name="bell-3"></a>[妙心寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=妙心寺&compare=1) | 75.4 → 69.9 | 83.4 → 83.2 | 3.0% → 2.7% | [写真](https://ameblo.jp/composure3956/entry-12489577172.html)　肩を狭め、撞座の下は直線に近い形を維持。写真は模鐘の可能性があり、[文化財の記載](https://online.bunka.go.jp/db/heritages/detail/203629)を併用。 |
| <a name="bell-4"></a>[観世音寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=観世音寺&compare=1) | 66.9 → 56.9 | 84.5 → 81.0 | 9.3% → 5.2% | [写真](https://www.dazaifu-japan-heritage.jp/en/bunkazai/detail.php?cId=326)　低い笠の直下を絞り、肩から下胴への傾斜を延ばした。 |
| <a name="bell-5"></a>[法隆寺西院](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=法隆寺西院&compare=1) | 99.3 → 95.0 | 110.3 → 114.0 | 目視 | [写真](https://templebell.net/houryuji02/)　柵越しに見える西院鐘楼の上部を参考に肩を少し狭め、中部を広げた。下端の確度は低い。 |
| <a name="bell-7"></a>[神護寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=神護寺&compare=1) | 63.0 → 59.0 | 74.6 → 77.7 | 7.1% → 5.9% | [写真](https://readyfor.jp/projects/jingoji02/announcements/377424)　肩を少し絞り、胴の張りを上に移した。見上げ角が大きく、上部の幅に不確かさがある。 |
| <a name="bell-8"></a>[平等院](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=平等院&compare=1) | 91.4 → 85.8 | 116.0 → 118.5 | 1.5% → 0.8% | [写真](https://www.nippon.com/ja/guide-to-japan/gu900261/)　宇治の展示写真を参考に、肩を絞って胴の中央を広げた。屋外の模鐘とは区別。 |
| <a name="bell-10"></a>[建長寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=建長寺&compare=1) | 101.0 → 88.7 | 112.1 → 113.8 | 2.8% → 1.7% | [写真](https://www.jalan.net/kankou/spt_guide000000192863/)　肩幅と中部径を縮め、裾まで傾斜を残した。[別角度](https://my.trip.com/moments/detail/kamakura-56705-123446927?locale=zh-MY)。 |
| <a name="bell-11"></a>[円覚寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=円覚寺&compare=1) | 121.0 → 111.8 | 139.5 → 135.9 | 3.5% → 1.1% | [写真](https://commons.wikimedia.org/wiki/File%3A%E7%91%9E%E9%B9%BF%E5%B1%B1%E5%86%86%E8%A6%9A%E5%AF%BA%E6%B4%AA%E9%90%98.JPG)　洪鐘の肩の張りを抑えた。柵に隠れる下部は公表口径を優先。 |
| <a name="bell-12"></a>[増上寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=zojoji&compare=1) | 174.3 → 139.0 | 176.5 → 171.7 | 8.0% → 2.8% | [写真](https://www.minato-rekishi.com/museum/2018/11/post-2.html)　従来の肩幅は口径の約99%。写真で見える笠の下の絞りと、下方への膨らみを反映。 |
| <a name="bell-13"></a>[永観堂](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=eikan&compare=1) | 75.8 → 72.8 | 90.5 → 93.2 | 目視 | [写真](https://www.eikando.or.jp/pdf/Bonsho.pdf#page=1)　寺の資料の写真を参照。肩を狭め、中央から下を太くし、乳を一面5段5列に調整。 |
| <a name="bell-14"></a>[ハワイ平等院](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=hawaii&compare=1) | 97.9 → 86.1 | 110.3 → 113.0 | 2.2% → 1.4% | [写真](https://commons.wikimedia.org/wiki/File%3A2021-10-06_09_01_15_The_peace_bell_at_the_Byodo-In_Temple_in_%CA%BB%C4%80huimanu%2C_Oahu%2C_Hawaii.jpg)　オアフ島の鐘。肩と中部の差を広げ、下端までの曲線を調整。[別角度](https://aminaflyers.amina-co.jp/list/detail/1715)。 |
| <a name="bell-15"></a>[總持寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?temple=總持寺&compare=1) | 178.6 → 144.5 | 181.5 → 171.0 | 6.6% → 2.0% | [写真](https://templebell.net/sojiji/)　ほぼ直筒だった胴の上部を絞り、肩から中腹への傾きを増した。 |
| <a name="bell-16"></a>[浅草寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?lab=1&field=senso) | 92.8 → 90.0 | 105.2 → 111.0 | 目視 | [写真](https://tokyo-trip.org/spot/visiting/tk1292/attachment/tk129201/)　弁天山の時の鐘。部分的に隠れた胴の張りを参考に、中腹から下の幅を調整。 |
| <a name="bell-18"></a>[金剛輪寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?lab=1&field=kongou) | 70.3 → 59.2 | 73.2 → 79.3 | 目視 | [写真](https://www.town.aisho.shiga.jp/material/files/group/2/AISHO-GIKAIDAYORI69WEB.pdf#page=1)　愛荘町の資料にある先代鐘を参考に肩を絞った。録音が同じ世代の鐘かは未確認。 |
| <a name="bell-20"></a>[真如堂](https://hb-studio-dev.github.io/JOYA-NO-KANE/?lab=1&field=shin) | 146.2 → 124.0 | 152.2 → 165.0 | 4.0% → 1.6% | [写真](https://burrkyoto.blogspot.com/2012/01/joya-no-kane-new-years-bell-ringing.html)　写真の肩の絞りと中部の張りに合わせて修正。総高の内訳は推定。 |
| <a name="bell-21"></a>[川越 時の鐘](https://hb-studio-dev.github.io/JOYA-NO-KANE/?lab=1&field=kawagoe) | 65.0 → 56.2 | 67.6 → 73.0 | 目視 | [写真](https://www.ne.jp/asahi/nishikawa/web/kawagoe100.html)　時の鐘の下からの写真で、肩から胴への広がりを反映。強い遠近を含む。 |
| <a name="bell-22"></a>[広島 平和の鐘](https://hb-studio-dev.github.io/JOYA-NO-KANE/?lab=1&field=peace) | 85.5 → 71.0 | 89.0 → 94.0 | 目視 | [写真](https://tabi-mag.jp/hm0106/)　平和記念公園の鐘。肩と口の幅の差を広げ、胴の傾きを調整。[横からの写真](https://www.rsi.ch/info/ambiente/Ginkgo-biloba-l%E2%80%99albero-che-depone-le-uova--3645108.html)。世界地図の浮き彫りは省略。 |
| <a name="bell-23"></a>[本土寺](https://hb-studio-dev.github.io/JOYA-NO-KANE/?lab=1&field=hondoji) | 53.0 → 53.9 | 65.0 → 68.5 | 6.5% → 4.3% | [写真](https://www.pref.chiba.lg.jp/kyouiku/bunkazai/bunkazai/n141-014.html)　松戸の指定文化財の肩と胴を参照し、胴中央の張りを強めた。録音個体は未確認。 |

### 変更しなかった鐘

- **[新薬師寺](SHIN-YAKUSHIJI.md)**　前回の写真に対応した設定を維持。
- **[石山寺](https://www.city.otsu.lg.jp/bz/a/6/28/60799.html)**　鐘楼の写真では壁の内側の輪郭が読めず、現状を維持。[別の外観資料](https://templebell.net/ishiyamadera/)。
- **[寛永寺](https://ameblo.jp/fuku123am/entry-12553396574.html)**　上野の時の鐘。上部の見通しが悪く、別の銅鐘との混同を避けて変更を保留。
- **日光**　録音の鐘を特定できず、寺院の選定を保留。
- **[聖徳大王神鐘](https://www.yna.co.kr/view/AKR20250924115200005)**　聖徳大王神鐘は9点の実測図と重量を使う復元を維持。

## 録音との比較

口径・鐘身高・打点の高さ・合金配合と資料にある厚さを維持。外形の候補を写真から絞り、未測定の肉厚分布、曲げ剛性を左右するヤング率、内部損失、撞木の条件、聴取位置などを調整した。見た目と共通の断面から再計算する。録音の再生や寺名による周波数の置き換えは合成に使わない。物理的に一意な解は得られず、特に内面は推定。質量にも差が残り、知恩院は計算約29.1 t、總持寺は約11.3 t。

[録音一覧、提供者、ファイルの照合値](LISTENING.md) のうち対象14ファイル37打。48 kHz ステレオ出力を左右平均し12 kHzに変換。30 Hz以上2 kHz未満を1オクターブあたり3帯域に分け、正規化したエネルギー分布のヘリンガー距離 H を算出した。0に近いほど録音の分布に近い。打撃後0–120 ms、120–480 ms、0.8、2.8、4.8秒を中心とする各1.28秒のうち次の打撃までに収まる窓を使用。知恩院は従来と同じ最初の3窓。打撃ごとに比較して窓ごとに平均し、窓を等しく平均した。音量の大小はこの指標に含まれない。調整に使った録音との比較であり、別の録音での再現性や主観評価は未検証。

| 録音 | 打数 | 修正前 H | 外形のみ H | 再調整後 H | 0.8秒付近の最強成分 Hz（録音 / 再調整後） |
|:---|---:|---:|---:|---:|---:|
| 知恩院 | 3 | 0.1765 | 0.2488 | 0.1833 | 108.9 / 108.9 |
| 増上寺 | 1 | 0.1535 | 0.3471 | 0.1955 | 213.4 / 87.1 |
| 永観堂 | 1 | 0.1051 | 0.1689 | 0.0838 | 313.2 / 312.6 |
| ハワイ A | 1 | 0.0709 | 0.3183 | 0.0964 | 123.6 / 123.6 |
| ハワイ B | 1 | 0.1053 | 0.2951 | 0.1418 | 123.6 / 123.6 |
| ハワイ C | 8 | 0.3615 | 0.4698 | 0.3299 | 305.5 / 123.6 |
| ハワイ D | 7 | 0.1826 | 0.3169 | 0.1523 | 123.8 / 123.6 |
| 浅草寺 | 8 | 0.2179 | 0.4227 | 0.2027 | 282.8 / 283.8 |
| 金剛輪寺 | 1 | 0.0997 | 0.1595 | 0.0998 | 140.4 / 139.5 |
| 真如堂 | 1 | 0.3132 | 0.5400 | 0.2199 | 201.4 / 201.1 |
| 川越 時の鐘 | 1 | 0.3733 | 0.3778 | 0.3616 | 547.5 / 433.8 |
| 広島 ① | 2 | 0.5052 | 0.5614 | 0.4772 | 757.2 / 407.1 |
| 広島 ② | 1 | 0.5371 | 0.5312 | 0.5362 | 368.1 / 407.1 |
| 本土寺 | 1 | 0.1665 | 0.3044 | 0.1724 | 252.2 / 253.8 |
| **録音ごとの平均** | **37** | **0.2406** | **0.3615** | **0.2323** | — |

「外形のみ」は修正前の内面の設定や打ち方を残し、肩・中部・裾・縁の高さと外径の補正だけを移した対照。再調整で外形のみより H が小さくなったのは13/14録音、修正前より小さくなったのは8/14録音。通常画面の4口・7録音に限ると H は修正前0.1651、外形のみ0.3093、再調整後0.1690。増上寺は約87 Hzと213 Hzの両方が出ているが、強さの比に差が残る。知恩院は録音の約109 Hzを再現できた一方、最低次の振動数は約36.4 Hzで、資料の41.5 Hzより低い。ハワイは同じ設定を4録音で共用した。広島と川越は最強成分にも差が残る。複数打の録音欄はピークの中央値で、個々の一打のピークとは異なる場合がある。

## 音響文献との比較

残る10口は [大熊の調査](https://www.jstage.jst.go.jp/article/jasj/53/3/53_KJ00003053938/_pdf#page=6) と栗原の [周波数](https://www.jstage.jst.go.jp/article/jasj/37/12/37_KJ00001455136/_pdf#page=2)・[音圧](https://www.jstage.jst.go.jp/article/jasj/37/12/37_KJ00001455137/_pdf#page=2) に基づく既存の比較値を使用。基音と第2〜5部分音の周波数の平均絶対誤差率、打撃0.8秒後に最も強い部分音を0 dBとした相対音圧の平均絶対差を比較した。録音波形や聴感の一致は評価していない。

| 鐘 | 修正前 | 外形のみ | 再調整後 | 音圧差 dB（修正前 → 再調整後） |
|:---|---:|---:|---:|---:|
| 東大寺 | 0.43% | 7.31% | 0.30% | 4.62 → 5.93 |
| 方広寺 | 1.72% | 8.30% | 1.71% | 3.05 → 1.64 |
| 妙心寺 | 3.74% | 8.31% | 3.16% | 0.64 → 0.67 |
| 観世音寺 | 0.43% | 11.51% | 0.02% | 1.03 → 2.37 |
| 法隆寺西院 | 0.70% | 1.96% | 0.85% | 1.25 → 1.89 |
| 神護寺 | 1.71% | 3.77% | 1.91% | 2.59 → 2.68 |
| 平等院 | 0.43% | 5.57% | 0.93% | 2.05 → 1.42 |
| 建長寺 | 1.73% | 6.96% | 1.43% | 2.84 → 5.12 |
| 円覚寺 | 2.74% | 5.15% | 2.75% | 1.51 → 2.58 |
| 總持寺 | 0.57% | 5.20% | 2.68% | 2.36 → 1.14 |
| **平均** | 1.42% | 6.40% | 1.57% | 2.19 → 2.54 |

外形だけを交換する試験では、東大寺の初打に損傷判定が出た。再調整後は、確認した22口すべてで通常の初打に鐘・撞木の損傷判定が出なかった。

## 再検証

Node.js、Python、NumPy、SciPy、ffmpegを使用。録音は各提供元から入手して [LISTENING.md](LISTENING.md) のファイル名と照合値に合わせる。リポジトリに写真や音源は収録していない。

```sh
git show 6f327309ecaf59bfea4cda90830f947af1547900:index.html > /tmp/6f32730.html
node scripts/check-photos.cjs /tmp/6f32730.html /tmp/photos
python scripts/compare-listening.py /tmp/clips /tmp/photos --photos
```

形状と物理量は `photo番号.json`、録音別・時間窓別の比較結果は `recordings.json` に出力する。計算結果の丸めにより末尾の数字は変わる場合がある。
