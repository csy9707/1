import PhotosUI
import SwiftUI

extension Color {
    init(hex: UInt32) {
        let r = Double((hex >> 16) & 0xFF) / 255.0
        let g = Double((hex >> 8) & 0xFF) / 255.0
        let b = Double(hex & 0xFF) / 255.0
        self.init(red: r, green: g, blue: b)
    }
}

struct ContentView: View {
    @StateObject private var camera = CameraManager()
    @State private var showAlbum = false
    @State private var showSettings = false
    @State private var pickedItem: PhotosPickerItem?
    @State private var focusPoint: CGPoint?

    private let accent = Color(hex: 0x34D399)
    private let bg = Color(hex: 0x08080A)
    private let zoomSteps: [Double] = [0.5, 1.0, 2.0, 3.0]

    var body: some View {
        ZStack {
            bg.ignoresSafeArea()

            VStack(spacing: 10) {
                topBar
                viewfinderSection
                controlDock
            }

            if let toast = camera.toastMessage {
                VStack {
                    Text(toast)
                        .font(.system(size: 12.5, weight: .medium))
                        .foregroundColor(.white)
                        .padding(.horizontal, 14)
                        .padding(.vertical, 7)
                        .background(Color(hex: 0x16161C).opacity(0.92))
                        .overlay(Capsule().stroke(accent.opacity(0.5), lineWidth: 1))
                        .clipShape(Capsule())
                        .padding(.top, 56)
                    Spacer()
                }
                .transition(.opacity.combined(with: .move(edge: .top)))
                .animation(.easeOut(duration: 0.2), value: camera.toastMessage)
            }
        }
        .preferredColorScheme(.dark)
        .onAppear { camera.start() }
        .onDisappear { camera.stop() }
        .onChange(of: pickedItem) { newItem in
            guard let newItem else { return }
            Task {
                if let data = try? await newItem.loadTransferable(type: Data.self),
                   let img = UIImage(data: data) {
                    camera.processImportedImage(img)
                }
                await MainActor.run { pickedItem = nil }
            }
        }
        .sheet(isPresented: $showAlbum) {
            AlbumSheetView(camera: camera)
        }
        .sheet(isPresented: $showSettings) {
            SettingsSheetView(camera: camera)
        }
    }

    // MARK: - Top Minimalist Bar
    private var topBar: some View {
        HStack {
            HStack(spacing: 7) {
                Circle()
                    .fill(accent)
                    .frame(width: 9, height: 9)
                    .shadow(color: accent, radius: 6)
                Text("Doka Free")
                    .font(.system(size: 15, weight: .semibold))
                    .foregroundColor(.white)
            }

            Spacer()

            HStack(spacing: 8) {
                pillButton(
                    title: "AR 构图",
                    active: camera.showAR
                ) { camera.showAR.toggle() }

                pillButton(title: camera.aspectRatio.rawValue, active: false) {
                    camera.aspectRatio = camera.aspectRatio.next()
                }

                PhotosPicker(selection: $pickedItem, matching: .images) {
                    Text("导入")
                        .font(.system(size: 12, weight: .medium))
                        .foregroundColor(.white)
                        .padding(.horizontal, 10)
                        .frame(height: 30)
                        .background(Color.white.opacity(0.1))
                        .clipShape(Capsule())
                }

                pillButton(title: "⋯", active: false) { showSettings = true }
            }
        }
        .padding(.horizontal, 14)
        .padding(.top, 4)
    }

    // MARK: - Live Metal Viewfinder + AR HUD
    private var viewfinderSection: some View {
        GeometryReader { geo in
            let ratio = CGFloat(camera.aspectRatio.widthOverHeight)
            let maxW = geo.size.width - 14
            let maxH = geo.size.height
            let fitW = min(maxW, maxH * ratio)
            let fitH = fitW / ratio

            ZStack {
                if camera.isAuthorized {
                    MetalPreviewView(camera: camera)
                } else {
                    VStack(spacing: 12) {
                        Image(systemName: "camera.aperture")
                            .font(.system(size: 40))
                            .foregroundColor(accent)
                        Text(camera.permissionDenied ? "请在系统设置中开启相机权限" : "正在启动相机…")
                            .font(.system(size: 13.5))
                            .foregroundColor(.gray)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color(hex: 0x111116))
                }

                AROverlayView(
                    state: camera.composition,
                    showGrid: camera.showGrid,
                    showAR: camera.showAR
                )

                if let pt = focusPoint {
                    Circle()
                        .stroke(Color(hex: 0xFBBF24), lineWidth: 1.5)
                        .frame(width: 64, height: 64)
                        .position(pt)
                }

                if camera.shutterFlash {
                    Color.white.opacity(0.82)
                }

                // HUD Overlays inside Viewfinder
                VStack {
                    HStack {
                        // Scene & Score badge
                        HStack(spacing: 6) {
                            Text(camera.composition.scene.rawValue)
                            Text("\(camera.composition.score)分")
                                .fontWeight(.bold)
                                .foregroundColor(camera.composition.locked ? accent : Color(hex: 0xFBBF24))
                        }
                        .font(.system(size: 12))
                        .foregroundColor(.white)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(
                            (camera.composition.locked ? Color(hex: 0x103024) : Color.black).opacity(0.68)
                        )
                        .overlay(
                            Capsule().stroke(
                                camera.composition.locked ? accent.opacity(0.65) : Color.white.opacity(0.14),
                                lineWidth: 1
                            )
                        )
                        .clipShape(Capsule())

                        Spacer()

                        // AI Filter Recommendation Chip
                        if camera.composition.recommendedFilterId != camera.selectedFilterId {
                            let rec = FilmPreset.byId(camera.composition.recommendedFilterId)
                            Button {
                                camera.selectedFilterId = rec.id
                                camera.showToast("已应用 AI 推荐：\(rec.name)")
                            } label: {
                                HStack(spacing: 4) {
                                    Text("AI 推荐")
                                    Text(rec.name).fontWeight(.semibold)
                                }
                                .font(.system(size: 11.5))
                                .foregroundColor(Color(hex: 0xD1FAE5))
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(Color.black.opacity(0.72))
                                .overlay(Capsule().stroke(accent.opacity(0.45), lineWidth: 1))
                                .clipShape(Capsule())
                            }
                        }
                    }
                    .padding(12)

                    Spacer()

                    // Right-side EV slider
                    HStack {
                        Spacer()
                        VStack(spacing: 4) {
                            Text("EV")
                                .font(.system(size: 9.5, weight: .semibold))
                                .foregroundColor(.gray)
                            Slider(value: $camera.exposureEV, in: -0.6...0.6)
                                .tint(Color(hex: 0xFBBF24))
                                .frame(width: 96)
                                .rotationEffect(.degrees(-90))
                                .frame(width: 24, height: 96)
                            Text(String(format: "%+.1f", camera.exposureEV))
                                .font(.system(size: 9.5, design: .monospaced))
                                .foregroundColor(.gray)
                        }
                        .padding(.vertical, 8)
                        .padding(.horizontal, 4)
                        .background(Color.black.opacity(0.45))
                        .clipShape(Capsule())
                        .padding(.trailing, 10)
                    }

                    Spacer()

                    // Guidance cue pill + Hardware Zoom bar
                    VStack(spacing: 8) {
                        if camera.showAR {
                            Text(camera.composition.cue)
                                .font(.system(size: 12.5, weight: .medium))
                                .foregroundColor(camera.composition.locked ? Color(hex: 0xA7F3D0) : .white)
                                .padding(.horizontal, 14)
                                .padding(.vertical, 6)
                                .background(
                                    (camera.composition.locked ? accent.opacity(0.24) : Color.black.opacity(0.72))
                                )
                                .overlay(
                                    Capsule().stroke(
                                        camera.composition.locked ? accent.opacity(0.75) : Color.white.opacity(0.14),
                                        lineWidth: 1
                                    )
                                )
                                .clipShape(Capsule())
                        }

                        HStack(spacing: 4) {
                            ForEach(zoomSteps, id: \.self) { z in
                                let active = abs(camera.zoomDisplayFactor - z) < 0.05
                                let rec = abs(camera.composition.recommendedZoom - z) < 0.05
                                Button {
                                    camera.applyZoom(z)
                                } label: {
                                    ZStack(alignment: .topTrailing) {
                                        Text(z == 0.5 ? "0.5x" : "\(Int(z))x")
                                            .font(.system(size: 11.5, weight: .semibold))
                                            .foregroundColor(active ? .white : .gray)
                                            .padding(.horizontal, 10)
                                            .padding(.vertical, 5)
                                            .background(active ? Color.white.opacity(0.18) : Color.clear)
                                            .clipShape(Capsule())
                                        if rec {
                                            Circle()
                                                .fill(accent)
                                                .frame(width: 4.5, height: 4.5)
                                                .offset(x: -4, y: 3)
                                        }
                                    }
                                }
                            }
                        }
                        .padding(3)
                        .background(Color.black.opacity(0.66))
                        .overlay(Capsule().stroke(Color.white.opacity(0.1), lineWidth: 1))
                        .clipShape(Capsule())
                    }
                    .padding(.bottom, 12)
                }
            }
            .frame(width: fitW, height: fitH)
            .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Color.white.opacity(0.08), lineWidth: 1))
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 0)
                    .onEnded { value in
                        let loc = value.location
                        focusPoint = loc
                        let norm = CGPoint(
                            x: max(0, min(1, loc.y / fitH)),
                            y: max(0, min(1, 1.0 - loc.x / fitW))
                        )
                        camera.focus(at: norm)
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.75) {
                            focusPoint = nil
                        }
                    }
            )
            .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
    }

    // MARK: - Bottom Control Dock
    private var controlDock: some View {
        VStack(spacing: 10) {
            // AI Photographers Row
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(AIPhotographer.all) { p in
                        let active = p.id == camera.selectedPhotographerId
                        Button {
                            camera.selectPhotographer(p.id)
                        } label: {
                            HStack(spacing: 7) {
                                Text(p.initial)
                                    .font(.system(size: 11.5, weight: .bold))
                                    .foregroundColor(.black)
                                    .frame(width: 24, height: 24)
                                    .background(Color(hex: p.accentHex))
                                    .clipShape(Circle())
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(p.name)
                                        .font(.system(size: 12, weight: .semibold))
                                        .foregroundColor(.white)
                                    Text(p.role)
                                        .font(.system(size: 9.5))
                                        .foregroundColor(active ? accent : .gray)
                                }
                            }
                            .padding(.leading, 6)
                            .padding(.trailing, 11)
                            .padding(.vertical, 5)
                            .background(active ? accent.opacity(0.14) : Color(hex: 0x141418))
                            .overlay(
                                Capsule().stroke(active ? accent.opacity(0.6) : Color.white.opacity(0.1), lineWidth: 1)
                            )
                            .clipShape(Capsule())
                        }
                    }
                }
                .padding(.horizontal, 14)
            }

            // Classic Film Filter Strip
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 7) {
                    ForEach(FilmPreset.all) { f in
                        let active = f.id == camera.selectedFilterId
                        let aiPick = f.id == camera.composition.recommendedFilterId
                        Button {
                            camera.selectedFilterId = f.id
                        } label: {
                            VStack(spacing: 4) {
                                RoundedRectangle(cornerRadius: 5, style: .continuous)
                                    .fill(
                                        LinearGradient(
                                            colors: [Color(hex: f.swatchHex.0), Color(hex: f.swatchHex.1)],
                                            startPoint: .topLeading,
                                            endPoint: .bottomTrailing
                                        )
                                    )
                                    .frame(width: 28, height: 16)
                                    .overlay(
                                        RoundedRectangle(cornerRadius: 5).stroke(Color.white.opacity(0.2), lineWidth: 0.7)
                                    )
                                Text(f.name)
                                    .font(.system(size: 10.5, weight: active ? .semibold : .regular))
                                    .foregroundColor(active ? .white : .gray)
                            }
                            .frame(minWidth: 64)
                            .padding(.vertical, 6)
                            .padding(.horizontal, 7)
                            .background(active ? Color(hex: 0x1E1E26) : Color(hex: 0x141418))
                            .overlay(
                                RoundedRectangle(cornerRadius: 12)
                                    .stroke(active ? Color.white.opacity(0.72) : Color.clear, lineWidth: 1)
                            )
                            .overlay(alignment: .topTrailing) {
                                if aiPick {
                                    Text("AI")
                                        .font(.system(size: 8, weight: .bold))
                                        .foregroundColor(accent)
                                        .padding(.top, 3)
                                        .padding(.trailing, 5)
                                }
                            }
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                        }
                    }
                }
                .padding(.horizontal, 14)
            }

            // Shutter Row
            HStack {
                // Built-in Album Thumbnail
                Button { showAlbum = true } label: {
                    ZStack(alignment: .bottomTrailing) {
                        if let latest = camera.album.first {
                            Image(uiImage: latest.finalImage)
                                .resizable()
                                .scaledToFill()
                                .frame(width: 46, height: 46)
                                .clipShape(RoundedRectangle(cornerRadius: 12))
                            Text("\(camera.album.count)")
                                .font(.system(size: 9.5, weight: .bold))
                                .foregroundColor(.white)
                                .padding(.horizontal, 4)
                                .background(Color.black.opacity(0.75))
                                .clipShape(Capsule())
                                .padding(3)
                        } else {
                            RoundedRectangle(cornerRadius: 12)
                                .fill(Color(hex: 0x1A1A22))
                                .frame(width: 46, height: 46)
                                .overlay(
                                    Text("相册")
                                        .font(.system(size: 11))
                                        .foregroundColor(.gray)
                                )
                        }
                    }
                    .overlay(RoundedRectangle(cornerRadius: 12).stroke(Color.white.opacity(0.22), lineWidth: 1.2))
                }

                Spacer()

                // Doka Signature Shutter Button
                Button {
                    camera.capturePhoto()
                } label: {
                    ZStack {
                        Circle()
                            .stroke(camera.composition.locked ? accent : .white, lineWidth: 3.2)
                            .frame(width: 72, height: 72)
                            .shadow(color: camera.composition.locked ? accent.opacity(0.55) : .clear, radius: 14)
                        Circle()
                            .fill(camera.composition.locked ? Color(hex: 0xECFDF5) : .white)
                            .frame(width: 58, height: 58)
                    }
                }

                Spacer()

                // Flip Front/Back Camera
                Button {
                    camera.flipCamera()
                } label: {
                    Image(systemName: "arrow.triangle.2.circlepath.camera")
                        .font(.system(size: 17, weight: .medium))
                        .foregroundColor(.white)
                        .frame(width: 44, height: 44)
                        .background(Color(hex: 0x141418))
                        .overlay(Circle().stroke(Color.white.opacity(0.14), lineWidth: 1))
                        .clipShape(Circle())
                }
            }
            .padding(.horizontal, 26)
            .padding(.bottom, 8)
        }
    }

    private func pillButton(title: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.system(size: 12, weight: .medium))
                .foregroundColor(active ? accent : .white)
                .padding(.horizontal, 10)
                .frame(height: 30)
                .background(active ? accent.opacity(0.16) : Color.white.opacity(0.1))
                .overlay(Capsule().stroke(active ? accent.opacity(0.55) : Color.white.opacity(0.1), lineWidth: 1))
                .clipShape(Capsule())
        }
    }
}

// MARK: - Built-in Album & AI Retouch Studio Sheet
struct AlbumSheetView: View {
    @ObservedObject var camera: CameraManager
    @Environment(\.dismiss) private var dismiss
    @State private var selectedPhotoId: String?
    @State private var comparingOriginal = false

    private let columns = [GridItem(.flexible()), GridItem(.flexible()), GridItem(.flexible())]

    var body: some View {
        NavigationStack {
            ZStack {
                Color(hex: 0x08080A).ignoresSafeArea()
                if let id = selectedPhotoId, let photo = camera.album.first(where: { $0.id == id }) {
                    studioView(photo)
                } else if camera.album.isEmpty {
                    Text("还没有照片，快去拍一张吧")
                        .foregroundColor(.gray)
                } else {
                    ScrollView {
                        LazyVGrid(columns: columns, spacing: 6) {
                            ForEach(camera.album) { photo in
                                Button {
                                    selectedPhotoId = photo.id
                                } label: {
                                    ZStack(alignment: .bottomLeading) {
                                        Image(uiImage: photo.finalImage)
                                            .resizable()
                                            .scaledToFill()
                                            .frame(height: 150)
                                            .clipped()
                                        Text("\(AIPhotographer.byId(photo.photographerId).name) · \(FilmPreset.byId(photo.filterId).name)")
                                            .font(.system(size: 9.5))
                                            .foregroundColor(.white)
                                            .padding(.horizontal, 5)
                                            .padding(.vertical, 2)
                                            .background(Color.black.opacity(0.72))
                                            .clipShape(RoundedRectangle(cornerRadius: 4))
                                            .padding(4)
                                    }
                                    .clipShape(RoundedRectangle(cornerRadius: 10))
                                }
                            }
                        }
                        .padding(12)
                    }
                }
            }
            .navigationTitle(selectedPhotoId == nil ? "内置相册 (\(camera.album.count))" : "AI 精修工作台")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    if selectedPhotoId != nil {
                        Button("返回") { selectedPhotoId = nil }
                    }
                }
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button("关闭") { dismiss() }
                }
            }
        }
        .preferredColorScheme(.dark)
    }

    private func studioView(_ photo: CapturedPhoto) -> some View {
        VStack(spacing: 12) {
            ZStack(alignment: .topLeading) {
                Image(uiImage: comparingOriginal ? photo.originalImage : photo.finalImage)
                    .resizable()
                    .scaledToFit()
                    .clipShape(RoundedRectangle(cornerRadius: 14))
                    .onLongPressGesture(minimumDuration: 0.05, pressing: { pressing in
                        comparingOriginal = pressing
                    }, perform: {})

                Text(comparingOriginal ? "原图（对比中）" : "长按画面对比原图")
                    .font(.system(size: 11.5, weight: .medium))
                    .foregroundColor(Color(hex: 0x34D399))
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(Color.black.opacity(0.72))
                    .clipShape(Capsule())
                    .padding(10)
            }
            .frame(maxHeight: .infinity)

            HStack {
                Text("\(photo.sceneLabel) · 构图 \(photo.score)分")
                Spacer()
                Text("\(AIPhotographer.byId(photo.photographerId).name) · \(FilmPreset.byId(photo.filterId).name)")
            }
            .font(.system(size: 12))
            .foregroundColor(.gray)

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(FilmPreset.all) { f in
                        Button {
                            camera.regradePhoto(id: photo.id, newFilterId: f.id)
                        } label: {
                            Text(f.name)
                                .font(.system(size: 12, weight: f.id == photo.filterId ? .semibold : .regular))
                                .foregroundColor(f.id == photo.filterId ? .black : .white)
                                .padding(.horizontal, 12)
                                .padding(.vertical, 7)
                                .background(f.id == photo.filterId ? Color(hex: 0x34D399) : Color(hex: 0x1A1A22))
                                .clipShape(Capsule())
                        }
                    }
                }
            }

            HStack(spacing: 10) {
                Button {
                    camera.saveToPhotosLibrary(photo.finalImage)
                } label: {
                    Text("再次保存到系统相册")
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundColor(.black)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 12)
                        .background(Color(hex: 0x34D399))
                        .clipShape(Capsule())
                }

                Button(role: .destructive) {
                    camera.album.removeAll { $0.id == photo.id }
                    selectedPhotoId = nil
                } label: {
                    Text("删除")
                        .font(.system(size: 13.5, weight: .semibold))
                        .foregroundColor(.red)
                        .padding(.horizontal, 20)
                        .padding(.vertical, 12)
                        .background(Color(hex: 0x1A1A22))
                        .clipShape(Capsule())
                }
            }
        }
        .padding(14)
    }
}

// MARK: - Settings Sheet
struct SettingsSheetView: View {
    @ObservedObject var camera: CameraManager
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            Form {
                Section("拍摄与直出") {
                    Toggle("拍完自动 AI 摄影师精修", isOn: $camera.autoRetouch)
                    Toggle("自动添加轻量胶片水印（默认关闭）", isOn: $camera.enableWatermark)
                }
                Section("取景与交互") {
                    Toggle("显示三分构图参考网格", isOn: $camera.showGrid)
                    Toggle("绿圈锁定与快门触觉震动", isOn: $camera.enableHaptics)
                }
                Section("关于") {
                    Text("Doka Free · 纯本地运行 · 无订阅无内购\n所有 Vision 构图分析与 Metal 胶片渲染均在 iPhone 本地完成。")
                        .font(.footnote)
                        .foregroundColor(.gray)
                }
            }
            .onChange(of: camera.autoRetouch) { _ in camera.savePrefs() }
            .onChange(of: camera.enableWatermark) { _ in camera.savePrefs() }
            .onChange(of: camera.showGrid) { _ in camera.savePrefs() }
            .onChange(of: camera.enableHaptics) { _ in camera.savePrefs() }
            .navigationTitle("拍照设置")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button("完成") { dismiss() }
                }
            }
        }
        .preferredColorScheme(.dark)
    }
}
