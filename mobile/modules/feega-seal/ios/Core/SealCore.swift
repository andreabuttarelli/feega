import CryptoKit
import Foundation
import Security

enum SealError: Error {
  case randomFailed(OSStatus)
  case sealedTooShort
}

enum SealCore {
  private static let tagBytes = 16

  static func randomBytes(_ count: Int) throws -> Data {
    var bytes = Data(count: count)
    let status = bytes.withUnsafeMutableBytes { SecRandomCopyBytes(kSecRandomDefault, count, $0.baseAddress!) }
    guard status == errSecSuccess else {
      throw SealError.randomFailed(status)
    }

    return bytes
  }

  static func sha256(_ data: Data) -> Data {
    Data(SHA256.hash(data: data))
  }

  static func hkdfSha256(secret: Data, salt: Data, info: Data, length: Int) -> Data {
    let key = HKDF<SHA256>.deriveKey(inputKeyMaterial: SymmetricKey(data: secret), salt: salt, info: info, outputByteCount: length)

    return key.withUnsafeBytes { Data($0) }
  }

  static func x25519Secret() -> Data {
    Curve25519.KeyAgreement.PrivateKey().rawRepresentation
  }

  static func x25519Public(secret: Data) throws -> Data {
    try Curve25519.KeyAgreement.PrivateKey(rawRepresentation: secret).publicKey.rawRepresentation
  }

  static func x25519Shared(secret: Data, peer: Data) throws -> Data {
    let key = try Curve25519.KeyAgreement.PrivateKey(rawRepresentation: secret)
    let shared = try key.sharedSecretFromKeyAgreement(with: Curve25519.KeyAgreement.PublicKey(rawRepresentation: peer))

    return shared.withUnsafeBytes { Data($0) }
  }

  static func ed25519Secret() -> Data {
    Curve25519.Signing.PrivateKey().rawRepresentation
  }

  static func ed25519Public(secret: Data) throws -> Data {
    try Curve25519.Signing.PrivateKey(rawRepresentation: secret).publicKey.rawRepresentation
  }

  static func ed25519Sign(secret: Data, message: Data) throws -> Data {
    try Curve25519.Signing.PrivateKey(rawRepresentation: secret).signature(for: message)
  }

  static func ed25519Verify(publicKey: Data, signature: Data, message: Data) -> Bool {
    guard let key = try? Curve25519.Signing.PublicKey(rawRepresentation: publicKey) else {
      return false
    }

    return key.isValidSignature(signature, for: message)
  }

  static func aeadSeal(key: Data, nonce: Data, aad: Data, plain: Data) throws -> Data {
    let box = try ChaChaPoly.seal(plain, using: SymmetricKey(data: key), nonce: ChaChaPoly.Nonce(data: nonce), authenticating: aad)

    return box.ciphertext + box.tag
  }

  static func aeadOpen(key: Data, nonce: Data, aad: Data, sealed: Data) -> Data? {
    guard sealed.count >= tagBytes, let nonce = try? ChaChaPoly.Nonce(data: nonce) else {
      return nil
    }

    let body = Data(sealed)
    let split = body.count - tagBytes
    guard let box = try? ChaChaPoly.SealedBox(nonce: nonce, ciphertext: body.prefix(split), tag: body.suffix(tagBytes)) else {
      return nil
    }

    return try? ChaChaPoly.open(box, using: SymmetricKey(data: key), authenticating: aad)
  }
}
