import SwiftUI

struct AROverlayView: View {
    let state: CompositionState
    let showGrid: Bool
    let showAR: Bool

    var body: some View {
        TimelineView(.animation(minimumInterval: 1.0 / 30.0)) { timeline in
            let t = timeline.date.timeIntervalSinceReferenceDate
            Canvas { ctx, size in
                let w = size.width
                let h = size.height

                // 1. Minimal Rule-of-Thirds Grid
                if showGrid {
                    var grid = Path()
                    grid.move(to: CGPoint(x: w / 3, y: 0))
                    grid.addLine(to: CGPoint(x: w / 3, y: h))
                    grid.move(to: CGPoint(x: w * 2 / 3, y: 0))
                    grid.addLine(to: CGPoint(x: w * 2 / 3, y: h))
                    grid.move(to: CGPoint(x: 0, y: h / 3))
                    grid.addLine(to: CGPoint(x: w, y: h / 3))
                    grid.move(to: CGPoint(x: 0, y: h * 2 / 3))
                    grid.addLine(to: CGPoint(x: w, y: h * 2 / 3))
                    ctx.stroke(grid, with: .color(.white.opacity(0.16)), lineWidth: 0.75)
                }

                guard showAR else { return }

                let tx = state.target.x * w
                let ty = state.target.y * h
                let sx = state.subject.x * w
                let sy = state.subject.y * h
                let emerald = Color(red: 0.204, green: 0.827, blue: 0.600)
                let amber = Color(red: 0.984, green: 0.749, blue: 0.141)

                // 2. Center Horizon Level Indicator
                let cx = w * 0.5
                let cy = h * 0.5
                let halfLen = min(w, h) * 0.13

                var ticks = Path()
                ticks.move(to: CGPoint(x: cx - halfLen - 12, y: cy))
                ticks.addLine(to: CGPoint(x: cx - halfLen - 4, y: cy))
                ticks.move(to: CGPoint(x: cx + halfLen + 4, y: cy))
                ticks.addLine(to: CGPoint(x: cx + halfLen + 12, y: cy))
                ctx.stroke(ticks, with: .color(.white.opacity(0.32)), lineWidth: 1.5)

                var levelCtx = ctx
                levelCtx.translateBy(x: cx, y: cy)
                levelCtx.rotate(by: .degrees(state.tiltDeg))
                var bar = Path()
                bar.move(to: CGPoint(x: -halfLen, y: 0))
                bar.addLine(to: CGPoint(x: halfLen, y: 0))
                levelCtx.stroke(
                    bar,
                    with: .color(state.levelOk ? emerald : .white.opacity(0.75)),
                    lineWidth: state.levelOk ? 2.2 : 1.5
                )

                // 3. Guidance Dashed Line
                let dist = hypot(tx - sx, ty - sy)
                if !state.locked && dist > 14 {
                    var guide = Path()
                    guide.move(to: CGPoint(x: sx, y: sy))
                    guide.addLine(to: CGPoint(x: tx, y: ty))
                    ctx.stroke(
                        guide,
                        with: .color(.white.opacity(0.55)),
                        style: StrokeStyle(lineWidth: 1.4, dash: [4, 5])
                    )
                }

                // 4. Subject Floating Dot
                let dotR: CGFloat = state.locked ? 4.5 : 5.5
                let dotRect = CGRect(x: sx - dotR, y: sy - dotR, width: dotR * 2, height: dotR * 2)
                ctx.fill(Path(ellipseIn: dotRect), with: .color(state.locked ? emerald : amber))

                // 5. Doka Signature Floating Green Circle (绿圈)
                let pulse = sin(t * 4.5) * 2.0
                let radius: CGFloat = state.locked ? (25 + pulse * 0.5) : 23

                if state.locked {
                    let haloR = radius + 6.5
                    let haloRect = CGRect(x: tx - haloR, y: ty - haloR, width: haloR * 2, height: haloR * 2)
                    ctx.stroke(Path(ellipseIn: haloRect), with: .color(emerald.opacity(0.32)), lineWidth: 3)
                }

                let ringRect = CGRect(x: tx - radius, y: ty - radius, width: radius * 2, height: radius * 2)
                ctx.stroke(
                    Path(ellipseIn: ringRect),
                    with: .color(state.locked ? emerald : .white.opacity(0.86)),
                    lineWidth: state.locked ? 2.6 : 1.8
                )

                var cross = Path()
                let tick: CGFloat = 5
                cross.move(to: CGPoint(x: tx - radius - tick, y: ty))
                cross.addLine(to: CGPoint(x: tx - radius + 2, y: ty))
                cross.move(to: CGPoint(x: tx + radius - 2, y: ty))
                cross.addLine(to: CGPoint(x: tx + radius + tick, y: ty))
                cross.move(to: CGPoint(x: tx, y: ty - radius - tick))
                cross.addLine(to: CGPoint(x: tx, y: ty - radius + 2))
                cross.move(to: CGPoint(x: tx, y: ty + radius - 2))
                cross.addLine(to: CGPoint(x: tx, y: ty + radius + tick))
                ctx.stroke(cross, with: .color(state.locked ? emerald : .white.opacity(0.82)), lineWidth: 1.5)
            }
        }
        .allowsHitTesting(false)
    }
}
