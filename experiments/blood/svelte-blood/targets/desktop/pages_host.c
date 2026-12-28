#include <stdint.h>

uint64_t feega_ui_host = 0;

void feega_attach(uint64_t host) { feega_ui_host = host; }
