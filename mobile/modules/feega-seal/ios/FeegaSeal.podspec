Pod::Spec.new do |s|
  s.name           = 'FeegaSeal'
  s.version        = '1.0.0'
  s.summary        = 'Apple CryptoKit for the phone to computer seal'
  s.description    = 'X25519, Ed25519, HKDF-SHA256 and ChaCha20-Poly1305 from the operating system'
  s.license        = 'MIT'
  s.author         = 'Feega'
  s.homepage       = 'https://www.feega.app'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { :path => '.' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = 'Core/*.swift', '*.swift'
  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule'
  }
end
