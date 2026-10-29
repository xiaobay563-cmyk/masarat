package om.masarat.app;
import android.os.Bundle;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {
 @Override public void onCreate(Bundle savedInstanceState) {
  registerPlugin(DemoFilesPlugin.class);
  super.onCreate(savedInstanceState);
  getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
   @Override public void handleOnBackPressed() {
    if (bridge == null || bridge.getWebView() == null) { moveTaskToBack(true); return; }
    bridge.getWebView().evaluateJavascript("(function(){if(document.querySelector('#overlay .modal')){closeModal();return true;}if(location.hash && location.hash!=='#home'){location.hash='home';return true;}return false;})()", handled -> { if (!"true".equals(handled)) { if (bridge.getWebView().canGoBack()) bridge.getWebView().goBack(); else moveTaskToBack(true); } });
   }
  });
 }
}
