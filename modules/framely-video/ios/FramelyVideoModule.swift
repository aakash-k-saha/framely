import AVFoundation
import CoreVideo
import ExpoModulesCore
import UIKit

/// Writes JPEG frames into an H.264 MP4 with AVAssetWriter, on the phone.
public class FramelyVideoModule: Module {
  private var writer: AVAssetWriter?
  private var input: AVAssetWriterInput?
  private var adaptor: AVAssetWriterInputPixelBufferAdaptor?
  private var url: URL?
  private var size = CGSize.zero
  private var fps: Int32 = 30
  private var index: Int64 = 0
  private let queue = DispatchQueue(label: "app.framely.video")

  public func definition() -> ModuleDefinition {
    Name("FramelyVideo")

    AsyncFunction("start") { (path: String, width: Int, height: Int, fps: Int) in
      try self.queue.sync {
        self.reset()
        let fileURL = path.hasPrefix("file://") ? URL(string: path)! : URL(fileURLWithPath: path)
        try? FileManager.default.removeItem(at: fileURL)
        let writer = try AVAssetWriter(outputURL: fileURL, fileType: .mp4)
        let settings: [String: Any] = [
          AVVideoCodecKey: AVVideoCodecType.h264,
          AVVideoWidthKey: width,
          AVVideoHeightKey: height,
          AVVideoCompressionPropertiesKey: [
            AVVideoAverageBitRateKey: 8_000_000,
            AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
          ],
        ]
        let input = AVAssetWriterInput(mediaType: .video, outputSettings: settings)
        input.expectsMediaDataInRealTime = false
        let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
          kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
          kCVPixelBufferWidthKey as String: width,
          kCVPixelBufferHeightKey as String: height,
          kCVPixelBufferCGImageCompatibilityKey as String: true,
          kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
        ])
        guard writer.canAdd(input) else { throw VideoError("Cannot add a video track") }
        writer.add(input)
        guard writer.startWriting() else { throw VideoError(writer.error?.localizedDescription ?? "Cannot start the video") }
        writer.startSession(atSourceTime: .zero)
        self.writer = writer
        self.input = input
        self.adaptor = adaptor
        self.url = fileURL
        self.size = CGSize(width: width, height: height)
        self.fps = Int32(fps)
        self.index = 0
      }
    }

    AsyncFunction("append") { (jpegBase64: String) in
      try self.queue.sync {
        guard let input = self.input, let adaptor = self.adaptor else { throw VideoError("No video started") }
        guard let data = Data(base64Encoded: jpegBase64), let image = UIImage(data: data)?.cgImage else { throw VideoError("Bad frame") }
        while !input.isReadyForMoreMediaData { Thread.sleep(forTimeInterval: 0.005) }
        guard let pool = adaptor.pixelBufferPool else { throw VideoError("No pixel buffer pool") }
        var buffer: CVPixelBuffer?
        CVPixelBufferPoolCreatePixelBuffer(nil, pool, &buffer)
        guard let pixels = buffer else { throw VideoError("No pixel buffer") }
        CVPixelBufferLockBaseAddress(pixels, [])
        let ctx = CGContext(
          data: CVPixelBufferGetBaseAddress(pixels),
          width: Int(self.size.width), height: Int(self.size.height), bitsPerComponent: 8,
          bytesPerRow: CVPixelBufferGetBytesPerRow(pixels), space: CGColorSpaceCreateDeviceRGB(),
          bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)
        ctx?.draw(image, in: CGRect(origin: .zero, size: self.size))
        CVPixelBufferUnlockBaseAddress(pixels, [])
        let time = CMTime(value: self.index, timescale: self.fps)
        guard adaptor.append(pixels, withPresentationTime: time) else { throw VideoError(self.writer?.error?.localizedDescription ?? "Could not add a frame") }
        self.index += 1
      }
    }

    AsyncFunction("finish") { (promise: Promise) in
      self.queue.async {
        guard let writer = self.writer, let input = self.input, let url = self.url else {
          promise.reject(VideoError("No video started")); return
        }
        input.markAsFinished()
        writer.finishWriting {
          if writer.status == .completed { promise.resolve(url.absoluteString) } else { promise.reject(VideoError(writer.error?.localizedDescription ?? "Could not finish the video")) }
          self.queue.async { self.writer = nil; self.input = nil; self.adaptor = nil; self.url = nil }
        }
      }
    }

    AsyncFunction("cancel") {
      self.queue.sync { self.reset() }
    }
  }

  private func reset() {
    writer?.cancelWriting()
    if let url = url { try? FileManager.default.removeItem(at: url) }
    writer = nil; input = nil; adaptor = nil; url = nil; index = 0
  }
}

struct VideoError: Error, CustomStringConvertible {
  let description: String
  init(_ message: String) { description = message }
}
