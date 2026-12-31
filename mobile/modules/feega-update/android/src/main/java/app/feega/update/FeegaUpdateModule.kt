package app.feega.update

import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class FeegaUpdateModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FeegaUpdate")

    Function("versionCode") {
      installer().versionCode()
    }

    Function("mayInstall") {
      installer().mayInstall()
    }

    Function("askInstall") {
      installer().askInstall()
    }

    Function("unmetered") {
      installer().unmetered()
    }

    AsyncFunction("download") { url: String, sha256: String, versionCode: Double ->
      try {
        installer().download(url, sha256, versionCode.toLong())
      } catch (err: UpdateFailure) {
        throw CodedException(err.code, err.message, err)
      }
    }

    AsyncFunction("install") { versionCode: Double ->
      try {
        installer().install(versionCode.toLong())
      } catch (err: UpdateFailure) {
        throw CodedException(err.code, err.message, err)
      }
    }

    Function("waitToInstall") { versionCode: Double ->
      installer().waitToInstall(versionCode.toLong())
    }

    Function("cancelWait") {
      installer().cancelWait()
    }
  }

  private fun installer(): ApkInstaller {
    val ctx = appContext.reactContext ?: appContext.currentActivity
      ?: throw CodedException("ERR_NO_CONTEXT", "Android context unavailable", null)

    return ApkInstaller(ctx.applicationContext)
  }
}
