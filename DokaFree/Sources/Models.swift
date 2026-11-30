import Foundation

public struct FilmParams: Equatable, Sendable {
    public var exposure: Double
    public var contrast: Double
    public var saturation: Double
    public var warmth: Double      // Kelvin offset normalized (-0.3..0.3)
    public var tint: Double        // Magenta/green offset (-0.2..0.2)
    public var fade: Double        // Shadow lift (0..0.1)
    public var grain: Double       // Organic grain intensity (0..0.12)
    public var vignette: Double    // Lens vignette (0..0.5)
    public var halation: Double    // Highlight bloom (0..0.35)
    public var mono: Bool
    public var shadowRGB: (Double, Double, Double)
    public var highlightRGB: (Double, Double, Double)

    public static func == (lhs: FilmParams, rhs: FilmParams) -> Bool {
        lhs.exposure == rhs.exposure &&
        lhs.contrast == rhs.contrast &&
        lhs.saturation == rhs.saturation &&
        lhs.warmth == rhs.warmth &&
        lhs.mono == rhs.mono
    }
}

public struct FilmPreset: Identifiable, Sendable {
    public let id: String
    public let name: String
    public let tag: String
    public let swatchHex: (UInt32, UInt32)
    public let params: FilmParams

    public static let all: [FilmPreset] = [
        FilmPreset(
            id: "doka_portrait", name: "Doka 人像", tag: "清透肤色",
            swatchHex: (0xF3D5C0, 0xC89680),
            params: FilmParams(
                exposure: 0.14, contrast: 1.04, saturation: 0.96, warmth: 0.08, tint: 0.03,
                fade: 0.025, grain: 0.025, vignette: 0.18, halation: 0.14, mono: false,
                shadowRGB: (0.015, 0.01, 0.03), highlightRGB: (0.04, 0.025, 0.01)
            )
        ),
        FilmPreset(
            id: "kodak_portra", name: "Kodak 400", tag: "暖调胶片",
            swatchHex: (0xE7C294, 0x9F6B49),
            params: FilmParams(
                exposure: 0.10, contrast: 1.07, saturation: 0.94, warmth: 0.14, tint: 0.02,
                fade: 0.045, grain: 0.045, vignette: 0.24, halation: 0.12, mono: false,
                shadowRGB: (0.02, 0.02, 0.01), highlightRGB: (0.06, 0.04, 0.01)
            )
        ),
        FilmPreset(
            id: "fuji_chrome", name: "Fuji CC", tag: "经典正片",
            swatchHex: (0x648C8A, 0x2D444D),
            params: FilmParams(
                exposure: 0.0, contrast: 1.14, saturation: 0.84, warmth: -0.05, tint: -0.02,
                fade: 0.03, grain: 0.04, vignette: 0.26, halation: 0.06, mono: false,
                shadowRGB: (0.0, 0.03, 0.04), highlightRGB: (0.025, 0.02, 0.01)
            )
        ),
        FilmPreset(
            id: "fuji_neg", name: "Fuji NC", tag: "街头负片",
            swatchHex: (0x52796F, 0xB56576),
            params: FilmParams(
                exposure: -0.05, contrast: 1.18, saturation: 0.92, warmth: -0.02, tint: 0.05,
                fade: 0.035, grain: 0.06, vignette: 0.30, halation: 0.09, mono: false,
                shadowRGB: (0.0, 0.04, 0.035), highlightRGB: (0.05, 0.02, 0.02)
            )
        ),
        FilmPreset(
            id: "agfa_vista", name: "Agfa 400", tag: "通透日系",
            swatchHex: (0x74B9D8, 0xF2B880),
            params: FilmParams(
                exposure: 0.16, contrast: 1.06, saturation: 1.08, warmth: -0.06, tint: 0.03,
                fade: 0.04, grain: 0.04, vignette: 0.16, halation: 0.10, mono: false,
                shadowRGB: (0.01, 0.02, 0.05), highlightRGB: (0.035, 0.03, 0.015)
            )
        ),
        FilmPreset(
            id: "kodak_gold", name: "Gold 200", tag: "落日复古",
            swatchHex: (0xF4A261, 0x7F4F24),
            params: FilmParams(
                exposure: 0.06, contrast: 1.11, saturation: 1.05, warmth: 0.22, tint: -0.01,
                fade: 0.045, grain: 0.055, vignette: 0.26, halation: 0.16, mono: false,
                shadowRGB: (0.03, 0.015, 0.0), highlightRGB: (0.08, 0.05, 0.0)
            )
        ),
        FilmPreset(
            id: "cinestill_800t", name: "Cine 800T", tag: "电影夜景",
            swatchHex: (0x2B6CB0, 0xE53E3E),
            params: FilmParams(
                exposure: 0.04, contrast: 1.16, saturation: 1.04, warmth: -0.18, tint: 0.04,
                fade: 0.025, grain: 0.065, vignette: 0.32, halation: 0.28, mono: false,
                shadowRGB: (0.0, 0.04, 0.075), highlightRGB: (0.08, 0.02, 0.01)
            )
        ),
        FilmPreset(
            id: "ilford_hp5", name: "HP5 黑白", tag: "纪实银盐",
            swatchHex: (0xD4D4D8, 0x18181B),
            params: FilmParams(
                exposure: 0.04, contrast: 1.24, saturation: 0.0, warmth: 0.0, tint: 0.0,
                fade: 0.045, grain: 0.075, vignette: 0.34, halation: 0.06, mono: true,
                shadowRGB: (0.01, 0.01, 0.01), highlightRGB: (0.02, 0.02, 0.018)
            )
        ),
        FilmPreset(
            id: "natural", name: "原图直出", tag: "真实还原",
            swatchHex: (0xE5E7EB, 0x6B7280),
            params: FilmParams(
                exposure: 0.0, contrast: 1.0, saturation: 1.0, warmth: 0.0, tint: 0.0,
                fade: 0.0, grain: 0.0, vignette: 0.0, halation: 0.0, mono: false,
                shadowRGB: (0, 0, 0), highlightRGB: (0, 0, 0)
            )
        )
    ]

    public static func byId(_ id: String) -> FilmPreset {
        all.first { $0.id == id } ?? all[0]
    }
}

public struct RetouchRecipe: Sendable {
    public let exposureBias: Double
    public let contrastBoost: Double
    public let saturationBoost: Double
    public let warmthBias: Double
    public let halationBoost: Double
}

public struct AIPhotographer: Identifiable, Sendable {
    public let id: String
    public let name: String
    public let role: String
    public let initial: String
    public let accentHex: UInt32
    public let defaultFilterId: String
    public let preferredZoom: Double
    public let retouch: RetouchRecipe

    public static let all: [AIPhotographer] = [
        AIPhotographer(
            id: "romy", name: "Romy", role: "AI 人像", initial: "R", accentHex: 0xF5B895,
            defaultFilterId: "doka_portrait", preferredZoom: 2.0,
            retouch: RetouchRecipe(exposureBias: 0.12, contrastBoost: 0.04, saturationBoost: -0.02, warmthBias: 0.04, halationBoost: 0.06)
        ),
        AIPhotographer(
            id: "nick", name: "Nick", role: "AI 风景", initial: "N", accentHex: 0x6EE7B7,
            defaultFilterId: "fuji_chrome", preferredZoom: 1.0,
            retouch: RetouchRecipe(exposureBias: 0.0, contrastBoost: 0.10, saturationBoost: 0.06, warmthBias: 0.01, halationBoost: 0.02)
        ),
        AIPhotographer(
            id: "mina", name: "Mina", role: "美食静物", initial: "M", accentHex: 0xFCD34D,
            defaultFilterId: "kodak_gold", preferredZoom: 2.0,
            retouch: RetouchRecipe(exposureBias: 0.08, contrastBoost: 0.08, saturationBoost: 0.08, warmthBias: 0.07, halationBoost: 0.04)
        ),
        AIPhotographer(
            id: "koji", name: "Koji", role: "扫街人文", initial: "K", accentHex: 0x93C5FD,
            defaultFilterId: "fuji_neg", preferredZoom: 1.0,
            retouch: RetouchRecipe(exposureBias: -0.04, contrastBoost: 0.14, saturationBoost: -0.04, warmthBias: -0.02, halationBoost: 0.05)
        )
    ]

    public static func byId(_ id: String) -> AIPhotographer {
        all.first { $0.id == id } ?? all[0]
    }
}

public enum AspectRatioMode: String, CaseIterable, Sendable {
    case threeFour = "3:4"
    case fourThree = "4:3"
    case square = "1:1"
    case sixteenNine = "16:9"

    public var widthOverHeight: Double {
        switch self {
        case .threeFour: return 3.0 / 4.0
        case .fourThree: return 4.0 / 3.0
        case .square: return 1.0
        case .sixteenNine: return 9.0 / 16.0
        }
    }

    public func next() -> AspectRatioMode {
        let items = Self.allCases
        guard let idx = items.firstIndex(of: self) else { return .threeFour }
        return items[(idx + 1) % items.count]
    }
}

public enum SceneKind: String, Sendable {
    case portrait = "人像"
    case landscape = "风景"
    case food = "美食"
    case street = "街拍"
    case night = "夜景"
    case still = "静物"
}

public struct NormalizedPoint: Equatable, Sendable {
    public var x: Double
    public var y: Double

    public init(x: Double, y: Double) {
        self.x = x
        self.y = y
    }
}

public struct CompositionInput: Sendable {
    public var photographerId: String
    public var subject: NormalizedPoint
    public var subjectFillRatio: Double
    public var hasFace: Bool
    public var tiltDeg: Double
    public var meanLuminance: Double
    public var meanWarmth: Double
    public var upperSkyRatio: Double

    public init(
        photographerId: String,
        subject: NormalizedPoint,
        subjectFillRatio: Double,
        hasFace: Bool,
        tiltDeg: Double,
        meanLuminance: Double,
        meanWarmth: Double,
        upperSkyRatio: Double = 0
    ) {
        self.photographerId = photographerId
        self.subject = subject
        self.subjectFillRatio = subjectFillRatio
        self.hasFace = hasFace
        self.tiltDeg = tiltDeg
        self.meanLuminance = meanLuminance
        self.meanWarmth = meanWarmth
        self.upperSkyRatio = upperSkyRatio
    }
}

public struct CompositionState: Equatable, Sendable {
    public var scene: SceneKind
    public var subject: NormalizedPoint
    public var target: NormalizedPoint
    public var tiltDeg: Double
    public var levelOk: Bool
    public var score: Int
    public var locked: Bool
    public var cue: String
    public var recommendedZoom: Double
    public var recommendedFilterId: String

    public static let initial = CompositionState(
        scene: .still,
        subject: NormalizedPoint(x: 0.5, y: 0.5),
        target: NormalizedPoint(x: 0.5, y: 0.35),
        tiltDeg: 0,
        levelOk: true,
        score: 72,
        locked: false,
        cue: "正在扫描画面构图…",
        recommendedZoom: 1.0,
        recommendedFilterId: "doka_portrait"
    )
}

public enum CompositionSolver {
    private static func clamp(_ v: Double, _ lo: Double, _ hi: Double) -> Double {
        min(max(v, lo), hi)
    }

    public static func evaluate(_ input: CompositionInput) -> CompositionState {
        let scene: SceneKind
        if input.meanLuminance < 0.14 {
            scene = .night
        } else if input.hasFace {
            scene = .portrait
        } else if input.meanLuminance < 0.24 {
            scene = .night
        } else if input.upperSkyRatio > 0.22 {
            scene = .landscape
        } else if input.meanWarmth > 0.08 && input.subjectFillRatio > 0.24 && input.subjectFillRatio < 0.72 {
            scene = .food
        } else if input.photographerId == "koji" {
            scene = .street
        } else {
            scene = .still
        }

        let target = chooseTarget(photographerId: input.photographerId, scene: scene, subject: input.subject)
        let dx = target.x - input.subject.x
        let dy = target.y - input.subject.y
        let dist = hypot(dx, dy)

        let alignScore = clamp(1.0 - dist / 0.36, 0, 1) * 68.0
        let levelPenalty = max(0.0, abs(input.tiltDeg) - 1.5) / 14.0
        let levelScore = clamp(1.0 - levelPenalty, 0, 1) * 22.0
        let framingIdeal = input.photographerId == "nick" ? 0.55 : 0.42
        let frameScore = clamp(1.0 - abs(input.subjectFillRatio - framingIdeal) / 0.45, 0, 1) * 10.0
        let score = Int(clamp(alignScore + levelScore + frameScore, 15, 100).rounded())

        let levelOk = abs(input.tiltDeg) <= 2.5
        let posOk = dist <= 0.068
        let locked = score >= 84 && levelOk && (input.photographerId == "nick" ? abs(dy) <= 0.10 : posOk)

        let cue: String
        if locked {
            cue = "构图完美 · 按下快门"
        } else if abs(input.tiltDeg) > 3.2 {
            cue = input.tiltDeg > 0 ? "逆时针微调水平" : "顺时针微调水平"
        } else if dist > 0.068 {
            if abs(dx) >= abs(dy) {
                cue = dx > 0 ? "镜头微向左移，对准绿圈" : "镜头微向右移，对准绿圈"
            } else {
                cue = dy > 0 ? "镜头微向上抬，对准绿圈" : "镜头微向下压，对准绿圈"
            }
        } else if input.subjectFillRatio < 0.22 && input.photographerId != "nick" {
            cue = "离主体稍近一点或切 2x"
        } else {
            cue = "微调对准绿圈，保持稳定"
        }

        let recommendedZoom: Double
        if scene == .portrait || input.photographerId == "romy" {
            recommendedZoom = input.subjectFillRatio < 0.30 ? 3.0 : 2.0
        } else if scene == .landscape || input.photographerId == "nick" {
            recommendedZoom = input.upperSkyRatio > 0.35 ? 0.5 : 1.0
        } else if scene == .food || input.photographerId == "mina" {
            recommendedZoom = 2.0
        } else {
            recommendedZoom = input.subjectFillRatio < 0.22 ? 2.0 : 1.0
        }

        let recFilter: String
        switch scene {
        case .night:
            recFilter = "cinestill_800t"
        case .portrait:
            recFilter = input.photographerId == "romy" ? "doka_portrait" : "kodak_portra"
        case .food:
            recFilter = "kodak_gold"
        case .landscape:
            recFilter = input.meanWarmth > 0.08 ? "kodak_gold" : "agfa_vista"
        case .street:
            recFilter = input.photographerId == "koji" ? "fuji_neg" : "fuji_chrome"
        case .still:
            recFilter = input.meanLuminance < 0.18 ? "cinestill_800t" : "kodak_portra"
        }

        return CompositionState(
            scene: scene,
            subject: NormalizedPoint(x: clamp(input.subject.x, 0.08, 0.92), y: clamp(input.subject.y, 0.08, 0.92)),
            target: target,
            tiltDeg: (input.tiltDeg * 10).rounded() / 10,
            levelOk: levelOk,
            score: score,
            locked: locked,
            cue: cue,
            recommendedZoom: recommendedZoom,
            recommendedFilterId: recFilter
        )
    }

    private static func chooseTarget(photographerId: String, scene: SceneKind, subject: NormalizedPoint) -> NormalizedPoint {
        if photographerId == "romy" || scene == .portrait {
            let tx = subject.x < 0.45 ? (1.0 / 3.0) : (subject.x > 0.55 ? (2.0 / 3.0) : 0.5)
            return NormalizedPoint(x: tx, y: 0.35)
        }
        if photographerId == "nick" || scene == .landscape {
            let ty = subject.y < 0.5 ? (1.0 / 3.0) : (2.0 / 3.0)
            return NormalizedPoint(x: 0.5, y: ty)
        }
        if photographerId == "mina" || scene == .food {
            return NormalizedPoint(x: 0.5, y: 0.48)
        }
        let candidates = [
            NormalizedPoint(x: 1.0 / 3.0, y: 1.0 / 3.0),
            NormalizedPoint(x: 2.0 / 3.0, y: 1.0 / 3.0),
            NormalizedPoint(x: 1.0 / 3.0, y: 2.0 / 3.0),
            NormalizedPoint(x: 2.0 / 3.0, y: 2.0 / 3.0)
        ]
        return candidates.min { hypot($0.x - subject.x, $0.y - subject.y) < hypot($1.x - subject.x, $1.y - subject.y) } ?? candidates[0]
    }

    public static func computeRetouchAdjustments(
        meanR: Double,
        meanG: Double,
        meanB: Double,
        photographerId: String
    ) -> FilmParams {
        let p = AIPhotographer.byId(photographerId)
        let meanL = 0.299 * meanR + 0.587 * meanG + 0.114 * meanB
        let autoExposure = clamp((0.48 - meanL) * 0.75, -0.35, 0.42) + p.retouch.exposureBias
        let autoWarmth = clamp((meanB - meanR) * 0.25, -0.09, 0.09) + p.retouch.warmthBias
        let avgRB = (meanR + meanB) * 0.5
        let autoTint = clamp((avgRB - meanG) * 0.18, -0.05, 0.05)

        return FilmParams(
            exposure: autoExposure,
            contrast: clamp(1.0 + p.retouch.contrastBoost, 0.95, 1.28),
            saturation: clamp(1.0 + p.retouch.saturationBoost, 0.85, 1.2),
            warmth: autoWarmth,
            tint: autoTint,
            fade: 0,
            grain: 0,
            vignette: 0,
            halation: p.retouch.halationBoost,
            mono: false,
            shadowRGB: (0, 0, 0),
            highlightRGB: (0, 0, 0)
        )
    }

    public static func merge(base: FilmParams, extraEV: Double, retouch: FilmParams?) -> FilmParams {
        var out = base
        out.exposure = clamp(base.exposure + extraEV + (retouch?.exposure ?? 0), -1.0, 1.0)
        if let r = retouch {
            out.contrast = clamp(base.contrast * r.contrast, 0.75, 1.45)
            out.saturation = base.mono ? 0 : clamp(base.saturation * r.saturation, 0, 1.4)
            out.warmth = clamp(base.warmth + r.warmth, -0.35, 0.4)
            out.tint = clamp(base.tint + r.tint, -0.18, 0.18)
            out.halation = clamp(base.halation + r.halation, 0, 0.4)
        }
        return out
    }
}
