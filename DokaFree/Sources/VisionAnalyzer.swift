import CoreImage
import CoreMotion
import Foundation
import Vision

final class VisionAnalyzer {
    private let motionManager = CMMotionManager()
    private let queue = DispatchQueue(label: "com.dokafree.vision", qos: .userInitiated)
    private let ciContext = CIContext(options: [.useSoftwareRenderer: false])

    private var isBusy = false
    private var lastAnalysisTime: CFAbsoluteTime = 0
    private var latestRollDeg: Double = 0

    // EMA smoothing state for silky AR reticle motion
    private var smoothSubX: Double = 0.5
    private var smoothSubY: Double = 0.5
    private var smoothTilt: Double = 0

    func startMotionUpdates() {
        guard motionManager.isDeviceMotionAvailable, !motionManager.isDeviceMotionActive else { return }
        motionManager.deviceMotionUpdateInterval = 1.0 / 30.0
        motionManager.startDeviceMotionUpdates(to: .main) { [weak self] motion, _ in
            guard let self, let gravity = motion?.gravity else { return }
            // Portrait hold roll angle in degrees
            let rad = atan2(gravity.x, -gravity.y)
            let deg = rad * 180.0 / .pi
            if abs(deg) < 55 {
                self.latestRollDeg = deg
            }
        }
    }

    func stopMotionUpdates() {
        if motionManager.isDeviceMotionActive {
            motionManager.stopDeviceMotionUpdates()
        }
    }

    func analyzeIfReady(
        ciImage: CIImage,
        photographerId: String,
        completion: @escaping (CompositionState) -> Void
    ) {
        let now = CFAbsoluteTimeGetCurrent()
        guard !isBusy, (now - lastAnalysisTime) >= 0.10 else { return }
        isBusy = true
        lastAnalysisTime = now
        let sensorRoll = latestRollDeg

        queue.async { [weak self] in
            guard let self else { return }
            defer { self.isBusy = false }

            // Downscale for fast Vision + color stats (~240px wide)
            let extent = ciImage.extent
            guard extent.width > 0, extent.height > 0 else { return }
            let scale = min(1.0, 240.0 / max(extent.width, extent.height))
            let small = ciImage.transformed(by: CGAffineTransform(scaleX: scale, y: scale))

            let faceReq = VNDetectFaceRectanglesRequest()
            let saliencyReq = VNGenerateAttentionBasedSaliencyImageRequest()
            let horizonReq = VNDetectHorizonRequest()

            let handler = VNImageRequestHandler(ciImage: small, options: [:])
            try? handler.perform([faceReq, saliencyReq, horizonReq])

            // 1. Subject location & fill ratio (Face priority -> Attention Saliency fallback)
            var hasFace = false
            var subX = 0.5
            var subY = 0.5
            var fillRatio = 0.38

            if let face = faceReq.results?.first {
                hasFace = true
                // Vision origin is bottom-left; convert to top-left UI coordinates
                subX = Double(face.boundingBox.midX)
                subY = 1.0 - Double(face.boundingBox.midY)
                fillRatio = min(0.9, max(Double(face.boundingBox.width) * 1.5, Double(face.boundingBox.height) * 1.7))
            } else if let sal = saliencyReq.results?.first, let box = sal.salientObjects?.first?.boundingBox {
                subX = Double(box.midX)
                subY = 1.0 - Double(box.midY)
                fillRatio = min(0.9, max(Double(box.width), Double(box.height)))
            }

            // 2. Horizon tilt (Vision horizon fused with CoreMotion gyroscope)
            var tiltDeg = sensorRoll
            if let horizon = horizonReq.results?.first, horizon.confidence > 0.35 {
                let visionDeg = Double(horizon.angle) * 180.0 / .pi
                if abs(visionDeg) < 28 {
                    tiltDeg = sensorRoll * 0.7 + visionDeg * 0.3
                }
            }

            // 3. Fast color statistics (mean luminance, warmth, upper sky ratio)
            let stats = self.extractColorStats(from: small)

            // EMA smoothing
            let alpha = 0.30
            self.smoothSubX += (subX - self.smoothSubX) * alpha
            self.smoothSubY += (subY - self.smoothSubY) * alpha
            self.smoothTilt += (tiltDeg - self.smoothTilt) * alpha

            let state = CompositionSolver.evaluate(CompositionInput(
                photographerId: photographerId,
                subject: NormalizedPoint(x: self.smoothSubX, y: self.smoothSubY),
                subjectFillRatio: fillRatio,
                hasFace: hasFace,
                tiltDeg: self.smoothTilt,
                meanLuminance: stats.meanL,
                meanWarmth: stats.meanWarm,
                upperSkyRatio: stats.upperSkyRatio
            ))

            DispatchQueue.main.async {
                completion(state)
            }
        }
    }

    private func extractColorStats(from image: CIImage) -> (meanL: Double, meanWarm: Double, upperSkyRatio: Double) {
        let w = 32
        let h = 32
        let sx = CGFloat(w) / max(1, image.extent.width)
        let sy = CGFloat(h) / max(1, image.extent.height)
        let tiny = image
            .transformed(by: CGAffineTransform(translationX: -image.extent.origin.x, y: -image.extent.origin.y))
            .transformed(by: CGAffineTransform(scaleX: sx, y: sy))

        var pixels = [UInt8](repeating: 0, count: w * h * 4)
        ciContext.render(
            tiny,
            toBitmap: &pixels,
            rowBytes: w * 4,
            bounds: CGRect(x: 0, y: 0, width: w, height: h),
            format: .RGBA8,
            colorSpace: CGColorSpaceCreateDeviceRGB()
        )

        var sumL = 0.0
        var sumWarm = 0.0
        var skyCount = 0
        let total = w * h
        let upperRows = Int(Double(h) * 0.4)

        for y in 0..<h {
            for x in 0..<w {
                let p = (y * w + x) * 4
                let r = Double(pixels[p]) / 255.0
                let g = Double(pixels[p + 1]) / 255.0
                let b = Double(pixels[p + 2]) / 255.0
                let l = 0.299 * r + 0.587 * g + 0.114 * b
                sumL += l
                sumWarm += (r - b)
                if y < upperRows && b > r + 0.08 && b > 0.35 && l > 0.35 {
                    skyCount += 1
                }
            }
        }
        return (
            sumL / Double(total),
            sumWarm / Double(total),
            Double(skyCount) / Double(max(1, upperRows * w))
        )
    }
}
