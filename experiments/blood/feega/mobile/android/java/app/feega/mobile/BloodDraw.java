package app.feega.mobile;

import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Build;
import android.text.Layout;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.TextUtils;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

final class BloodDraw {
    private static final int CMD_QUAD = 1;
    private static final int CMD_TRI = 2;
    private static final int CMD_STROKE = 3;
    private static final int CMD_TEXT = 4;
    private static final int FACE_REGULAR = 0;
    private static final int FACE_MEDIUM = 1;
    private static final int FACE_SEMIBOLD = 2;
    private static final int FACE_BOLD = 3;
    private static final int FACE_MONO = 4;
    private static final int FACE_LIGHT = 5;
    private static final int FACE_TABULAR_MONO = 6;
    private static final int RUN_TRIM_CAP = 4;
    private static final int RUN_WRAP_RATIO = 22;
    private static final float RADIUS_EPS = 0.01f;
    private static final Map<Long, TextPaint> PAINTS = new HashMap<>();
    private static final Paint SHAPE = new Paint(Paint.ANTI_ALIAS_FLAG);
    private static final RectF RECT = new RectF();
    private static final Path PATH = new Path();
    private static final float[] RADII = new float[8];

    private BloodDraw() {
    }

    private static TextPaint paintFor(int face, float size) {
        long key = ((long) (face & 0xFF) << 32) | (Float.floatToIntBits(size) & 0xFFFFFFFFL);
        TextPaint paint = PAINTS.get(key);
        if (paint == null) {
            paint = new TextPaint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
            paint.setTextSize(size);
            paint.setTypeface(typeface(face));
            paint.setSubpixelText(true);
            PAINTS.put(key, paint);
        }
        return paint;
    }

    private static Typeface typeface(int face) {
        if (face == FACE_MONO || face == FACE_TABULAR_MONO) {
            return Typeface.MONOSPACE;
        }
        String family = "sans-serif";
        int weight = 400;
        if (face == FACE_MEDIUM) {
            family = "sans-serif-medium";
            weight = 500;
        } else if (face == FACE_SEMIBOLD) {
            weight = 600;
        } else if (face == FACE_BOLD) {
            weight = 700;
        } else if (face == FACE_LIGHT) {
            family = "sans-serif-light";
            weight = 300;
        }
        if (Build.VERSION.SDK_INT >= 28) {
            return Typeface.create(Typeface.create(family, Typeface.NORMAL), weight, false);
        }
        int style = weight >= 600 ? Typeface.BOLD : Typeface.NORMAL;
        return Typeface.create(family, style);
    }

    static float measureText(String text, float size, int face, String family) {
        TextPaint paint = paintFor(face, size);
        if (family != null && !family.isEmpty()) {
            TextPaint custom = new TextPaint(paint);
            custom.setTypeface(Typeface.create(family, face == FACE_BOLD || face == FACE_SEMIBOLD ? Typeface.BOLD : Typeface.NORMAL));
            return custom.measureText(text);
        }
        return paint.measureText(text);
    }

    static float[] fontMetrics(float size, int face) {
        TextPaint paint = paintFor(face, size);
        Paint.FontMetrics metrics = paint.getFontMetrics();
        float ascent = -metrics.ascent;
        float descent = metrics.descent;
        float leading = metrics.leading;
        Rect bounds = new Rect();
        paint.getTextBounds("H", 0, 1, bounds);
        float cap = -bounds.top;
        if (!(cap > 0.0f)) {
            cap = paint.getTextSize() * 0.72f;
        }
        return new float[] {ascent, descent, leading, cap};
    }

    static void render(Canvas canvas, ByteBuffer data, float density) {
        canvas.drawColor(0xFF0E0E0E);
        canvas.save();
        canvas.scale(density, density);
        data.order(ByteOrder.LITTLE_ENDIAN);
        while (data.remaining() >= 4) {
            int op = data.getInt();
            if (op == CMD_QUAD) {
                drawQuad(canvas, data);
            } else if (op == CMD_TRI) {
                drawTri(canvas, data);
            } else if (op == CMD_STROKE) {
                drawStroke(canvas, data);
            } else if (op == CMD_TEXT) {
                drawText(canvas, data);
            } else {
                break;
            }
        }
        canvas.restore();
    }

    private static float[] readClip(ByteBuffer data) {
        boolean has = data.getInt() != 0;
        float x = data.getFloat();
        float y = data.getFloat();
        float w = data.getFloat();
        float h = data.getFloat();
        float r0 = data.getFloat();
        float r1 = data.getFloat();
        float r2 = data.getFloat();
        float r3 = data.getFloat();
        if (!has) {
            return null;
        }
        return new float[] {x, y, w, h, r0, r1, r2, r3};
    }

    private static void beginClip(Canvas canvas, float[] clip) {
        if (clip == null) {
            return;
        }
        canvas.save();
        float x = clip[0];
        float y = clip[1];
        float w = clip[2];
        float h = clip[3];
        float r0 = clip[4];
        float r1 = clip[5];
        float r2 = clip[6];
        float r3 = clip[7];
        if (Math.max(Math.max(r0, r1), Math.max(r2, r3)) <= RADIUS_EPS) {
            canvas.clipRect(x, y, x + w, y + h);
            return;
        }
        Path clipPath = new Path();
        RECT.set(x, y, x + w, y + h);
        RADII[0] = r0;
        RADII[1] = r0;
        RADII[2] = r1;
        RADII[3] = r1;
        RADII[4] = r2;
        RADII[5] = r2;
        RADII[6] = r3;
        RADII[7] = r3;
        clipPath.addRoundRect(RECT, RADII, Path.Direction.CW);
        canvas.clipPath(clipPath);
    }

    private static void endClip(Canvas canvas, float[] clip) {
        if (clip != null) {
            canvas.restore();
        }
    }

    private static Path roundedPath(float x, float y, float w, float h, float rtl, float rtr, float rbr, float rbl) {
        PATH.reset();
        RECT.set(x, y, x + w, y + h);
        if (Math.max(Math.max(rtl, rtr), Math.max(rbr, rbl)) <= RADIUS_EPS) {
            PATH.addRect(RECT, Path.Direction.CW);
            return PATH;
        }
        RADII[0] = rtl;
        RADII[1] = rtl;
        RADII[2] = rtr;
        RADII[3] = rtr;
        RADII[4] = rbr;
        RADII[5] = rbr;
        RADII[6] = rbl;
        RADII[7] = rbl;
        PATH.addRoundRect(RECT, RADII, Path.Direction.CW);
        return PATH;
    }

    private static void drawQuad(Canvas canvas, ByteBuffer data) {
        float x = data.getFloat();
        float y = data.getFloat();
        float w = data.getFloat();
        float h = data.getFloat();
        float rtl = data.getFloat();
        float rtr = data.getFloat();
        float rbr = data.getFloat();
        float rbl = data.getFloat();
        int fill = data.getInt();
        int kind = data.getInt();
        int border = data.getInt();
        float borderW = data.getFloat();
        int second = data.getInt();
        float shadowX = data.getFloat();
        float shadowY = data.getFloat();
        float shadowW = data.getFloat();
        float[] clip = readClip(data);
        if (w <= 0.0f || h <= 0.0f || kind == 1) {
            return;
        }
        beginClip(canvas, clip);
        if (kind == 4) {
            drawGlow(canvas, x, y, w, h, fill, shadowX);
        } else if (kind == 5) {
            drawGradient(canvas, x, y, w, h, rtl, rtr, rbr, rbl, fill, second, shadowX, borderW, border);
        } else {
            Path path = roundedPath(x, y, w, h, rtl, rtr, rbr, rbl);
            if ((fill >>> 24) != 0) {
                SHAPE.reset();
                SHAPE.setStyle(Paint.Style.FILL);
                SHAPE.setColor(fill);
                if (kind == 0 && shadowX > 0.01f && (shadowW > 0.001f)) {
                    SHAPE.setShadowLayer(Math.max(shadowX, 0.5f), 0.0f, shadowY, (Math.round(shadowW * 255.0f) << 24));
                }
                canvas.drawPath(path, SHAPE);
            }
            if (borderW > 0.01f && (border >>> 24) != 0) {
                SHAPE.reset();
                SHAPE.setStyle(Paint.Style.STROKE);
                SHAPE.setStrokeWidth(borderW);
                SHAPE.setColor(border);
                canvas.drawPath(path, SHAPE);
            }
        }
        endClip(canvas, clip);
    }

    private static void drawGlow(Canvas canvas, float x, float y, float w, float h, int fill, float sigma) {
        if ((fill >>> 24) == 0 || w <= 0.0f || h <= 0.0f) {
            return;
        }
        float cx = x + w * 0.5f;
        float cy = y + h * 0.5f;
        float rx = w * 0.5f;
        float ry = h * 0.5f;
        float s = sigma > 0.01f ? sigma : 0.45f;
        int transparent = fill & 0x00FFFFFF;
        canvas.save();
        canvas.translate(cx, cy);
        canvas.scale(1.0f, ry / Math.max(rx, 1e-4f));
        RadialGradient gradient = new RadialGradient(0.0f, 0.0f, rx, fill, transparent, Shader.TileMode.CLAMP);
        SHAPE.reset();
        SHAPE.setStyle(Paint.Style.FILL);
        SHAPE.setShader(gradient);
        canvas.drawCircle(0.0f, 0.0f, rx, SHAPE);
        SHAPE.setShader(null);
        canvas.restore();
    }

    private static void drawGradient(Canvas canvas, float x, float y, float w, float h, float rtl, float rtr, float rbr, float rbl, int fill, int second, float vertical, float borderW, int border) {
        Path path = roundedPath(x, y, w, h, rtl, rtr, rbr, rbl);
        SHAPE.reset();
        SHAPE.setStyle(Paint.Style.FILL);
        if (vertical > 0.5f) {
            SHAPE.setShader(new LinearGradient(x, y, x, y + h, fill, second, Shader.TileMode.CLAMP));
        } else {
            SHAPE.setShader(new LinearGradient(x, y, x + w, y, fill, second, Shader.TileMode.CLAMP));
        }
        canvas.drawPath(path, SHAPE);
        SHAPE.setShader(null);
        if (borderW > 0.01f && (border >>> 24) != 0) {
            SHAPE.reset();
            SHAPE.setStyle(Paint.Style.STROKE);
            SHAPE.setStrokeWidth(borderW);
            SHAPE.setColor(border);
            canvas.drawPath(path, SHAPE);
        }
    }

    private static void drawTri(Canvas canvas, ByteBuffer data) {
        float ax = data.getFloat();
        float ay = data.getFloat();
        float bx = data.getFloat();
        float by = data.getFloat();
        float cx = data.getFloat();
        float cy = data.getFloat();
        int ink = data.getInt();
        float[] clip = readClip(data);
        if ((ink >>> 24) == 0) {
            return;
        }
        beginClip(canvas, clip);
        PATH.reset();
        PATH.moveTo(ax, ay);
        PATH.lineTo(bx, by);
        PATH.lineTo(cx, cy);
        PATH.close();
        SHAPE.reset();
        SHAPE.setStyle(Paint.Style.FILL);
        SHAPE.setColor(ink);
        canvas.drawPath(PATH, SHAPE);
        endClip(canvas, clip);
    }

    private static void drawStroke(Canvas canvas, ByteBuffer data) {
        float c0 = data.getFloat();
        float c1 = data.getFloat();
        float c2 = data.getFloat();
        float c3 = data.getFloat();
        float e0 = data.getFloat();
        float e1 = data.getFloat();
        float e2 = data.getFloat();
        float e3 = data.getFloat();
        float s0 = data.getFloat();
        float s1 = data.getFloat();
        float period = data.getFloat();
        int duty = data.getInt();
        int capRound = data.getInt();
        int dashed = data.getInt();
        int kind = data.getInt();
        int ink = data.getInt();
        float[] clip = readClip(data);
        if ((ink >>> 24) == 0 || e2 <= 0.0f) {
            return;
        }
        beginClip(canvas, clip);
        PATH.reset();
        if (kind == 2) {
            float cx = c0;
            float cy = c1;
            float a0 = c2;
            float a1 = c3;
            float radius = e0;
            float start = a0 + (a1 - a0) * s0;
            float sweep = (a1 - a0) * (s1 - s0);
            RECT.set(cx - radius, cy - radius, cx + radius, cy + radius);
            PATH.addArc(RECT, (float) Math.toDegrees(start), (float) Math.toDegrees(sweep));
        } else {
            PATH.moveTo(c0, c1);
            if (kind == 1) {
                PATH.quadTo(c2, c3, e0, e1);
            } else {
                PATH.lineTo(e0, e1);
            }
        }
        SHAPE.reset();
        SHAPE.setStyle(Paint.Style.STROKE);
        SHAPE.setStrokeWidth(e2 * 2.0f);
        SHAPE.setStrokeCap(capRound != 0 ? Paint.Cap.ROUND : Paint.Cap.BUTT);
        SHAPE.setStrokeJoin(Paint.Join.ROUND);
        SHAPE.setColor(ink);
        if (dashed != 0 && period > 0.01f) {
            float frac = Math.max(0.05f, Math.min(0.95f, duty / 255.0f));
            float on = period * frac;
            float off = period - on;
            SHAPE.setPathEffect(new android.graphics.DashPathEffect(new float[] {on, off}, 0.0f));
        }
        canvas.drawPath(PATH, SHAPE);
        endClip(canvas, clip);
    }

    private static void drawText(Canvas canvas, ByteBuffer data) {
        float x = data.getFloat();
        float y = data.getFloat();
        float w = data.getFloat();
        float h = data.getFloat();
        int sizeMilli = data.getInt();
        int face = data.getInt();
        int align = data.getInt();
        int argb = data.getInt();
        int len = data.getInt();
        byte[] bytes = new byte[len];
        data.get(bytes);
        float[] clip = readClip(data);
        if (sizeMilli <= 0 || len == 0 || (argb >>> 24) == 0 || w <= 1.0f || h <= 1.0f) {
            return;
        }
        String text = new String(bytes, StandardCharsets.UTF_8);
        float size = sizeMilli / 16.0f;
        TextPaint paint = paintFor(face, size);
        paint.setColor(argb);
        int al = align & 3;
        boolean trimCap = (align & RUN_TRIM_CAP) != 0;
        beginClip(canvas, clip);
        if (!trimCap && h > size * (RUN_WRAP_RATIO / 10.0f)) {
            drawWrapped(canvas, text, paint, x, y, w, h, al);
        } else {
            float tw = paint.measureText(text);
            if (tw > w + 1.0f && w > 20.0f) {
                CharSequence cut = TextUtils.ellipsize(text, paint, w, TextUtils.TruncateAt.END);
                text = cut.toString();
                tw = paint.measureText(text);
            }
            float ox = x;
            if (al == 1 && tw < w) {
                ox += (w - tw) * 0.5f;
            } else if (al == 2 && tw < w) {
                ox += (w - tw);
            }
            float[] metrics = fontMetrics(size, face);
            float ascent = metrics[0];
            float descent = metrics[1];
            float cap = metrics[3];
            float by = (trimCap && cap > 0.0f)
                ? y + (h + cap) * 0.5f
                : y + (h + ascent - descent) * 0.5f;
            canvas.drawText(text, ox, by, paint);
        }
        endClip(canvas, clip);
    }

    private static void drawWrapped(Canvas canvas, String text, TextPaint paint, float x, float y, float w, float h, int align) {
        int width = Math.max(1, (int) Math.ceil(w));
        Layout.Alignment alignment = align == 1
            ? Layout.Alignment.ALIGN_CENTER
            : (align == 2 ? Layout.Alignment.ALIGN_OPPOSITE : Layout.Alignment.ALIGN_NORMAL);
        StaticLayout layout = StaticLayout.Builder.obtain(text, 0, text.length(), paint, width)
            .setAlignment(alignment)
            .setIncludePad(false)
            .setLineSpacing(0.0f, 1.0f)
            .build();
        canvas.save();
        canvas.translate(x, y);
        canvas.clipRect(0.0f, 0.0f, w, h);
        layout.draw(canvas);
        canvas.restore();
    }
}
