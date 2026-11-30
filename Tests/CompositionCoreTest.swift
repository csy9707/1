import Foundation

@main
struct CompositionCoreTest {
    static func assertEqual<T: Equatable>(_ a: T, _ b: T, _ msg: String) {
        if a != b {
            fputs("FAIL: \(msg) (got \(a), expected \(b))\n", stderr)
            exit(1)
        }
    }

    static func assertTrue(_ cond: Bool, _ msg: String) {
        if !cond {
            fputs("FAIL: \(msg)\n", stderr)
            exit(1)
        }
    }

    static func main() {
        // 1. Aligned portrait locks green circle & recommends Doka Portrait
        let portrait = CompositionSolver.evaluate(CompositionInput(
            photographerId: "romy",
            subject: NormalizedPoint(x: 0.5, y: 0.35),
            subjectFillRatio: 0.42,
            hasFace: true,
            tiltDeg: 0.8,
            meanLuminance: 0.21,
            meanWarmth: 0.04
        ))
        assertEqual(portrait.scene, .portrait, "dim indoor portrait must classify as portrait")
        assertTrue(portrait.locked, "aligned portrait must lock green circle")
        assertEqual(portrait.recommendedFilterId, "doka_portrait", "Romy portrait should recommend doka_portrait")

        // 2. Off-center subject does not lock and gives directional cue
        let off = CompositionSolver.evaluate(CompositionInput(
            photographerId: "mina",
            subject: NormalizedPoint(x: 0.18, y: 0.72),
            subjectFillRatio: 0.35,
            hasFace: false,
            tiltDeg: 0.5,
            meanLuminance: 0.55,
            meanWarmth: 0.12
        ))
        assertEqual(off.scene, .food, "warm centered plate should classify as food")
        assertEqual(off.locked, false, "off-center subject must not lock")
        assertTrue(off.score < 84, "off-center score should be < 84")

        // 3. Tilted landscape flags horizon leveling
        let land = CompositionSolver.evaluate(CompositionInput(
            photographerId: "nick",
            subject: NormalizedPoint(x: 0.5, y: 0.34),
            subjectFillRatio: 0.55,
            hasFace: false,
            tiltDeg: 7.5,
            meanLuminance: 0.62,
            meanWarmth: -0.04,
            upperSkyRatio: 0.42
        ))
        assertEqual(land.scene, .landscape, "sky-rich frame should classify as landscape")
        assertEqual(land.levelOk, false, "7.5 deg tilt must fail levelOk")
        assertEqual(land.recommendedZoom, 0.5, "wide sky landscape should recommend 0.5x")
        assertEqual(land.recommendedFilterId, "agfa_vista", "cool bright landscape should recommend agfa_vista")

        // 4. Night scene recommends CineStill 800T
        let night = CompositionSolver.evaluate(CompositionInput(
            photographerId: "koji",
            subject: NormalizedPoint(x: 0.33, y: 0.33),
            subjectFillRatio: 0.4,
            hasFace: false,
            tiltDeg: 0.0,
            meanLuminance: 0.12,
            meanWarmth: -0.05
        ))
        assertEqual(night.scene, .night, "low luminance must classify as night")
        assertEqual(night.recommendedFilterId, "cinestill_800t", "night should recommend cinestill_800t")

        // 5. Auto-retouch lifts dark flat scene
        let retouch = CompositionSolver.computeRetouchAdjustments(meanR: 0.18, meanG: 0.19, meanB: 0.23, photographerId: "romy")
        assertTrue(retouch.exposure > 0.2, "dark frame should get positive exposure lift")
        let merged = CompositionSolver.merge(base: FilmPreset.byId("doka_portrait").params, extraEV: 0, retouch: retouch)
        assertTrue(merged.exposure > FilmPreset.byId("doka_portrait").params.exposure, "merged exposure must exceed base")

        print("ALL DOKA IOS CORE SWIFT TESTS PASSED:", [
            "portraitScore": "\(portrait.score)",
            "offCenterCue": off.cue,
            "landscapeZoom": "\(land.recommendedZoom)",
            "retouchEV": String(format: "%.3f", retouch.exposure)
        ])
    }
}
