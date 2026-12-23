// swift-tools-version:5.9
import PackageDescription

let package = Package(
  name: "FeegaSealCore",
  platforms: [.iOS(.v16)],
  products: [.library(name: "FeegaSealCore", targets: ["FeegaSealCore"])],
  targets: [
    .target(name: "FeegaSealCore", path: "ios/Core"),
    .testTarget(name: "FeegaSealCoreTests", dependencies: ["FeegaSealCore"], path: "swift-tests")
  ]
)
