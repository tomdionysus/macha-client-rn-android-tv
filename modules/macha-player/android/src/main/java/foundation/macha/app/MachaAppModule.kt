package foundation.macha.app

import com.facebook.react.ReactApplication
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Restarts the JavaScript application in place. A release build has no
 * developer menu, and the endpoint registry is built once at startup, so a
 * changed server list needs this to take effect.
 */
class MachaAppModule : Module() {

  override fun definition() = ModuleDefinition {
    Name("MachaApp")

    Function("restart") {
      val activity = appContext.currentActivity
        ?: throw CodedException("ERR_NO_ACTIVITY", "No activity to restart", null)
      val host = (activity.application as? ReactApplication)?.reactHost
        ?: throw CodedException("ERR_NO_REACT_HOST", "The application has no React host", null)
      activity.runOnUiThread { host.reload("Restart requested from Settings") }
    }
  }
}
