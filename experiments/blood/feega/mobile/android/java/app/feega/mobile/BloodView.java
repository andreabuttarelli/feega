package app.feega.mobile;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Insets;
import android.os.Build;
import android.text.InputType;
import android.view.KeyEvent;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputMethodManager;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;

public final class BloodView extends View {
    static {
        System.loadLibrary("feega");
    }

    private static final int EV_TICK = 1;
    private static final int EV_RESIZE = 2;
    private static final int EV_SCROLL = 6;
    private static final int EV_UP = 5;
    private static final int EV_DOWN = 4;
    private static final int EV_TEXT = 8;
    private static final int EV_BLUR = 12;
    private static final int EV_KEY = 7;
    private static final int REQ_WANTS_FRAME = 1;
    private static final int REQ_WANTS_KEYBOARD = 2;
    private static final int REQ_SNAPSHOT = 4;
    private static final String STATE_FILE = "feega-state.json";

    private long handle;
    private final float density;
    private float originX;
    private float originY;
    private float previousY;
    private boolean dragging;
    private boolean tickScheduled;
    private boolean wantsKeyboard;
    private int composingCodePoints;
    private int bottomInset;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            tickScheduled = false;
            if (handle == 0) {
                return;
            }
            deliver(EV_TICK, 0, 0, 0, null);
        }
    };

    public BloodView(Context context) {
        super(context);
        density = context.getResources().getDisplayMetrics().density;
        setFocusable(true);
        setFocusableInTouchMode(true);
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        if (handle == 0) {
            handle = nativeOpen(readState());
        }
        requestFocus();
        invalidate();
    }

    @Override
    protected void onDetachedFromWindow() {
        if (handle != 0) {
            nativeClose(handle);
            handle = 0;
        }
        super.onDetachedFromWindow();
    }

    @Override
    protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        resize();
    }

    @Override
    public WindowInsets onApplyWindowInsets(WindowInsets insets) {
        int bottom;
        if (Build.VERSION.SDK_INT >= 30) {
            bottom = insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
        } else {
            bottom = insets.getSystemWindowInsetBottom();
        }
        if (bottom != bottomInset) {
            bottomInset = bottom;
            resize();
        }
        return super.onApplyWindowInsets(insets);
    }

    private void resize() {
        if (handle == 0 || getWidth() <= 0 || getHeight() <= 0) {
            return;
        }
        int height = Math.max(1, getHeight() - bottomInset);
        deliver(EV_RESIZE, 0, fixed(getWidth() / density), fixed(height / density), null);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        if (handle != 0) {
            nativeDraw(handle, canvas, density);
        }
    }

    @Override
    public boolean onTouchEvent(MotionEvent event) {
        if (handle == 0) {
            return false;
        }
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            originX = event.getX();
            originY = event.getY();
            previousY = originY;
            dragging = false;
            deliver(EV_DOWN, 0, fixed(originX / density), fixed(originY / density), null);
        } else if (action == MotionEvent.ACTION_MOVE) {
            float x = event.getX();
            float y = event.getY();
            if (!dragging && Math.hypot(x - originX, y - originY) > 7.0f) {
                dragging = true;
                deliver(EV_BLUR, 0, fixed(originX / density), fixed(originY / density), null);
            }
            if (dragging) {
                if (y != previousY) {
                    float delta = y - previousY;
                    previousY = y;
                    deliver(EV_SCROLL, 0, 0, fixed(delta / density), null);
                }
            }
        } else if (action == MotionEvent.ACTION_UP) {
            float y = event.getY();
            if (dragging) {
                if (y != previousY) {
                    deliver(EV_SCROLL, 0, 0, fixed((y - previousY) / density), null);
                }
                dragging = false;
            } else {
                deliver(EV_UP, 0, fixed(event.getX() / density), fixed(y / density), null);
            }
        } else if (action == MotionEvent.ACTION_CANCEL) {
            dragging = false;
            deliver(EV_BLUR, 0, fixed(originX / density), fixed(originY / density), null);
        }
        return true;
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (handle == 0) {
            return super.onKeyDown(keyCode, event);
        }
        if (keyCode == KeyEvent.KEYCODE_DEL) {
            return deliver(EV_KEY, 0, 127, 0, null);
        }
        if (keyCode == KeyEvent.KEYCODE_ENTER || keyCode == KeyEvent.KEYCODE_NUMPAD_ENTER) {
            return deliver(EV_KEY, 0, 13, 0, null);
        }
        if (keyCode == KeyEvent.KEYCODE_TAB) {
            return deliver(EV_KEY, 0, 9, 0, null);
        }
        int ch = event.getUnicodeChar(event.getMetaState());
        if (ch > 0) {
            return deliver(EV_TEXT, 0, 0, ch, null);
        }
        return super.onKeyDown(keyCode, event);
    }

    private boolean deliver(int kind, int mods, int a, int b, byte[] data) {
        int flags = nativeEvent(handle, kind, mods, a, b, System.nanoTime(), data);
        updateKeyboard(flags);
        if ((flags & REQ_SNAPSHOT) != 0) {
            saveState(nativeSnapshot(handle));
        }
        if ((flags & REQ_WANTS_FRAME) != 0 && !tickScheduled) {
            tickScheduled = true;
            postOnAnimation(tick);
        }
        invalidate();
        return true;
    }

    @Override
    public boolean onCheckIsTextEditor() {
        return true;
    }

    @Override
    public InputConnection onCreateInputConnection(EditorInfo outAttrs) {
        outAttrs.inputType = InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS;
        outAttrs.imeOptions = EditorInfo.IME_ACTION_DONE | EditorInfo.IME_FLAG_NO_EXTRACT_UI;
        return new BaseInputConnection(this, false) {
            @Override
            public boolean commitText(CharSequence text, int newCursorPosition) {
                removeComposing();
                if (text != null) {
                    sendText(text.toString());
                }
                return true;
            }

            @Override
            public boolean setComposingText(CharSequence text, int newCursorPosition) {
                removeComposing();
                if (text != null) {
                    String value = text.toString();
                    sendText(value);
                    composingCodePoints = value.codePointCount(0, value.length());
                }
                return true;
            }

            @Override
            public boolean finishComposingText() {
                composingCodePoints = 0;
                return true;
            }

            @Override
            public boolean deleteSurroundingText(int beforeLength, int afterLength) {
                composingCodePoints = 0;
                for (int i = 0; i < beforeLength; i++) {
                    deliver(EV_KEY, 0, 127, 0, null);
                }
                for (int i = 0; i < afterLength; i++) {
                    deliver(EV_KEY, 0, 0xF728, 0, null);
                }
                return true;
            }

            @Override
            public boolean performEditorAction(int actionCode) {
                deliver(EV_KEY, 0, 13, 0, null);
                return true;
            }
        };
    }

    private void removeComposing() {
        for (int i = 0; i < composingCodePoints; i++) {
            deliver(EV_KEY, 0, 127, 0, null);
        }
        composingCodePoints = 0;
    }

    private void sendText(String text) {
        int i = 0;
        while (i < text.length()) {
            int cp = text.codePointAt(i);
            deliver(EV_TEXT, 0, 0, cp, null);
            i += Character.charCount(cp);
        }
    }

    private void updateKeyboard(int flags) {
        boolean want = (flags & REQ_WANTS_KEYBOARD) != 0;
        if (want == wantsKeyboard) {
            return;
        }
        wantsKeyboard = want;
        InputMethodManager imm = (InputMethodManager) getContext().getSystemService(Context.INPUT_METHOD_SERVICE);
        if (imm == null) {
            return;
        }
        if (want) {
            post(new Runnable() {
                @Override
                public void run() {
                    imm.showSoftInput(BloodView.this, 0);
                }
            });
        } else {
            imm.hideSoftInputFromWindow(getWindowToken(), 0);
        }
    }

    private static int fixed(float points) {
        return Math.round(points * 16.0f);
    }

    private byte[] readState() {
        File file = new File(getContext().getFilesDir(), STATE_FILE);
        if (!file.isFile()) {
            return null;
        }
        try (FileInputStream in = new FileInputStream(file)) {
            byte[] data = new byte[(int) file.length()];
            int off = 0;
            while (off < data.length) {
                int n = in.read(data, off, data.length - off);
                if (n < 0) {
                    break;
                }
                off += n;
            }
            return off == data.length ? data : null;
        } catch (Exception ignored) {
            return null;
        }
    }

    private void saveState(byte[] data) {
        if (data == null) {
            return;
        }
        try (FileOutputStream out = new FileOutputStream(new File(getContext().getFilesDir(), STATE_FILE))) {
            out.write(data);
        } catch (Exception ignored) {
        }
    }

    private static native long nativeOpen(byte[] data);

    private static native void nativeClose(long handle);

    private static native int nativeEvent(long handle, int kind, int mods, int a, int b, long now, byte[] data);

    private static native byte[] nativeSnapshot(long handle);

    private static native void nativeDraw(long handle, Canvas canvas, float density);
}
