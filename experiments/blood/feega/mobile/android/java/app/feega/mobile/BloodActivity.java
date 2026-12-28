package app.feega.mobile;

import android.app.Activity;
import android.os.Bundle;

public final class BloodActivity extends Activity {
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        setContentView(new BloodView(this));
    }
}
