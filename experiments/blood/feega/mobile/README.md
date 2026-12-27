# Mobile Feega in Blood

Sources live in `feega/src/mobile*.blood`: phone layouts for every screen, sheet, menu and state, the RevenueCat port and its tests. Purchases sit behind `StorePort`; `UnlinkedStore` reports them unavailable until the platform links the store SDK, and the paywall says so.

- Web preview: `sh feega/mobile/build_preview.sh`, then `node feega/web/serve.mjs feega/mobile/preview/build/dist`. Preview state index is added to the 844 height.
- Unit tests: from a staged package, `blood test src/mobile_tests.blood src/mobile_purchases.blood`.
- iOS simulator: `sh feega/mobile/build_ios_app.sh` builds `feega/mobile/ios/build/Feega.app`. Under it, Blood's guide and toolchain give `blood build <entry> --target ios-sim-arm64 --emit staticlib --emit-header BloodApp.h -o libfeega.a`; the static library implements the `blood_ios_open`/`close`/`event`/`snapshot` ABI read by the toolchain's `pkg/ui/ios/BloodViewController.m`, linked with `pkg/ui/mac/metal_mac.m` and UIKit/Metal/QuartzCore/CoreText/CoreGraphics/ImageIO/UniformTypeIdentifiers/CoreVideo/IOSurface.
- Android: Blood's toolchain builds `blood build <entry> --target android-arm64 --emit cdylib -o libfeega.so` (checked on a probe, ELF aarch64). The cached `ui` package has no Android host sources and Venule is not installed offline, so the APK wrapper remains to be written (JNI/NativeActivity, manifest, Gradle).
