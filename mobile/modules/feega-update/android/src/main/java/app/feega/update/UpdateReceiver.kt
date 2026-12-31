package app.feega.update

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import android.util.Log

class UpdateReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val status = intent.getIntExtra(
      PackageInstaller.EXTRA_STATUS,
      PackageInstaller.STATUS_FAILURE
    )
    val fallbackSession = intent.getIntExtra(
      ApkInstaller.EXTRA_SESSION_ID,
      ApkInstaller.NO_SESSION_ID
    )
    val sessionId = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, fallbackSession)

    if (status == PackageInstaller.STATUS_SUCCESS) {
      return
    }

    if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
      handleUserAction(context, intent, sessionId)
      return
    }

    val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)
    Log.e(ApkInstaller.TAG, "Install failed status=$status message=$message")
    ApkInstaller.abandon(context, sessionId)
  }

  private fun handleUserAction(context: Context, intent: Intent, sessionId: Int) {
    val installer = ApkInstaller(context)
    if (!installer.inForeground()) {
      Log.i(ApkInstaller.TAG, "Abandoning pending user action while in background")
      ApkInstaller.abandon(context, sessionId)
      return
    }

    val confirm = confirmIntent(intent)
    if (confirm == null) {
      Log.e(ApkInstaller.TAG, "Missing confirmation intent for session $sessionId")
      ApkInstaller.abandon(context, sessionId)
      return
    }

    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    context.startActivity(confirm)
  }

  @Suppress("DEPRECATION")
  private fun confirmIntent(intent: Intent): Intent? {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      return intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
    }

    return intent.getParcelableExtra(Intent.EXTRA_INTENT)
  }
}
