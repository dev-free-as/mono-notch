import AVFoundation
import SwiftUI

struct QRScanner: UIViewControllerRepresentable {
  var found: (String) -> Void
  func makeUIViewController(context: Context) -> ScannerController {
    let c = ScannerController()
    c.found = found
    return c
  }
  func updateUIViewController(_ c: ScannerController, context: Context) {}
  static func dismantleUIViewController(_ c: ScannerController, coordinator: ()) { c.stop() }
}
final class ScannerController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
  let capture = AVCaptureSession()
  let worker = DispatchQueue(label: "mono.scanner")
  var found: ((String) -> Void)?
  var preview: AVCaptureVideoPreviewLayer?
  var consumed = false
  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .black
    AVCaptureDevice.requestAccess(for: .video) { ok in
      if ok {
        DispatchQueue.main.async { self.configure() }
      } else {
        DispatchQueue.main.async {
          let label = UILabel()
          label.text = "설정에서 카메라 접근을 허용하세요."
          label.textColor = .white
          label.textAlignment = .center
          label.frame = self.view.bounds
          label.autoresizingMask = [.flexibleWidth, .flexibleHeight]
          self.view.addSubview(label)
        }
      }
    }
  }
  func configure() {
    guard let device = AVCaptureDevice.default(for: .video),
      let input = try? AVCaptureDeviceInput(device: device), capture.canAddInput(input)
    else { return }
    capture.addInput(input)
    let output = AVCaptureMetadataOutput()
    guard capture.canAddOutput(output) else { return }
    capture.addOutput(output)
    output.setMetadataObjectsDelegate(self, queue: .main)
    output.metadataObjectTypes = [.qr]
    let layer = AVCaptureVideoPreviewLayer(session: capture)
    layer.videoGravity = .resizeAspectFill
    view.layer.addSublayer(layer)
    preview = layer
    layer.frame = view.bounds
    worker.async { self.capture.startRunning() }
  }
  override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    preview?.frame = view.bounds
  }
  func metadataOutput(
    _ output: AVCaptureMetadataOutput, didOutput objects: [AVMetadataObject],
    from connection: AVCaptureConnection
  ) {
    guard !consumed,
      let value = (objects.first as? AVMetadataMachineReadableCodeObject)?.stringValue,
      value.hasPrefix("mononotch://pair?")
    else { return }
    consumed = true
    stop()
    found?(value)
  }
  func stop() { worker.async { self.capture.stopRunning() } }
}
