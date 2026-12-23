import ExpoModulesCore

public class FeegaSealModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FeegaSeal")

    Function("randomBytes") { (count: Int) throws -> Data in
      try SealCore.randomBytes(count)
    }

    Function("sha256") { (data: Data) -> Data in
      SealCore.sha256(data)
    }

    Function("hkdfSha256") { (secret: Data, salt: Data, info: Data, length: Int) -> Data in
      SealCore.hkdfSha256(secret: secret, salt: salt, info: info, length: length)
    }

    Function("x25519Secret") { () -> Data in
      SealCore.x25519Secret()
    }

    Function("x25519Public") { (secret: Data) throws -> Data in
      try SealCore.x25519Public(secret: secret)
    }

    Function("x25519Shared") { (secret: Data, peer: Data) throws -> Data in
      try SealCore.x25519Shared(secret: secret, peer: peer)
    }

    Function("ed25519Secret") { () -> Data in
      SealCore.ed25519Secret()
    }

    Function("ed25519Public") { (secret: Data) throws -> Data in
      try SealCore.ed25519Public(secret: secret)
    }

    Function("ed25519Sign") { (secret: Data, message: Data) throws -> Data in
      try SealCore.ed25519Sign(secret: secret, message: message)
    }

    Function("ed25519Verify") { (publicKey: Data, signature: Data, message: Data) -> Bool in
      SealCore.ed25519Verify(publicKey: publicKey, signature: signature, message: message)
    }

    Function("aeadSeal") { (key: Data, nonce: Data, aad: Data, plain: Data) throws -> Data in
      try SealCore.aeadSeal(key: key, nonce: nonce, aad: aad, plain: plain)
    }

    Function("aeadOpen") { (key: Data, nonce: Data, aad: Data, sealed: Data) -> Data? in
      SealCore.aeadOpen(key: key, nonce: nonce, aad: aad, sealed: sealed)
    }
  }
}
