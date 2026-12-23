import XCTest
@testable import FeegaSealCore

private struct Vectors: Decodable {
  struct Aead: Decodable { let key, nonce, aad, plaintext, ciphertext, tag: String }
  struct Scalar: Decodable { let scalar, u, out: String }
  struct Exchange: Decodable { let alicePrivate, alicePublic, bobPrivate, bobPublic, shared: String }
  struct Signature: Decodable { let secret, `public`, message, signature: String }
  struct Derivation: Decodable { let ikm, salt, info: String; let length: Int; let okm: String }
  struct Digest: Decodable { let message, digest: String }

  let aead: Aead
  let x25519: [Scalar]
  let exchange: Exchange
  let ed25519: [Signature]
  let hkdf: [Derivation]
  let sha256: [Digest]
}

private func data(_ hex: String) -> Data {
  var bytes = Data()
  var index = hex.startIndex
  while index < hex.endIndex {
    let next = hex.index(index, offsetBy: 2)
    bytes.append(UInt8(hex[index..<next], radix: 16)!)
    index = next
  }
  return bytes
}

private func readVectors() throws -> Vectors {
  let file = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("vectors.json")
  return try JSONDecoder().decode(Vectors.self, from: Data(contentsOf: file))
}

private func flipped(_ bytes: Data) -> Data {
  var copy = bytes
  copy[copy.startIndex] ^= 1
  return copy
}

final class SealCoreTests: XCTestCase {
  func testRfc8439SealsAndOpensTheExample() throws {
    let v = try readVectors().aead
    let sealed = try SealCore.aeadSeal(key: data(v.key), nonce: data(v.nonce), aad: data(v.aad), plain: data(v.plaintext))

    XCTAssertEqual(sealed, data(v.ciphertext + v.tag))
    XCTAssertEqual(SealCore.aeadOpen(key: data(v.key), nonce: data(v.nonce), aad: data(v.aad), sealed: sealed), data(v.plaintext))
  }

  func testRfc8439OpensFromAViewIntoALargerBuffer() throws {
    let v = try readVectors().aead
    let sealed = data(v.ciphertext + v.tag)
    let padded = Data([0]) + sealed + Data([0])

    XCTAssertEqual(SealCore.aeadOpen(key: data(v.key), nonce: data(v.nonce), aad: data(v.aad), sealed: padded.dropFirst().dropLast()), data(v.plaintext))
  }

  func testRfc8439RefusesAnythingChanged() throws {
    let v = try readVectors().aead
    let sealed = data(v.ciphertext + v.tag)
    var tag = sealed
    tag[tag.count - 1] ^= 1

    XCTAssertNil(SealCore.aeadOpen(key: data(v.key), nonce: data(v.nonce), aad: data(v.aad), sealed: tag))
    XCTAssertNil(SealCore.aeadOpen(key: data(v.key), nonce: data(v.nonce), aad: data(v.aad), sealed: flipped(sealed)))
    XCTAssertNil(SealCore.aeadOpen(key: data(v.key), nonce: data(v.nonce), aad: flipped(data(v.aad)), sealed: sealed))
    XCTAssertNil(SealCore.aeadOpen(key: data(v.key), nonce: flipped(data(v.nonce)), aad: data(v.aad), sealed: sealed))
    XCTAssertNil(SealCore.aeadOpen(key: data(v.key), nonce: data(v.nonce), aad: data(v.aad), sealed: sealed.prefix(15)))
  }

  func testRfc7748X25519Vectors() throws {
    for v in try readVectors().x25519 {
      XCTAssertEqual(try SealCore.x25519Shared(secret: data(v.scalar), peer: data(v.u)), data(v.out))
    }
  }

  func testRfc7748KeyExchange() throws {
    let v = try readVectors().exchange

    XCTAssertEqual(try SealCore.x25519Public(secret: data(v.alicePrivate)), data(v.alicePublic))
    XCTAssertEqual(try SealCore.x25519Public(secret: data(v.bobPrivate)), data(v.bobPublic))
    XCTAssertEqual(try SealCore.x25519Shared(secret: data(v.alicePrivate), peer: data(v.bobPublic)), data(v.shared))
    XCTAssertEqual(try SealCore.x25519Shared(secret: data(v.bobPrivate), peer: data(v.alicePublic)), data(v.shared))
  }

  func testRfc8032Ed25519Vectors() throws {
    let all = try readVectors().ed25519
    for (index, v) in all.enumerated() {
      let message = data(v.message)
      let signature = data(v.signature)
      let publicKey = data(v.public)
      let other = all[(index + 1) % all.count]

      XCTAssertEqual(try SealCore.ed25519Public(secret: data(v.secret)), publicKey)
      XCTAssertTrue(SealCore.ed25519Verify(publicKey: publicKey, signature: try SealCore.ed25519Sign(secret: data(v.secret), message: message), message: message))
      XCTAssertTrue(SealCore.ed25519Verify(publicKey: publicKey, signature: signature, message: message))
      XCTAssertFalse(SealCore.ed25519Verify(publicKey: publicKey, signature: signature, message: message + Data([0])))
      XCTAssertFalse(SealCore.ed25519Verify(publicKey: publicKey, signature: flipped(signature), message: message))
      XCTAssertFalse(SealCore.ed25519Verify(publicKey: data(other.public), signature: signature, message: message))
    }
  }

  func testRfc5869HkdfVectors() throws {
    for v in try readVectors().hkdf {
      XCTAssertEqual(SealCore.hkdfSha256(secret: data(v.ikm), salt: data(v.salt), info: data(v.info), length: v.length), data(v.okm))
    }
  }

  func testSha256Vectors() throws {
    for v in try readVectors().sha256 {
      XCTAssertEqual(SealCore.sha256(data(v.message)), data(v.digest))
    }
  }

  func testRandomBytesHaveTheLengthAskedAndDifferEachTime() throws {
    XCTAssertEqual(try SealCore.randomBytes(32).count, 32)
    XCTAssertNotEqual(try SealCore.randomBytes(32), try SealCore.randomBytes(32))
  }

  func testNewSecretsDifferEachTime() {
    XCTAssertNotEqual(SealCore.x25519Secret(), SealCore.x25519Secret())
    XCTAssertNotEqual(SealCore.ed25519Secret(), SealCore.ed25519Secret())
  }
}
