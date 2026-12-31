package app.feega.update

import android.app.ActivityManager
import android.app.PendingIntent
import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageInstaller
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.os.PersistableBundle
import android.provider.Settings
import android.util.Log
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

internal class UpdateFailure(val code: String, override val message: String) : Exception(message)

internal class ApkInstaller(private val context: Context) {
  companion object {
    const val TAG = "FeegaUpdate"
    const val EXTRA_VERSION_CODE = "versionCode"
    const val EXTRA_SESSION_ID = "sessionId"
    const val NO_SESSION_ID = -1

    private const val CACHE_DIR_NAME = "feega-update"
    private const val APK_EXTENSION = ".apk"
    private const val PART_EXTENSION = ".part"
    private const val MAX_APK_BYTES = 300L * 1024L * 1024L
    private const val BUFFER_SIZE = 32 * 1024
    private const val CONNECT_TIMEOUT_MS = 15_000
    private const val READ_TIMEOUT_MS = 30_000
    private const val MAX_REDIRECTS = 5
    private const val HTTP_OK = 200
    private const val HTTP_MULTIPLE_CHOICES = 300
    private const val HTTP_MOVED_PERM = 301
    private const val HTTP_FOUND = 302
    private const val HTTP_SEE_OTHER = 303
    private const val HTTP_TEMP_REDIRECT = 307
    private const val HTTP_PERM_REDIRECT = 308
    private const val DEFAULT_WAIT_SECONDS = 600L
    private const val WAIT_META_NAME = "app.feega.update.WAIT_SECONDS"
    private const val SECONDS_TO_MS = 1000L
    private const val JOB_ID = 47_012
    private const val INSTALL_REQUEST_CODE = 47_013
    private const val SESSION_NAME = "feega-self-update"
    private const val SHA256_ALGORITHM = "SHA-256"
    private const val SHA256_HEX_LEN = 64
    private const val HEX_CHARS = "0123456789abcdef"
    private const val HEX_SHIFT = 4
    private const val HEX_MASK = 0x0f
    private const val BYTE_MASK = 0xff
    private val HEX_PATTERN = Regex("^[0-9a-f]{$SHA256_HEX_LEN}$")

    fun abandon(context: Context, sessionId: Int) {
      if (sessionId < 0) {
        return
      }

      val installer = context.packageManager.packageInstaller
      abandonSession(installer, sessionId)
    }

    private fun abandonSession(installer: PackageInstaller, sessionId: Int) {
      try {
        installer.abandonSession(sessionId)
      } catch (err: Exception) {
        Log.w(TAG, "Session $sessionId was already closed: ${err.javaClass.simpleName}")
      }
    }
  }

  fun versionCode(): Long {
    val info = installedInfo()

    return codeOf(info)
  }

  fun mayInstall(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return true
    }

    return context.packageManager.canRequestPackageInstalls()
  }

  fun askInstall() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
      return
    }

    val intent = Intent(
      Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
      Uri.parse("package:${context.packageName}")
    )
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(intent)
  }

  fun unmetered(): Boolean {
    val manager = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
      ?: return false
    val network = manager.activeNetwork ?: return false
    val caps = manager.getNetworkCapabilities(network) ?: return false

    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
      caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
  }

  fun inForeground(): Boolean {
    val state = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(state)

    return state.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_VISIBLE
  }

  fun download(url: String, sha256: String, expectedCode: Long): Boolean {
    val expectedHash = sha256.lowercase()
    if (!HEX_PATTERN.matches(expectedHash)) {
      throw UpdateFailure("ERR_BAD_HASH", "Invalid SHA-256 hash")
    }

    val dir = updateDir()
    val finalFile = File(dir, "$expectedCode$APK_EXTENSION")
    val partFile = File(dir, "$expectedCode$APK_EXTENSION$PART_EXTENSION")

    if (finalFile.exists()) {
      if (fileHash(finalFile) == expectedHash) {
        verifyOrDelete(finalFile, expectedCode)
        pruneOthers(dir, finalFile.name)
        return true
      }
      finalFile.delete()
    }

    if (partFile.exists()) {
      partFile.delete()
    }

    try {
      val actualHash = fetchToFile(url, partFile)
      if (actualHash != expectedHash) {
        partFile.delete()
        throw UpdateFailure("ERR_HASH_MISMATCH", "SHA-256 mismatch")
      }

      if (finalFile.exists()) {
        finalFile.delete()
      }

      if (!partFile.renameTo(finalFile)) {
        throw UpdateFailure("ERR_RENAME_FAILED", "Could not move downloaded APK")
      }

      verifyOrDelete(finalFile, expectedCode)
      pruneOthers(dir, finalFile.name)
      return true
    } catch (err: UpdateFailure) {
      partFile.delete()
      throw err
    } catch (err: Exception) {
      partFile.delete()
      throw UpdateFailure("ERR_DOWNLOAD_FAILED", err.message ?: "Download failed")
    }
  }

  fun install(expectedCode: Long) {
    val apkFile = File(updateDir(), "$expectedCode$APK_EXTENSION")
    if (!apkFile.exists()) {
      throw UpdateFailure("ERR_MISSING_APK", "APK missing for versionCode $expectedCode")
    }

    verifyOrDelete(apkFile, expectedCode)

    val installer = context.packageManager.packageInstaller
    abandonAll(installer)

    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
    params.setAppPackageName(context.packageName)
    params.setSize(apkFile.length())
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }

    val sessionId = installer.createSession(params)
    try {
      installer.openSession(sessionId).use { session ->
        writeSession(session, apkFile)
        session.commit(confirmSender(sessionId))
      }
    } catch (err: Exception) {
      abandonSession(installer, sessionId)
      throw UpdateFailure("ERR_INSTALL_FAILED", err.message ?: "Install failed")
    }
  }

  fun waitToInstall(versionCode: Long) {
    val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler
      ?: return

    val extras = PersistableBundle()
    extras.putLong(EXTRA_VERSION_CODE, versionCode)

    val component = ComponentName(context, UpdateJobService::class.java)
    val info = JobInfo.Builder(JOB_ID, component)
      .setMinimumLatency(waitDelayMs())
      .setExtras(extras)
      .build()

    scheduler.schedule(info)
  }

  fun cancelWait() {
    val scheduler = context.getSystemService(Context.JOB_SCHEDULER_SERVICE) as? JobScheduler
      ?: return

    scheduler.cancel(JOB_ID)
  }

  private fun updateDir(): File {
    val dir = File(context.cacheDir, CACHE_DIR_NAME)
    if (!dir.exists() && !dir.mkdirs()) {
      throw UpdateFailure("ERR_CACHE_DIR", "Could not create update cache directory")
    }

    return dir
  }

  private fun pruneOthers(dir: File, keepName: String) {
    val children = dir.listFiles() ?: return
    for (child in children) {
      if (child.name != keepName) {
        child.delete()
      }
    }
  }

  private fun fetchToFile(startUrl: String, dest: File): String {
    val conn = openFinal(startUrl)
    try {
      val status = conn.responseCode
      if (status != HTTP_OK) {
        throw UpdateFailure("ERR_HTTP_STATUS", "HTTP $status")
      }

      val declared = conn.contentLengthLong
      if (declared > MAX_APK_BYTES) {
        throw UpdateFailure("ERR_TOO_LARGE", "APK exceeds size cap")
      }

      val digest = MessageDigest.getInstance(SHA256_ALGORITHM)
      val buffer = ByteArray(BUFFER_SIZE)
      var total = 0L

      conn.inputStream.use { input ->
        FileOutputStream(dest).use { output ->
          while (true) {
            val read = input.read(buffer)
            if (read < 0) {
              break
            }
            total += read
            if (total > MAX_APK_BYTES) {
              throw UpdateFailure("ERR_TOO_LARGE", "APK exceeds size cap")
            }
            digest.update(buffer, 0, read)
            output.write(buffer, 0, read)
          }
          output.fd.sync()
        }
      }

      return toHex(digest.digest())
    } finally {
      conn.disconnect()
    }
  }

  private fun openFinal(startUrl: String): HttpURLConnection {
    var current = URL(startUrl)
    var hops = 0

    while (hops <= MAX_REDIRECTS) {
      val conn = (current.openConnection() as? HttpURLConnection)
        ?: throw UpdateFailure("ERR_BAD_URL", "Unsupported URL scheme")
      conn.connectTimeout = CONNECT_TIMEOUT_MS
      conn.readTimeout = READ_TIMEOUT_MS
      conn.instanceFollowRedirects = false
      conn.connect()

      val code = conn.responseCode
      if (!isRedirect(code)) {
        return conn
      }

      val location = conn.getHeaderField("Location")
      conn.disconnect()
      if (location.isNullOrBlank()) {
        throw UpdateFailure("ERR_BAD_REDIRECT", "Redirect without Location")
      }

      current = URL(current, location)
      hops += 1
    }

    throw UpdateFailure("ERR_TOO_MANY_REDIRECTS", "Too many redirects")
  }

  private fun isRedirect(code: Int): Boolean {
    if (code < HTTP_MULTIPLE_CHOICES) {
      return false
    }

    return code == HTTP_MOVED_PERM ||
      code == HTTP_FOUND ||
      code == HTTP_SEE_OTHER ||
      code == HTTP_TEMP_REDIRECT ||
      code == HTTP_PERM_REDIRECT
  }

  private fun fileHash(file: File): String {
    val digest = MessageDigest.getInstance(SHA256_ALGORITHM)
    val buffer = ByteArray(BUFFER_SIZE)

    FileInputStream(file).use { input ->
      while (true) {
        val read = input.read(buffer)
        if (read < 0) {
          break
        }
        digest.update(buffer, 0, read)
      }
    }

    return toHex(digest.digest())
  }

  private fun toHex(bytes: ByteArray): String {
    val chars = CharArray(bytes.size * 2)
    for (index in bytes.indices) {
      val value = bytes[index].toInt() and BYTE_MASK
      chars[index * 2] = HEX_CHARS[value ushr HEX_SHIFT]
      chars[index * 2 + 1] = HEX_CHARS[value and HEX_MASK]
    }

    return String(chars)
  }

  private fun verifyOrDelete(file: File, expectedCode: Long) {
    if (validArchive(file, expectedCode)) {
      return
    }

    file.delete()
    throw UpdateFailure("ERR_INVALID_APK", "Archive validation failed")
  }

  private fun validArchive(file: File, expectedCode: Long): Boolean {
    val info = archiveInfo(file) ?: return false
    if (info.packageName != context.packageName) {
      return false
    }

    val archiveCode = codeOf(info)
    if (archiveCode != expectedCode) {
      return false
    }

    return archiveCode > versionCode()
  }

  private fun writeSession(session: PackageInstaller.Session, apkFile: File) {
    val buffer = ByteArray(BUFFER_SIZE)

    session.openWrite(SESSION_NAME, 0, apkFile.length()).use { output ->
      FileInputStream(apkFile).use { input ->
        while (true) {
          val read = input.read(buffer)
          if (read < 0) {
            break
          }
          output.write(buffer, 0, read)
        }
      }
      session.fsync(output)
    }
  }

  private fun confirmSender(sessionId: Int): android.content.IntentSender {
    val intent = Intent(context, UpdateReceiver::class.java)
    intent.setPackage(context.packageName)
    intent.putExtra(EXTRA_SESSION_ID, sessionId)

    val mutableFlag = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      PendingIntent.FLAG_MUTABLE
    } else {
      0
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or mutableFlag

    return PendingIntent.getBroadcast(context, INSTALL_REQUEST_CODE, intent, flags).intentSender
  }

  private fun abandonAll(installer: PackageInstaller) {
    for (info in installer.mySessions) {
      abandonSession(installer, info.sessionId)
    }
  }

  private fun waitDelayMs(): Long {
    val seconds = readWaitMeta() ?: DEFAULT_WAIT_SECONDS
    if (seconds <= 0L) {
      return DEFAULT_WAIT_SECONDS * SECONDS_TO_MS
    }

    return seconds * SECONDS_TO_MS
  }

  @Suppress("DEPRECATION")
  private fun readWaitMeta(): Long? {
    val pm = context.packageManager
    val appInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      pm.getApplicationInfo(
        context.packageName,
        PackageManager.ApplicationInfoFlags.of(PackageManager.GET_META_DATA.toLong())
      )
    } else {
      pm.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
    }

    val value = appInfo.metaData?.get(WAIT_META_NAME) ?: return null
    if (value is Number) {
      return value.toLong()
    }

    if (value is String) {
      return value.toLongOrNull()
    }

    return null
  }

  @Suppress("DEPRECATION")
  private fun installedInfo(): PackageInfo {
    val pm = context.packageManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      return pm.getPackageInfo(context.packageName, PackageManager.PackageInfoFlags.of(0))
    }

    return pm.getPackageInfo(context.packageName, 0)
  }

  @Suppress("DEPRECATION")
  private fun archiveInfo(file: File): PackageInfo? {
    val pm = context.packageManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      return pm.getPackageArchiveInfo(file.absolutePath, PackageManager.PackageInfoFlags.of(0))
    }

    return pm.getPackageArchiveInfo(file.absolutePath, 0)
  }

  @Suppress("DEPRECATION")
  private fun codeOf(info: PackageInfo): Long {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
      return info.longVersionCode
    }

    return info.versionCode.toLong()
  }
}
