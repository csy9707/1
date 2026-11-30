# Doka Free (iOS 原生 SwiftUI 版)

免费开源的类 Doka 相机 iOS 原生应用，基于 `SwiftUI + AVFoundation + Metal/CoreImage + Apple Vision + CoreMotion`，纯本地运行、无内购、无强制水印。

## 核心特性
- **真机多摄无缝切换**：自动识别三摄 / 双摄，支持 `0.5x / 1x / 2x / 3x` 物理镜头平滑变焦。
- **Apple Vision + 陀螺仪 AR 绿圈构图**：实时人脸 (`VNDetectFaceRectanglesRequest`) + 注意力主体 (`VNGenerateAttentionBasedSaliencyImageRequest`) + 地平线倾角 (`VNDetectHorizonRequest` + `CMMotionManager`)，绿圈锁定自动触发震动触觉反馈。
- **Metal 60fps 胶片实时取景 + 9 款经典滤镜**：`Doka 人像`、`Kodak 400`、`Fuji CC`、`Fuji NC`、`Agfa 400`、`Gold 200`、`Cine 800T`、`HP5 黑白`、`原图直出`。
- **4 位 AI 摄影师 + 拍完自动精修**：`Romy`（人像）、`Nick`（风景）、`Mina`（美食）、`Koji`（扫街），拍完直接写入 iPhone 系统相册，内置工作台支持长按对比原图与无损换滤镜。

## 两种安装到 iPhone 的方法

### 方法 A：免费 GitHub Actions 自动云端出 `.ipa`（无需本地装 Xcode）
1. 在 GitHub 新建一个私有或公开仓库，把本目录（`doka_ios/` 里的全部文件，含 `.github/workflows/build-ios-ipa.yml`）推送上去。
2. 打开仓库 **Actions → Build Doka Free iOS IPA**，等待约 2 分钟编译完成。
3. 在产物（Artifacts）中下载 `DokaFree-iOS-IPA`，解压得到 `DokaFree-unsigned.ipa`。
4. 用 **AltStore / SideStore / Sideloadly / TrollStore** 直接安装到 iPhone（普通免费 Apple ID 即可自签安装）。

### 方法 B：Mac 装 Xcode 后 USB 直装到 iPhone
1. 安装 Xcode 与 XcodeGen：`brew install xcodegen`
2. 在本目录生成工程：`xcodegen generate`
3. 双击打开 `DokaFree.xcodeproj` → **Signing & Capabilities** 勾选 `Automatically manage signing` 并选择你的免费个人 Apple ID。
4. 插上 iPhone，顶部设备选你的真机，按 `Cmd + R` 安装（首次运行需在 iPhone `设置 → 通用 → VPN与设备管理` 信任开发者证书）。
