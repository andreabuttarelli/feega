#![no_std]

use core::arch::wasm32::memory_grow;

const TOLERANCE: u8 = 8;
const MARK: u32 = 0xFF40_00FF;
const FADED_ALPHA: u32 = 89;
const COLOR_MASK: u32 = 0x00FF_FFFF;
const PAGE_BYTES: usize = 65536;
const ALIGN: usize = 16;

extern "C" {
    static __heap_base: u8;
}

static mut CURSOR: usize = 0;
static mut LIMIT: usize = 0;

#[panic_handler]
fn halt(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

#[no_mangle]
pub extern "C" fn reset() {
    unsafe {
        CURSOR = (core::ptr::addr_of!(__heap_base) as usize + ALIGN - 1) & !(ALIGN - 1);
        if LIMIT == 0 {
            LIMIT = core::arch::wasm32::memory_size(0) * PAGE_BYTES;
        }
    }
}

#[no_mangle]
pub extern "C" fn alloc(len: usize) -> usize {
    unsafe {
        let at = CURSOR;
        let end = at + ((len + ALIGN - 1) & !(ALIGN - 1));
        if end > LIMIT {
            let pages = (end - LIMIT + PAGE_BYTES - 1) / PAGE_BYTES;
            if memory_grow(0, pages) == usize::MAX {
                core::arch::wasm32::unreachable();
            }
            LIMIT += pages * PAGE_BYTES;
        }
        CURSOR = end;
        at
    }
}

#[inline(always)]
fn close(a: u32, b: u32) -> bool {
    let x = a.to_le_bytes();
    let y = b.to_le_bytes();
    x[0].abs_diff(y[0]) <= TOLERANCE && x[1].abs_diff(y[1]) <= TOLERANCE && x[2].abs_diff(y[2]) <= TOLERANCE && x[3].abs_diff(y[3]) <= TOLERANCE
}

#[inline(always)]
fn settle(out: *mut u32, at: usize, after: u32, same: bool) -> u32 {
    unsafe {
        if same {
            *out.add(at) = (after & COLOR_MASK) | (FADED_ALPHA << 24);
            0
        } else {
            *out.add(at) = MARK;
            1
        }
    }
}

#[no_mangle]
pub extern "C" fn diff(before: *const u32, bw: usize, bh: usize, after: *const u32, aw: usize, ah: usize, out: *mut u32) -> u32 {
    let width = if bw > aw { bw } else { aw };
    let height = if bh > ah { bh } else { ah };
    let shared_w = if bw < aw { bw } else { aw };
    let shared_h = if bh < ah { bh } else { ah };
    let mut changed = 0u32;

    for y in 0..height {
        let row = y * width;
        let mut x = 0;
        if y < shared_h {
            let was = unsafe { before.add(y * bw) };
            let now = unsafe { after.add(y * aw) };
            x = row_shared(was, now, out, row, shared_w, &mut changed);
        }
        while x < width {
            unsafe { *out.add(row + x) = MARK };
            changed += 1;
            x += 1;
        }
    }

    changed
}

#[cfg(not(target_feature = "simd128"))]
#[inline(always)]
fn row_shared(was: *const u32, now: *const u32, out: *mut u32, row: usize, shared_w: usize, changed: &mut u32) -> usize {
    for x in 0..shared_w {
        let (a, b) = unsafe { (*was.add(x), *now.add(x)) };
        *changed += settle(out, row + x, b, a == b || close(a, b));
    }

    shared_w
}

#[cfg(target_feature = "simd128")]
#[inline(always)]
fn row_shared(was: *const u32, now: *const u32, out: *mut u32, row: usize, shared_w: usize, changed: &mut u32) -> usize {
    use core::arch::wasm32::*;

    let limit = u8x16_splat(TOLERANCE);
    let mut x = 0;
    while x + 4 <= shared_w {
        let (a, b) = unsafe { (v128_load(was.add(x) as *const v128), v128_load(now.add(x) as *const v128)) };
        let gap = u8x16_max(u8x16_sub_sat(a, b), u8x16_sub_sat(b, a));
        let far = i8x16_bitmask(u8x16_gt(gap, limit)) as u32;
        for lane in 0..4 {
            let after = unsafe { *now.add(x + lane) };
            let same = (far >> (lane * 4)) & 0xF == 0;
            *changed += settle(out, row + x + lane, after, same);
        }
        x += 4;
    }
    while x < shared_w {
        let (a, b) = unsafe { (*was.add(x), *now.add(x)) };
        *changed += settle(out, row + x, b, a == b || close(a, b));
        x += 1;
    }

    x
}
