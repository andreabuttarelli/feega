#include <stddef.h>
#include <stdint.h>
#include <string.h>

uint64_t feega_ui_host = 0;

void feega_attach(uint64_t host) { feega_ui_host = host; }

#ifndef __APPLE__
void feega_cursor(uint32_t code) { (void)code; }

uint32_t feega_ui_family(uint8_t *out, size_t cap) {
    static const char family[] = "sans-serif";
    if (sizeof(family) - 1 > cap) { return 0; }
    memcpy(out, family, sizeof(family) - 1);
    return sizeof(family) - 1;
}
#endif
