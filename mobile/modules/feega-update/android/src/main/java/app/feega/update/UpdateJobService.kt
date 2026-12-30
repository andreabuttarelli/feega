package app.feega.update

import android.app.job.JobParameters
import android.app.job.JobService
import android.util.Log

class UpdateJobService : JobService() {
  override fun onStartJob(params: JobParameters): Boolean {
    val versionCode = params.extras.getLong(ApkInstaller.EXTRA_VERSION_CODE, -1L)
    if (versionCode <= 0L) {
      return false
    }

    val installer = ApkInstaller(this)
    if (installer.inForeground()) {
      Log.i(ApkInstaller.TAG, "Waiting, Feega is in use")
      return false
    }

    if (!installer.mayInstall()) {
      return false
    }

    Thread {
      try {
        installer.install(versionCode)
      } catch (err: Exception) {
        Log.e(ApkInstaller.TAG, "Background install failed", err)
      } finally {
        jobFinished(params, false)
      }
    }.start()

    return true
  }

  override fun onStopJob(params: JobParameters): Boolean {
    return false
  }
}
