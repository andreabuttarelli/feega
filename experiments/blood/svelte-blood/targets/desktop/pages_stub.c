#include <stddef.h>
#include <stdint.h>

void feega_begin(void) {}
void feega_end(void) {}
void feega_hole(float x, float y, float w, float h) { (void)x; (void)y; (void)w; (void)h; }
void feega_mode(uint32_t m) { (void)m; }
void feega_ask(const uint8_t *text, size_t n) { (void)text; (void)n; }
uint32_t feega_input(uint8_t *out, size_t cap) { (void)out; (void)cap; return 0; }
void feega_place(uint32_t slot, float x, float y, float w, float h, float cx, float cy, float cw, float ch, uint32_t visible) {
    (void)slot; (void)x; (void)y; (void)w; (void)h; (void)cx; (void)cy; (void)cw; (void)ch; (void)visible;
}
uint32_t feega_bench(void) { return 0; }
int32_t feega_secret_store(const uint8_t *key, size_t kn, const uint8_t *val, size_t vn) { (void)key; (void)kn; (void)val; (void)vn; return -1; }
int64_t feega_secret_read(const uint8_t *key, size_t kn, uint8_t *out, size_t cap) { (void)key; (void)kn; (void)out; (void)cap; return -1; }
int32_t feega_secret_delete(const uint8_t *key, size_t kn) { (void)key; (void)kn; return -1; }
void feegaUpdateCheckManual(void) {}
void feegaUpdateCheckBackground(void) {}
void feegaUpdateInstall(void) {}
void feegaUpdateApplyOnQuit(void) {}
void feegaShellCleanup(void) {}
