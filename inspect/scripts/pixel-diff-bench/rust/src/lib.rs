#![no_std]

use core::arch::wasm32::memory_grow;

const TOLERANCE: u8 = 8;
const MARK: u32 = 0xFF40_00FF;
const FADED_ALPHA: u32 = 89;
const PIXEL_FLAGS: u32 = 0x1111;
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

#[cfg(not(feature = "safe"))]
#[no_mangle]
pub extern "C" fn diff(before: *const u32, bw: usize, bh: usize, after: *const u32, aw: usize, ah: usize, out: *mut u32) -> u32 {
    let width = if bw > aw { bw } else { aw };
    let height = if bh > ah { bh } else { ah };
    let shared_w = if bw < aw { bw } else { aw };
    let shared_h = if bh < ah { bh } else { ah };
    let mut changed = ((height - shared_h) * width + shared_h * (width - shared_w)) as u32;

    for y in 0..shared_h {
        let row = y * width;
        let was = unsafe { before.add(y * bw) };
        let now = unsafe { after.add(y * aw) };
        changed += unsafe { shared_row(was, now, out.add(row), shared_w) };
        unsafe { fill(out.add(row + shared_w), width - shared_w) };
    }
    unsafe { fill(out.add(shared_h * width), (height - shared_h) * width) };

    changed
}

#[cfg(not(feature = "safe"))]
#[inline(always)]
unsafe fn fill(at: *mut u32, count: usize) {
    for i in 0..count {
        *at.add(i) = MARK;
    }
}

#[cfg(not(feature = "safe"))]
#[inline(always)]
unsafe fn tail(was: *const u32, now: *const u32, out: *mut u32, from: usize, to: usize) -> u32 {
    let mut changed = 0;
    for x in from..to {
        let (a, b) = (*was.add(x), *now.add(x));
        if a == b || close(a, b) {
            *out.add(x) = (b & COLOR_MASK) | (FADED_ALPHA << 24);
        } else {
            *out.add(x) = MARK;
            changed += 1;
        }
    }
    changed
}

#[cfg(all(not(feature = "safe"), not(target_feature = "simd128")))]
#[inline(always)]
unsafe fn shared_row(was: *const u32, now: *const u32, out: *mut u32, shared_w: usize) -> u32 {
    tail(was, now, out, 0, shared_w)
}

#[cfg(all(not(feature = "safe"), target_feature = "simd128"))]
#[inline(always)]
unsafe fn shared_row(was: *const u32, now: *const u32, out: *mut u32, shared_w: usize) -> u32 {
    use core::arch::wasm32::*;

    let limit = u8x16_splat(TOLERANCE);
    let keep_color = u32x4_splat(COLOR_MASK);
    let fade = u32x4_splat(FADED_ALPHA << 24);
    let mark = u32x4_splat(MARK);
    let next1 = u8x16(1, 2, 3, 0, 5, 6, 7, 4, 9, 10, 11, 8, 13, 14, 15, 12);
    let next2 = u8x16(2, 3, 0, 1, 6, 7, 4, 5, 10, 11, 8, 9, 14, 15, 12, 13);
    let next3 = u8x16(3, 0, 1, 2, 7, 4, 5, 6, 11, 8, 9, 10, 15, 12, 13, 14);
    let mut changed = 0;
    let mut x = 0;
    while x + 4 <= shared_w {
        let a = v128_load(was.add(x) as *const v128);
        let b = v128_load(now.add(x) as *const v128);
        let gap = u8x16_max(u8x16_sub_sat(a, b), u8x16_sub_sat(b, a));
        let far = u8x16_gt(gap, limit);
        let spread = v128_or(v128_or(far, i8x16_swizzle(far, next1)), v128_or(i8x16_swizzle(far, next2), i8x16_swizzle(far, next3)));
        let faded = v128_or(v128_and(b, keep_color), fade);
        v128_store(out.add(x) as *mut v128, v128_bitselect(mark, faded, spread));
        changed += (i8x16_bitmask(spread) as u32 & PIXEL_FLAGS).count_ones();
        x += 4;
    }

    changed + tail(was, now, out, x, shared_w)
}

#[cfg(feature = "safe")]
#[no_mangle]
pub extern "C" fn diff(before: *const u32, bw: usize, bh: usize, after: *const u32, aw: usize, ah: usize, out: *mut u32) -> u32 {
    let width = if bw > aw { bw } else { aw };
    let height = if bh > ah { bh } else { ah };
    let shared_w = if bw < aw { bw } else { aw };
    let shared_h = if bh < ah { bh } else { ah };
    let before = unsafe { core::slice::from_raw_parts(before, bw * bh) };
    let after = unsafe { core::slice::from_raw_parts(after, aw * ah) };
    let out = unsafe { core::slice::from_raw_parts_mut(out, width * height) };
    let mut changed = ((height - shared_h) * width + shared_h * (width - shared_w)) as u32;

    let (top, bottom) = out.split_at_mut(shared_h * width);
    for (y, row) in top.chunks_exact_mut(width.max(1)).enumerate() {
        let (head, rest) = row.split_at_mut(shared_w);
        changed += safe_row(&before[y * bw..y * bw + shared_w], &after[y * aw..y * aw + shared_w], head);
        rest.fill(MARK);
    }
    bottom.fill(MARK);

    changed
}

#[cfg(feature = "safe")]
#[inline(always)]
fn safe_tail(was: &[u32], now: &[u32], out: &mut [u32]) -> u32 {
    let mut changed = 0;
    for ((o, &a), &b) in out.iter_mut().zip(was).zip(now) {
        if a == b || close(a, b) {
            *o = (b & COLOR_MASK) | (FADED_ALPHA << 24);
        } else {
            *o = MARK;
            changed += 1;
        }
    }
    changed
}

#[cfg(all(feature = "safe", not(target_feature = "simd128")))]
#[inline(always)]
fn safe_row(was: &[u32], now: &[u32], out: &mut [u32]) -> u32 {
    safe_tail(was, now, out)
}

#[cfg(all(feature = "safe", target_feature = "simd128"))]
#[inline(always)]
fn safe_row(was: &[u32], now: &[u32], out: &mut [u32]) -> u32 {
    use core::arch::wasm32::*;

    let limit = u8x16_splat(TOLERANCE);
    let keep_color = u32x4_splat(COLOR_MASK);
    let fade = u32x4_splat(FADED_ALPHA << 24);
    let mark = u32x4_splat(MARK);
    let next1 = u8x16(1, 2, 3, 0, 5, 6, 7, 4, 9, 10, 11, 8, 13, 14, 15, 12);
    let next2 = u8x16(2, 3, 0, 1, 6, 7, 4, 5, 10, 11, 8, 9, 14, 15, 12, 13);
    let next3 = u8x16(3, 0, 1, 2, 7, 4, 5, 6, 11, 8, 9, 10, 15, 12, 13, 14);
    let mut changed = 0;
    let whole = was.len() / 4 * 4;
    let (was_head, was_rest) = was.split_at(whole);
    let (now_head, now_rest) = now.split_at(whole);
    let (out_head, out_rest) = out.split_at_mut(whole);
    for ((o, a), b) in out_head.chunks_exact_mut(4).zip(was_head.chunks_exact(4)).zip(now_head.chunks_exact(4)) {
        let (a, b) = unsafe { (v128_load(a.as_ptr() as *const v128), v128_load(b.as_ptr() as *const v128)) };
        let gap = u8x16_max(u8x16_sub_sat(a, b), u8x16_sub_sat(b, a));
        let far = u8x16_gt(gap, limit);
        let spread = v128_or(v128_or(far, i8x16_swizzle(far, next1)), v128_or(i8x16_swizzle(far, next2), i8x16_swizzle(far, next3)));
        let faded = v128_or(v128_and(b, keep_color), fade);
        unsafe { v128_store(o.as_mut_ptr() as *mut v128, v128_bitselect(mark, faded, spread)) };
        changed += (i8x16_bitmask(spread) as u32 & PIXEL_FLAGS).count_ones();
    }

    changed + safe_tail(was_rest, now_rest, out_rest)
}
