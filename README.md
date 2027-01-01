# Wusper Rhythm G

專為手機端豎屏打造的 4 線下落式網頁節奏遊戲（4K Vertical Rhythm Game），以溫潤黑膠、釉面陶瓷與手繪水粉工作室為視覺語言，免安裝即可於行動瀏覽器開玩。

- 線上遊玩：[https://r-g.wusper.com](https://r-g.wusper.com)
- 規格：4 線（4K）豎屏多指觸控（亦支援桌面鍵盤 `D` / `F` / `J` / `K`）

## 收錄曲目

| 曲名 | 歌手 | BPM | 難度配置 |
| --- | --- | --- | --- |
| 要抱抱 | 王蓉 | 128 | 輕快 LV.4 · 節拍 LV.7 · 狂歡 LV.10 |

內建 128 BPM Web Audio 即時編曲音源與同步歌詞段落提示，並支援在選曲卡片點擊「自備音檔」匯入本機 MP3 / FLAC / WAV 原唱音軌搭配同一份四線譜面遊玩。

## 專案結構

```text
wusper-rhythm-g/
├── index.html              # 行動端豎屏主頁與三段式介面（選曲 / 舞台 / 結算）
├── style.css               # 溫潤米白、陶土珊瑚、鼠尾草綠與黃銅風格樣式
├── manifest.webmanifest    # PWA 安裝設定
├── assets/                 # 全客製生成插畫與透明去背遊戲貼圖素材
│   ├── bg_home.webp        # 日光黑膠室大廳背景
│   ├── bg_stage.webp       # 暖光絨布原聲舞台背景
│   ├── cover_yaobaobao.webp# 《要抱抱》歌曲封面插畫
│   ├── brand_mark.webp     # 品牌黑膠徽章
│   ├── note_coral.png      # 外軌陶土珊瑚陶瓷音符
│   ├── note_teal.png       # 內軌鼠尾草綠陶瓷音符
│   ├── note_hold.png       # 長條蜂蜜金黃銅音符頭
│   ├── receptor_bar.png    # 胡桃木與古銅四線判定條
│   ├── hit_burst.png       # 水粉筆觸擊打綻放特效
│   └── rank_emblem.png     # 結算黃銅月桂徽章
└── js/
    ├── charts/yaobaobao.js # 王蓉《要抱抱》三難度四線譜面與歌詞時間軸
    ├── audio-engine.js     # Web Audio 128 BPM 編曲合成器與自備音檔解碼引擎
    ├── game-engine.js      # Canvas 4 線多指觸控渲染與判定核心
    └── app.js              # 大廳、調校設定、本機紀錄與結算控制器
```

## 授權條款

本專案採用 [MIT License](LICENSE) 開源釋出。
