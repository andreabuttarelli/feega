#include <stdbool.h>
#include <stddef.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <time.h>

#include "ui_host_abi.h"
#include "ui_clips.h"

#if defined(__ANDROID__)
#define FE_ANDROID 1
#include <jni.h>
#else
#define FE_ANDROID 0
#endif

#if FE_ANDROID

#define CMD_QUAD 1u
#define CMD_TRI 2u
#define CMD_STROKE 3u
#define CMD_TEXT 4u
#define RUN_OVERLAY 0x80u

extern uint64_t blood_android_open(const uint8_t *data, uint64_t len);
extern bool blood_android_close(uint64_t handle);
extern uint32_t blood_android_event(uint64_t handle, uint32_t kind, uint32_t mods, int32_t a, int32_t b, uint64_t now, bool reduced, const uint8_t *data, uint64_t len);
extern uint64_t blood_android_snapshot(uint64_t handle, uint8_t *out, uint64_t len);

typedef struct {
    QuadInst *quads;
    TriInst *tris;
    IconRun *icons;
    TextRun *runs;
    uint8_t *text;
    StrokeInst *strokes;
    ImageInst *images;
    ClipRect *clips;
    uint32_t qn, qcap;
    uint32_t tn, tcap;
    uint32_t in, icap;
    uint32_t rn, rcap;
    uint32_t xn, xcap;
    uint32_t sn, scap;
    uint32_t mn, mcap;
    uint32_t cn, ccap;
    uint64_t flags;
} Frame;

static Frame g_frame;
static bool g_editor_active;

typedef struct {
    uint8_t *data;
    size_t len;
    size_t cap;
} CmdBuf;

static CmdBuf g_cmd;

typedef struct {
    bool has;
    float x, y, w, h;
    float r0, r1, r2, r3;
} ClipInfo;

static bool ensure_buf(void **ptr, uint32_t *cap, uint32_t need, size_t elem) {
    if (need <= *cap) return true;
    uint32_t next = *cap ? *cap : 64u;
    while (next < need) {
        if (next > 0x7FFFFFFFu) return false;
        next *= 2u;
    }
    void *grown = realloc(*ptr, (size_t)next * elem);
    if (!grown) return false;
    *ptr = grown;
    *cap = next;
    return true;
}

static void copy_items(void **dst, uint32_t *cap, uint32_t *len, const void *src, uint64_t count, size_t elem) {
    if (!src || count == 0u || count > 0xFFFFFFFFu || !ensure_buf(dst, cap, (uint32_t)count, elem)) {
        *len = 0u;
        return;
    }
    memcpy(*dst, src, (size_t)count * elem);
    *len = (uint32_t)count;
}

static bool cmd_room(size_t extra) {
    if (g_cmd.len + extra <= g_cmd.cap) return true;
    size_t next = g_cmd.cap ? g_cmd.cap : 4096u;
    while (next < g_cmd.len + extra) next *= 2u;
    uint8_t *grown = realloc(g_cmd.data, next);
    if (!grown) return false;
    g_cmd.data = grown;
    g_cmd.cap = next;
    return true;
}

static void cmd_u32(uint32_t value) {
    if (!cmd_room(4u)) return;
    memcpy(g_cmd.data + g_cmd.len, &value, 4u);
    g_cmd.len += 4u;
}

static void cmd_f32(float value) {
    if (!cmd_room(4u)) return;
    memcpy(g_cmd.data + g_cmd.len, &value, 4u);
    g_cmd.len += 4u;
}

static void cmd_bytes(const void *src, size_t count) {
    if (!src || count == 0u || !cmd_room(count)) return;
    memcpy(g_cmd.data + g_cmd.len, src, count);
    g_cmd.len += count;
}

static float srgb_encode(float value) {
    if (!(value > 0.0f)) return 0.0f;
    if (value > 1.0f) value = 1.0f;
    if (value <= 0.0031308f) return value * 12.92f;
    return 1.055f * powf(value, 1.0f / 2.4f) - 0.055f;
}

static uint32_t premul_argb(blood_f16x4 color) {
    float alpha = (float)color[3];
    if (!(alpha > 0.001f)) return 0u;
    float r = (float)color[0] / alpha;
    float g = (float)color[1] / alpha;
    float b = (float)color[2] / alpha;
    uint32_t a8 = (uint32_t)lroundf((alpha > 1.0f ? 1.0f : alpha) * 255.0f);
    uint32_t r8 = (uint32_t)lroundf(srgb_encode(r) * 255.0f);
    uint32_t g8 = (uint32_t)lroundf(srgb_encode(g) * 255.0f);
    uint32_t b8 = (uint32_t)lroundf(srgb_encode(b) * 255.0f);
    if (a8 == 0u) return 0u;
    return (a8 << 24) | (r8 << 16) | (g8 << 8) | b8;
}

static uint32_t rgba_argb(const uint8_t rgba[4]) {
    return ((uint32_t)rgba[3] << 24) | ((uint32_t)rgba[0] << 16) | ((uint32_t)rgba[1] << 8) | (uint32_t)rgba[2];
}

static void clip_clear(ClipInfo *clip) {
    memset(clip, 0, sizeof(*clip));
}

static bool clip_from_rect(const float rect[4], ClipInfo *clip) {
    float x = rect[0];
    float y = rect[1];
    float w = rect[2];
    float h = rect[3];
    if (x == 0.0f && y == 0.0f && w == 0.0f && h == 0.0f) {
        clip_clear(clip);
        return true;
    }
    if (!isfinite(x) || !isfinite(y) || !isfinite(w) || !isfinite(h) || !(w > 0.0f) || !(h > 0.0f)) return false;
    clip_clear(clip);
    clip->has = true;
    clip->x = x;
    clip->y = y;
    clip->w = w;
    clip->h = h;
    return true;
}

static bool clip_from_index(uint32_t index, uint32_t frame_clips, ClipInfo *clip) {
    if (index == UI_NO_CLIP) {
        clip_clear(clip);
        return true;
    }
    if (index >= frame_clips || index >= UI_CLIP_CAP || !g_frame.clips) return false;
    ClipRect rect = g_frame.clips[index];
    float x = rect.rect[0];
    float y = rect.rect[1];
    float w = rect.rect[2];
    float h = rect.rect[3];
    if (x == 0.0f && y == 0.0f && w == 0.0f && h == 0.0f) {
        clip_clear(clip);
        return true;
    }
    if (!isfinite(x) || !isfinite(y) || !isfinite(w) || !isfinite(h) || !(w > 0.0f) || !(h > 0.0f)) return false;
    clip_clear(clip);
    clip->has = true;
    clip->x = x;
    clip->y = y;
    clip->w = w;
    clip->h = h;
    clip->r0 = rect.radii[0];
    clip->r1 = rect.radii[1];
    clip->r2 = rect.radii[2];
    clip->r3 = rect.radii[3];
    return true;
}

static void emit_clip(const ClipInfo *clip) {
    cmd_u32(clip->has ? 1u : 0u);
    cmd_f32(clip->x);
    cmd_f32(clip->y);
    cmd_f32(clip->w);
    cmd_f32(clip->h);
    cmd_f32(clip->r0);
    cmd_f32(clip->r1);
    cmd_f32(clip->r2);
    cmd_f32(clip->r3);
}

static void emit_quad(const QuadInst *quad, uint32_t frame_clips) {
    if (!inst_clip_ok(quad->flags, frame_clips)) return;
    if (!(quad->rect[2] > 0.0f && quad->rect[3] > 0.0f)) return;
    ClipInfo clip;
    if ((quad->flags & UI_FLAG_CLIP_INDEX) != 0u) {
        if (!clip_from_index(quad->flags >> 16u, frame_clips, &clip)) return;
    } else {
        float rect[4] = {quad->clip[0], quad->clip[1], quad->clip[2], quad->clip[3]};
        if (!clip_from_rect(rect, &clip)) return;
    }
    int border = premul_argb(quad->second_ink);
    cmd_u32(CMD_QUAD);
    cmd_f32(quad->rect[0]);
    cmd_f32(quad->rect[1]);
    cmd_f32(quad->rect[2]);
    cmd_f32(quad->rect[3]);
    cmd_f32((float)quad->radii[0]);
    cmd_f32((float)quad->radii[1]);
    cmd_f32((float)quad->radii[2]);
    cmd_f32((float)quad->radii[3]);
    cmd_u32(premul_argb(quad->fill));
    cmd_u32(quad->kind);
    cmd_u32((uint32_t)border);
    cmd_f32((float)quad->border[0]);
    cmd_u32((uint32_t)border);
    cmd_f32((float)quad->shadow[0]);
    cmd_f32((float)quad->shadow[1]);
    cmd_f32((float)quad->shadow[3]);
    emit_clip(&clip);
}

static void emit_tri(const TriInst *tri, uint32_t frame_clips) {
    if (!clip_ok(tri->meta[0], frame_clips)) return;
    ClipInfo clip;
    if (!clip_from_index(tri->meta[0], frame_clips, &clip)) return;
    cmd_u32(CMD_TRI);
    cmd_f32(tri->a[0]);
    cmd_f32(tri->a[1]);
    cmd_f32(tri->b[0]);
    cmd_f32(tri->b[1]);
    cmd_f32(tri->c[0]);
    cmd_f32(tri->c[1]);
    cmd_u32(premul_argb(tri->ink_a));
    emit_clip(&clip);
}

static void emit_stroke(const StrokeInst *stroke, uint32_t frame_clips) {
    if (!clip_ok(stroke->meta[0], frame_clips)) return;
    ClipInfo clip;
    if (!clip_from_index(stroke->meta[0], frame_clips, &clip)) return;
    cmd_u32(CMD_STROKE);
    cmd_f32(stroke->ctrl[0]);
    cmd_f32(stroke->ctrl[1]);
    cmd_f32(stroke->ctrl[2]);
    cmd_f32(stroke->ctrl[3]);
    cmd_f32(stroke->end_w[0]);
    cmd_f32(stroke->end_w[1]);
    cmd_f32(stroke->end_w[2]);
    cmd_f32(stroke->end_w[3]);
    cmd_f32((float)stroke->arc[0]);
    cmd_f32((float)stroke->arc[1]);
    cmd_f32((float)stroke->arc[3]);
    cmd_u32(stroke->meta[1]);
    cmd_u32((stroke->meta[2] & 1u) != 0u ? 1u : 0u);
    cmd_u32((stroke->meta[2] & 16u) != 0u ? 1u : 0u);
    cmd_u32(stroke->meta[3]);
    cmd_u32(premul_argb(stroke->ink));
    emit_clip(&clip);
}

static void emit_text(const TextRun *run) {
    if (run->size_milli == 0u || run->byte_len == 0u || run->rgba[3] == 0u) return;
    if ((uint64_t)run->byte_off + (uint64_t)run->byte_len > g_frame.xn) return;
    float shift_x = isfinite(run->shift[0]) ? run->shift[0] : 0.0f;
    float shift_y = isfinite(run->shift[1]) ? run->shift[1] : 0.0f;
    float x = run->rect[0] + shift_x;
    float y = run->rect[1] + shift_y;
    float w = run->rect[2];
    float h = run->rect[3];
    if (!isfinite(x) || !isfinite(y) || !isfinite(w) || !isfinite(h) || !(w > 1.0f) || !(h > 1.0f)) return;
    ClipInfo clip;
    if ((run->align & UI_RUN_CLIP_INDEX) != 0u) {
        uint32_t raw = 0u;
        float lane = run->clip[0];
        memcpy(&raw, &lane, 4u);
        bool banded = (run->align & UI_RUN_BANDED) != 0u;
        if (banded && raw == UI_NO_CLIP) {
            clip_clear(&clip);
        } else if (!clip_from_index(raw, g_frame.cn, &clip)) {
            return;
        }
    } else {
        float rect[4] = {run->clip[0], run->clip[1], run->clip[2], run->clip[3]};
        if (!clip_from_rect(rect, &clip)) return;
    }
    cmd_u32(CMD_TEXT);
    cmd_f32(x);
    cmd_f32(y);
    cmd_f32(w);
    cmd_f32(h);
    cmd_u32((uint32_t)run->size_milli);
    cmd_u32((uint32_t)run->face);
    cmd_u32((uint32_t)run->align);
    cmd_u32(rgba_argb(run->rgba));
    cmd_u32(run->byte_len);
    cmd_bytes(g_frame.text + run->byte_off, run->byte_len);
    emit_clip(&clip);
}

static void emit_layer(const uint32_t mask[8], uint32_t frame_clips, bool overlay) {
    for (uint32_t band = ui_band_mask_next(mask, 0u); band <= UI_MAX_DRAW_BAND; band = ui_band_mask_next(mask, band + 1u)) {
        for (uint32_t i = 0; i < g_frame.qn; i++) {
            const QuadInst *quad = &g_frame.quads[i];
            if (((quad->flags & UI_FLAG_OVERLAY) != 0u) != overlay) continue;
            if (ui_draw_band(quad->flags) != band) continue;
            emit_quad(quad, frame_clips);
        }
        for (uint32_t i = 0; i < g_frame.tn; i++) {
            const TriInst *tri = &g_frame.tris[i];
            if (((tri->meta[1] & UI_FLAG_OVERLAY) != 0u) != overlay) continue;
            if (ui_tri_band(tri) != band) continue;
            emit_tri(tri, frame_clips);
        }
        for (uint32_t i = 0; i < g_frame.sn; i++) {
            const StrokeInst *stroke = &g_frame.strokes[i];
            if (((stroke->meta[2] & UI_STROKE_OVERLAY) != 0u) != overlay) continue;
            if (ui_stroke_band(stroke) != band) continue;
            emit_stroke(stroke, frame_clips);
        }
        for (uint32_t i = 0; i < g_frame.rn; i++) {
            const TextRun *run = &g_frame.runs[i];
            if (((run->align & RUN_OVERLAY) != 0u) != overlay) continue;
            if (ui_run_band(run) != band) continue;
            emit_text(run);
        }
    }
}

static void build_commands(void) {
    g_cmd.len = 0;
    uint32_t base_mask[8] = {0u};
    uint32_t overlay_mask[8] = {0u};
    uint32_t frame_clips = g_frame.cn;
    for (uint32_t i = 0; i < g_frame.qn; i++) {
        const QuadInst *quad = &g_frame.quads[i];
        ui_band_mask_set(((quad->flags & UI_FLAG_OVERLAY) != 0u) ? overlay_mask : base_mask, ui_draw_band(quad->flags));
    }
    for (uint32_t i = 0; i < g_frame.tn; i++) {
        const TriInst *tri = &g_frame.tris[i];
        ui_band_mask_set(((tri->meta[1] & UI_FLAG_OVERLAY) != 0u) ? overlay_mask : base_mask, ui_tri_band(tri));
    }
    for (uint32_t i = 0; i < g_frame.sn; i++) {
        const StrokeInst *stroke = &g_frame.strokes[i];
        ui_band_mask_set(((stroke->meta[2] & UI_STROKE_OVERLAY) != 0u) ? overlay_mask : base_mask, ui_stroke_band(stroke));
    }
    for (uint32_t i = 0; i < g_frame.rn; i++) {
        const TextRun *run = &g_frame.runs[i];
        ui_band_mask_set(((run->align & RUN_OVERLAY) != 0u) ? overlay_mask : base_mask, ui_run_band(run));
    }
    (void)frame_clips;
    emit_layer(base_mask, g_frame.cn, false);
    emit_layer(overlay_mask, g_frame.cn, true);
    if (g_cmd.len == 0u) {
        cmd_u32(0u);
    }
}

#if FE_ANDROID

static JavaVM *g_vm;
static jclass g_draw_class;
static jmethodID g_mid_measure;
static jmethodID g_mid_metrics;
static jmethodID g_mid_render;

static JNIEnv *env_get(void) {
    if (!g_vm) return NULL;
    JNIEnv *env = NULL;
    if ((*g_vm)->GetEnv(g_vm, (void **)&env, JNI_VERSION_1_6) != JNI_OK) return NULL;
    return env;
}

static bool ensure_draw(JNIEnv *env) {
    if (g_draw_class) return true;
    jclass local = (*env)->FindClass(env, "app/feega/mobile/BloodDraw");
    if (!local) {
        (*env)->ExceptionClear(env);
        return false;
    }
    g_draw_class = (jclass)(*env)->NewGlobalRef(env, local);
    (*env)->DeleteLocalRef(env, local);
    if (!g_draw_class) return false;
    g_mid_measure = (*env)->GetStaticMethodID(env, g_draw_class, "measureText", "(Ljava/lang/String;FILjava/lang/String;)F");
    g_mid_metrics = (*env)->GetStaticMethodID(env, g_draw_class, "fontMetrics", "(FI)[F");
    g_mid_render = (*env)->GetStaticMethodID(env, g_draw_class, "render", "(Landroid/graphics/Canvas;Ljava/nio/ByteBuffer;F)V");
    if (!g_mid_measure || !g_mid_metrics || !g_mid_render) {
        (*env)->ExceptionClear(env);
        (*env)->DeleteGlobalRef(env, g_draw_class);
        g_draw_class = NULL;
        return false;
    }
    return true;
}

static jstring utf8_jstring(JNIEnv *env, const uint8_t *text, uint32_t len) {
    if (!text || len == 0u) return (*env)->NewStringUTF(env, "");
    jchar *buffer = (jchar *)malloc((size_t)len * sizeof(jchar));
    if (!buffer) return NULL;
    uint32_t out = 0u;
    uint32_t i = 0u;
    while (i < len) {
        uint32_t c = text[i++];
        uint32_t cp;
        if (c < 0x80u) {
            cp = c;
        } else if ((c & 0xE0u) == 0xC0u && i < len) {
            cp = ((c & 0x1Fu) << 6) | (text[i++] & 0x3Fu);
        } else if ((c & 0xF0u) == 0xE0u && i + 1u < len) {
            cp = ((c & 0x0Fu) << 12) | ((uint32_t)(text[i] & 0x3Fu) << 6) | (uint32_t)(text[i + 1u] & 0x3Fu);
            i += 2u;
        } else if ((c & 0xF8u) == 0xF0u && i + 2u < len) {
            cp = ((c & 0x07u) << 18) | ((uint32_t)(text[i] & 0x3Fu) << 12) | ((uint32_t)(text[i + 1u] & 0x3Fu) << 6) | (uint32_t)(text[i + 2u] & 0x3Fu);
            i += 3u;
        } else {
            cp = 0xFFFDu;
        }
        if (cp <= 0xFFFFu) {
            if (cp >= 0xD800u && cp <= 0xDFFFu) cp = 0xFFFDu;
            buffer[out++] = (jchar)cp;
        } else {
            cp -= 0x10000u;
            buffer[out++] = (jchar)(0xD800u + (cp >> 10u));
            buffer[out++] = (jchar)(0xDC00u + (cp & 0x3FFu));
        }
    }
    jstring result = (*env)->NewString(env, buffer, (jsize)out);
    free(buffer);
    return result;
}

static jlong native_open(JNIEnv *env, jclass cls, jbyteArray data) {
    (void)cls;
    if (!data) return (jlong)blood_android_open(NULL, 0u);
    jsize len = (*env)->GetArrayLength(env, data);
    if (len <= 0) return (jlong)blood_android_open(NULL, 0u);
    jbyte *bytes = (*env)->GetByteArrayElements(env, data, NULL);
    if (!bytes) return 0;
    uint64_t handle = blood_android_open((const uint8_t *)bytes, (uint64_t)len);
    (*env)->ReleaseByteArrayElements(env, data, bytes, JNI_ABORT);
    return (jlong)handle;
}

static void native_close(JNIEnv *env, jclass cls, jlong handle) {
    (void)env;
    (void)cls;
    if (handle != 0) blood_android_close((uint64_t)handle);
}

static jint native_event(JNIEnv *env, jclass cls, jlong handle, jint kind, jint mods, jint a, jint b, jlong now, jbyteArray data) {
    (void)cls;
    const uint8_t *bytes = NULL;
    uint64_t len = 0u;
    jbyte *elems = NULL;
    if (data) {
        jsize size = (*env)->GetArrayLength(env, data);
        if (size > 0) {
            elems = (*env)->GetByteArrayElements(env, data, NULL);
            if (elems) {
                bytes = (const uint8_t *)elems;
                len = (uint64_t)size;
            }
        }
    }
    uint32_t result = blood_android_event((uint64_t)handle, (uint32_t)kind, (uint32_t)mods, (int32_t)a, (int32_t)b, (uint64_t)now, false, bytes, len);
    if (elems) (*env)->ReleaseByteArrayElements(env, data, elems, JNI_ABORT);
    if (g_editor_active) result |= 2u;
    return (jint)result;
}

static jbyteArray native_snapshot(JNIEnv *env, jclass cls, jlong handle) {
    (void)cls;
    uint64_t cap = 8192u;
    uint8_t *buffer = (uint8_t *)malloc((size_t)cap);
    if (!buffer) return NULL;
    uint64_t n = blood_android_snapshot((uint64_t)handle, buffer, cap);
    if (n > cap) {
        uint8_t *grown = (uint8_t *)realloc(buffer, (size_t)n);
        if (!grown) {
            free(buffer);
            return NULL;
        }
        buffer = grown;
        cap = n;
        n = blood_android_snapshot((uint64_t)handle, buffer, cap);
    }
    if (n == 0u || n > cap) {
        free(buffer);
        return NULL;
    }
    jbyteArray array = (*env)->NewByteArray(env, (jsize)n);
    if (array) (*env)->SetByteArrayRegion(env, array, 0, (jsize)n, (const jbyte *)buffer);
    free(buffer);
    return array;
}

static void native_draw(JNIEnv *env, jclass cls, jlong handle, jobject canvas, jfloat density) {
    (void)cls;
    (void)handle;
    build_commands();
    if (!env || !canvas || !ensure_draw(env)) return;
    jobject buffer = (*env)->NewDirectByteBuffer(env, g_cmd.data, (jlong)g_cmd.len);
    if (!buffer) return;
    (*env)->CallStaticVoidMethod(env, g_draw_class, g_mid_render, canvas, buffer, density);
    (*env)->DeleteLocalRef(env, buffer);
    if ((*env)->ExceptionCheck(env)) (*env)->ExceptionClear(env);
}

JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM *vm, void *reserved) {
    (void)reserved;
    g_vm = vm;
    JNIEnv *env = NULL;
    if ((*vm)->GetEnv(vm, (void **)&env, JNI_VERSION_1_6) != JNI_OK || !env) return JNI_ERR;
    jclass view = (*env)->FindClass(env, "app/feega/mobile/BloodView");
    if (!view) return JNI_ERR;
    JNINativeMethod methods[] = {
        {"nativeOpen", "([B)J", (void *)native_open},
        {"nativeClose", "(J)V", (void *)native_close},
        {"nativeEvent", "(JIIIIJ[B)I", (void *)native_event},
        {"nativeSnapshot", "(J)[B", (void *)native_snapshot},
        {"nativeDraw", "(JLandroid/graphics/Canvas;F)V", (void *)native_draw},
    };
    if ((*env)->RegisterNatives(env, view, methods, 5) != 0) return JNI_ERR;
    (*env)->DeleteLocalRef(env, view);
    return JNI_VERSION_1_6;
}

#endif

uint64_t blood_ui_capabilities(void) {
    return UI_CAP_TRIS;
}

uint64_t blood_ui_now_ns(void) {
    struct timespec ts;
    if (clock_gettime(CLOCK_MONOTONIC, &ts) != 0) return 0u;
    return (uint64_t)ts.tv_sec * 1000000000ull + (uint64_t)ts.tv_nsec;
}

uint64_t blood_ui_present_frame(
    uint64_t host,
    const QuadInst *quads_ptr, uint64_t quads_len,
    const TriInst *tris_ptr, uint64_t tris_len,
    const IconRun *icons_ptr, uint64_t icons_len,
    const TextRun *runs_ptr, uint64_t runs_len,
    const uint8_t *text_bytes_ptr, uint64_t text_bytes_len,
    const StrokeInst *strokes_ptr, uint64_t strokes_len,
    const ImageInst *images_ptr, uint64_t images_len,
    const ClipRect *clips_ptr, uint64_t clips_len,
    uint64_t flags,
    uint64_t sidebar_w_milli
) {
    (void)host;
    (void)sidebar_w_milli;
    copy_items((void **)&g_frame.quads, &g_frame.qcap, &g_frame.qn, quads_ptr, quads_len, sizeof(QuadInst));
    copy_items((void **)&g_frame.tris, &g_frame.tcap, &g_frame.tn, tris_ptr, tris_len, sizeof(TriInst));
    copy_items((void **)&g_frame.icons, &g_frame.icap, &g_frame.in, icons_ptr, icons_len, sizeof(IconRun));
    copy_items((void **)&g_frame.runs, &g_frame.rcap, &g_frame.rn, runs_ptr, runs_len, sizeof(TextRun));
    copy_items((void **)&g_frame.text, &g_frame.xcap, &g_frame.xn, text_bytes_ptr, text_bytes_len, sizeof(uint8_t));
    copy_items((void **)&g_frame.strokes, &g_frame.scap, &g_frame.sn, strokes_ptr, strokes_len, sizeof(StrokeInst));
    copy_items((void **)&g_frame.images, &g_frame.mcap, &g_frame.mn, images_ptr, images_len, sizeof(ImageInst));
    copy_items((void **)&g_frame.clips, &g_frame.ccap, &g_frame.cn, clips_ptr, clips_len, sizeof(ClipRect));
    g_frame.flags = flags;
    return 1u;
}

float blood_ui_measure_text(uint64_t host, const uint8_t *text_ptr, uint64_t text_len, float size_pt, uint64_t weight, const uint8_t *family_ptr, uint64_t family_len) {
    (void)host;
    if (!text_ptr || text_len == 0u || !(size_pt > 0.0f) || text_len > 1048576u) return 0.0f;
#if FE_ANDROID
    JNIEnv *env = env_get();
    if (env && ensure_draw(env) && (*env)->PushLocalFrame(env, 8) == 0) {
        jstring text = utf8_jstring(env, text_ptr, (uint32_t)text_len);
        jstring family = NULL;
        if (family_ptr && family_len > 0u && family_len <= 4096u) family = utf8_jstring(env, family_ptr, (uint32_t)family_len);
        float width = 0.0f;
        if (text) width = (*env)->CallStaticFloatMethod(env, g_draw_class, g_mid_measure, text, (jfloat)size_pt, (jint)(weight & 0xFFu), family);
        if ((*env)->ExceptionCheck(env)) {
            (*env)->ExceptionClear(env);
            width = 0.0f;
        }
        (*env)->PopLocalFrame(env, NULL);
        return width;
    }
#endif
    return (float)text_len * size_pt * 0.55f;
}

uint64_t blood_ui_font_metrics(uint64_t host, float size_pt, uint64_t face, float *out_ptr, uint64_t out_len) {
    (void)host;
    if (!out_ptr || out_len < 4u) return 0u;
#if FE_ANDROID
    JNIEnv *env = env_get();
    if (env && ensure_draw(env) && (*env)->PushLocalFrame(env, 8) == 0) {
        jfloatArray arr = (jfloatArray)(*env)->CallStaticObjectMethod(env, g_draw_class, g_mid_metrics, (jfloat)size_pt, (jint)(face & 0xFFu));
        uint64_t written = 0u;
        if (arr && !(*env)->ExceptionCheck(env)) {
            jfloat values[4];
            (*env)->GetFloatArrayRegion(env, arr, 0, 4, values);
            if (!(*env)->ExceptionCheck(env)) {
                for (uint64_t i = 0; i < 4u; i++) out_ptr[i] = values[i];
                written = 4u;
            }
        }
        if ((*env)->ExceptionCheck(env)) (*env)->ExceptionClear(env);
        (*env)->PopLocalFrame(env, NULL);
        if (written == 4u) return 4u;
    }
#endif
    out_ptr[0] = size_pt * 0.75f;
    out_ptr[1] = size_pt * 0.25f;
    out_ptr[2] = 0.0f;
    out_ptr[3] = size_pt * 0.7f;
    return 4u;
}

uint64_t blood_ui_toggle_fullscreen(uint64_t host) {
    (void)host;
    return 0u;
}

uint64_t blood_ui_a11y_update(uint64_t host, const A11yNode *nodes_ptr, uint64_t nodes_len, const uint64_t *removed_ptr, uint64_t removed_len, const uint8_t *text_bytes_ptr, uint64_t text_bytes_len, uint64_t focus_id, uint64_t focus_changed) {
    (void)host;
    (void)removed_ptr;
    (void)removed_len;
    (void)text_bytes_ptr;
    (void)text_bytes_len;
    (void)focus_id;
    (void)focus_changed;
    bool editor = nodes_len == 1u && nodes_ptr && nodes_ptr[0].role == UI_A11Y_ROLE_TEXT_FIELD && nodes_ptr[0].w == 0.0f && nodes_ptr[0].h == 0.0f;
    g_editor_active = editor;
    return 1u;
}

uint64_t blood_ui_a11y_announce(uint64_t host, const uint8_t *text_ptr, uint64_t text_len, uint64_t polite) {
    (void)host;
    (void)text_ptr;
    (void)text_len;
    (void)polite;
    return 0u;
}

uint64_t blood_ui_set_ime_cursor(uint64_t host, const ImeCursor *cursor_ptr, uint64_t cursor_len) {
    (void)host;
    (void)cursor_ptr;
    (void)cursor_len;
    return 0u;
}

uint64_t blood_ui_ime_preedit(uint64_t host, uint8_t *out_ptr, uint64_t out_len) {
    (void)host;
    (void)out_ptr;
    (void)out_len;
    return 0u;
}

uint64_t blood_ui_ime_commit(uint64_t host, uint8_t *out_ptr, uint64_t out_len) {
    (void)host;
    (void)out_ptr;
    (void)out_len;
    return 0u;
}

uint64_t blood_ui_font(uint64_t host, uint64_t face, const uint8_t *spec_ptr, uint64_t spec_len, uint64_t weight) {
    (void)host;
    (void)face;
    (void)spec_ptr;
    (void)spec_len;
    (void)weight;
    return 0u;
}

uint64_t blood_ui_field_offsets(uint64_t host, const uint8_t *text_ptr, uint64_t text_len, float size_pt, uint64_t face, const uint64_t *bytes_ptr, uint64_t bytes_len, float *out_ptr, uint64_t out_len) {
    (void)host;
    (void)text_ptr;
    (void)text_len;
    (void)size_pt;
    (void)face;
    (void)bytes_ptr;
    (void)bytes_len;
    (void)out_ptr;
    (void)out_len;
    return 0u;
}

uint64_t blood_ui_clipboard_read(uint64_t host, uint8_t *out_ptr, uint64_t out_len) {
    (void)host;
    (void)out_ptr;
    (void)out_len;
    return 0u;
}

uint64_t blood_ui_clipboard_write(uint64_t host, const uint8_t *text_ptr, uint64_t text_len) {
    (void)host;
    (void)text_ptr;
    (void)text_len;
    return 0u;
}

uint64_t blood_ui_image(uint64_t host, uint64_t id, const uint8_t *rgba_ptr, uint64_t rgba_len, uint64_t w, uint64_t h) {
    (void)host;
    (void)id;
    (void)rgba_ptr;
    (void)rgba_len;
    (void)w;
    (void)h;
    return 0u;
}

uint64_t blood_ui_image_release(uint64_t host, uint64_t id) {
    (void)host;
    (void)id;
    return 0u;
}

uint64_t blood_ui_screenshot(uint64_t host, const uint8_t *path_ptr, uint64_t path_len) {
    (void)host;
    (void)path_ptr;
    (void)path_len;
    return 0u;
}

uint64_t blood_ui_read_pixels(uint64_t host, uint8_t *dst_ptr, uint64_t dst_len) {
    (void)host;
    (void)dst_ptr;
    (void)dst_len;
    return 0u;
}

uint64_t blood_ui_display_at_pointer(uint64_t host, DisplayMetrics *out_ptr, uint64_t out_len) {
    (void)host;
    (void)out_ptr;
    (void)out_len;
    return 0u;
}

uint64_t blood_ui_window_display(uint64_t host, DisplayMetrics *out_ptr, uint64_t out_len) {
    (void)host;
    (void)out_ptr;
    (void)out_len;
    return 0u;
}

uint64_t blood_ui_set_ui_scale(uint64_t host, uint64_t scale_milli) {
    (void)host;
    (void)scale_milli;
    return 0u;
}

float blood_ui_ui_scale(uint64_t host) {
    (void)host;
    return 1.0f;
}

uint64_t blood_ui_register_hotkey(uint64_t host, uint64_t id, uint64_t key_code, uint64_t mods) {
    (void)host;
    (void)id;
    (void)key_code;
    (void)mods;
    return 0u;
}

uint64_t blood_ui_unregister_hotkey(uint64_t host, uint64_t id) {
    (void)host;
    (void)id;
    return 0u;
}

uint64_t blood_ui_set_glass(uint64_t host, const GlassKnobs *knobs_ptr, uint64_t knobs_len) {
    (void)host;
    (void)knobs_ptr;
    (void)knobs_len;
    return 0u;
}

uint64_t blood_ui_upload_external_pixels(uint64_t host, uint64_t slot, const uint8_t *pixels_ptr, uint64_t pixels_len, uint64_t w, uint64_t h, uint64_t row_bytes, uint64_t order) {
    (void)host;
    (void)slot;
    (void)pixels_ptr;
    (void)pixels_len;
    (void)w;
    (void)h;
    (void)row_bytes;
    (void)order;
    return 0u;
}

uint64_t blood_ui_clear_external_texture(uint64_t host, uint64_t slot) {
    (void)host;
    (void)slot;
    return 0u;
}

uint64_t blood_ui_evict_icon(uint64_t host, const uint8_t *key_ptr, uint64_t key_len) {
    (void)host;
    (void)key_ptr;
    (void)key_len;
    return 0u;
}

uint64_t blood_ui_haptic(uint64_t host, uint64_t kind) {
    (void)host;
    (void)kind;
    return 0u;
}

uint64_t blood_ui_set_screen_share_private(uint64_t host, uint64_t hidden) {
    (void)host;
    (void)hidden;
    return 0u;
}

uint64_t blood_ui_set_dock_icon_visible(uint64_t host, uint64_t visible) {
    (void)host;
    (void)visible;
    return 0u;
}

uint64_t blood_ui_panel_has_key_focus(uint64_t host) {
    (void)host;
    return 0u;
}

uint64_t blood_ui_panel_origin(uint64_t host, float *xy_out_ptr, uint64_t xy_out_len) {
    (void)host;
    (void)xy_out_ptr;
    (void)xy_out_len;
    return 0u;
}

uint64_t blood_ui_set_panel_origin(uint64_t host, float x, float y) {
    (void)host;
    (void)x;
    (void)y;
    return 0u;
}

uint64_t blood_ui_hide_to_app(uint64_t host, int32_t target_pid) {
    (void)host;
    (void)target_pid;
    return 0u;
}

int32_t blood_ui_launch_prev_pid(uint64_t host) {
    (void)host;
    return 0;
}

uint64_t blood_ui_reload_shaders(uint64_t host, const uint8_t *msl_ptr, uint64_t msl_len) {
    (void)host;
    (void)msl_ptr;
    (void)msl_len;
    return 0u;
}

uint64_t blood_ui_shader_reload_status(uint64_t host, uint8_t *msg_out_ptr, uint64_t msg_out_len) {
    (void)host;
    (void)msg_out_ptr;
    (void)msg_out_len;
    return 0u;
}

uint64_t blood_ui_watch_fd(uint64_t host, int32_t fd, uint32_t event_kind) {
    (void)host;
    (void)fd;
    (void)event_kind;
    return 0u;
}

uint64_t blood_ui_rearm_fd(uint64_t watch) {
    (void)watch;
    return 0u;
}

uint64_t blood_ui_unwatch_fd(uint64_t watch) {
    (void)watch;
    return 0u;
}

uint64_t blood_ui_font_features(uint64_t host, uint64_t face, const uint8_t *features_ptr, uint64_t features_len) {
    (void)host;
    (void)face;
    (void)features_ptr;
    (void)features_len;
    return 0u;
}

uint64_t blood_ui_open(uint64_t w, uint64_t h, const uint8_t *title_ptr, uint64_t title_len, uint64_t kind) {
    (void)w;
    (void)h;
    (void)title_ptr;
    (void)title_len;
    (void)kind;
    return 0u;
}

uint64_t blood_ui_close(uint64_t host) {
    (void)host;
    return 0u;
}

uint64_t blood_ui_adopt(uint64_t host) {
    (void)host;
    return 0u;
}

uint64_t blood_ui_set_visible(uint64_t host, uint64_t visible) {
    (void)host;
    (void)visible;
    return 0u;
}

uint64_t blood_ui_set_title(uint64_t host, const uint8_t *title_ptr, uint64_t title_len) {
    (void)host;
    (void)title_ptr;
    (void)title_len;
    return 0u;
}

uint64_t blood_ui_set_theme(uint64_t host, uint64_t light) {
    (void)host;
    (void)light;
    return 0u;
}

uint64_t blood_ui_set_window_level(uint64_t host, uint64_t level) {
    (void)host;
    (void)level;
    return 0u;
}

void blood_ui_set_logical_size(uint64_t host, uint32_t w_pt, uint32_t h_pt) {
    (void)host;
    (void)w_pt;
    (void)h_pt;
}

uint64_t blood_ui_set_min_size(uint64_t host, float min_w_pt, float min_h_pt) {
    (void)host;
    (void)min_w_pt;
    (void)min_h_pt;
    return 0u;
}

uint64_t blood_ui_set_cursor(uint64_t host, uint32_t kind) {
    (void)host;
    (void)kind;
    return 0u;
}

uint64_t blood_ui_set_overlay_hits(uint64_t host, const ClipRect *rects_ptr, uint64_t rects_len, uint64_t blocking_len) {
    (void)host;
    (void)rects_ptr;
    (void)rects_len;
    (void)blocking_len;
    return 0u;
}

uint64_t blood_ui_post_event(uint64_t host, uint64_t kind, uint64_t mods, int64_t a, int64_t b) {
    (void)host;
    (void)kind;
    (void)mods;
    (void)a;
    (void)b;
    return 0u;
}

uint64_t blood_ui_poll(uint64_t host, uint64_t wait_ms, HostEvent *ev_ptr, uint64_t ev_len) {
    (void)host;
    (void)wait_ms;
    (void)ev_ptr;
    (void)ev_len;
    return 0u;
}

uint64_t blood_ui_poll_live(uint64_t host, uint64_t wait_ms, HostEvent *ev_ptr, uint64_t ev_len, UiLiveEventFn on_live, uint64_t ctx) {
    (void)host;
    (void)wait_ms;
    (void)ev_ptr;
    (void)ev_len;
    (void)on_live;
    (void)ctx;
    return 0u;
}

void blood_ui_wait(uint64_t wait_ms) {
    (void)wait_ms;
}

uint64_t blood_ui_gpu_fence(uint64_t host, uint64_t token) {
    (void)host;
    (void)token;
    return 0u;
}

#endif
