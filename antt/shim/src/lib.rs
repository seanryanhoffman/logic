//! The few calls of libc that AnTT makes, for WebAssembly, where memory only grows and there is no operating system.
//! Mappings are whole 64 KiB pages straight from `memory.grow`, which are zero; ones given back are kept and zeroed again.
#![no_std]
#![allow(non_camel_case_types, clippy::missing_safety_doc)]
use core::cell::UnsafeCell;
pub use core::ffi::c_void;
pub type c_int = i32;
pub type c_ulong = u32;
pub type pid_t = i32;
pub type rlim_t = usize;
pub type sighandler_t = usize;
#[repr(C)]
pub struct rlimit { pub rlim_cur: usize, pub rlim_max: usize }
pub const RLIMIT_AS: c_int = 9;
pub const RLIMIT_DATA: c_int = 2;
pub const RLIM_INFINITY: usize = usize::MAX;
pub const PROT_NONE: c_int = 0;
pub const PROT_READ: c_int = 1;
pub const PROT_WRITE: c_int = 2;
pub const MAP_PRIVATE: c_int = 2;
pub const MAP_ANON: c_int = 0x20;
pub const MAP_ANONYMOUS: c_int = 0x20;
pub const MAP_NORESERVE: c_int = 0x4000;
pub const MADV_FREE: c_int = 8;
pub const _SC_PAGESIZE: c_int = 30;
pub const ENOMEM: c_int = 12;
pub const EPERM: c_int = 1;
pub const SIGABRT: c_int = 6;
pub const SIG_DFL: usize = 0;
pub const SIG_ERR: usize = usize::MAX;
pub const STDERR_FILENO: c_int = 2;
pub const MAP_FAILED: *mut c_void = !0 as *mut c_void;

const PAGE: usize = 65536;
/// How much of the 4 GiB AnTT may plan with.
const ROOM: usize = 1 << 28;
struct Free(UnsafeCell<[(usize, usize); 256]>);
// SAFETY: there is one thread.
unsafe impl Sync for Free {}
static FREE: Free = Free(UnsafeCell::new([(0, 0); 256]));

pub unsafe fn getrlimit(_: c_int, l: *mut rlimit) -> c_int {
    unsafe { *l = rlimit { rlim_cur: ROOM, rlim_max: ROOM } };
    0
}
pub unsafe fn mmap(_: *mut c_void, bytes: usize, _: c_int, _: c_int, _: c_int, _: i64) -> *mut c_void {
    let n = bytes.div_ceil(PAGE);
    let free = unsafe { &mut *FREE.0.get() };
    let fits = (0..free.len()).filter(|&k| free[k].1 >= n).min_by_key(|&k| free[k].1);
    if let Some(k) = fits.filter(|&k| free[k].1 <= n + n / 2) {
        let at = free[k].0 as *mut u8;
        free[k] = (free[k].0 + n * PAGE, free[k].1 - n);
        unsafe { at.write_bytes(0, n * PAGE) };
        return at.cast();
    }
    match core::arch::wasm32::memory_grow(0, n) {
        usize::MAX => MAP_FAILED,
        at => (at * PAGE) as *mut c_void,
    }
}
pub unsafe fn munmap(at: *mut c_void, bytes: usize) -> c_int {
    let (at, n) = (at as usize, bytes.div_ceil(PAGE));
    let free = unsafe { &mut *FREE.0.get() };
    if let Some(it) = free.iter_mut().find(|it| it.1 > 0 && it.0 + it.1 * PAGE == at) {
        it.1 += n;
    } else if let Some(it) = free.iter_mut().find(|it| it.1 > 0 && at + n * PAGE == it.0) {
        *it = (at, it.1 + n);
    } else if let Some(it) = free.iter_mut().find(|it| it.1 == 0) {
        *it = (at, n);
    }
    0
}
pub unsafe fn mprotect(_: *mut c_void, _: usize, _: c_int) -> c_int { 0 }
pub unsafe fn madvise(at: *mut c_void, bytes: usize, _: c_int) -> c_int {
    unsafe { at.cast::<u8>().write_bytes(0, bytes) };
    0
}
pub unsafe fn sysconf(_: c_int) -> isize { PAGE as isize }
unsafe extern "C" { fn exit(code: c_int) -> !; }
pub unsafe fn _exit(code: c_int) -> ! { unsafe { exit(code) } }
pub unsafe fn signal(_: c_int, _: sighandler_t) -> sighandler_t { 0 }
pub unsafe fn raise(_: c_int) -> c_int { 0 }
pub unsafe fn write(_: c_int, _: *const c_void, n: usize) -> isize { n as isize }
pub unsafe fn tcgetpgrp(_: c_int) -> pid_t { -1 }
pub unsafe fn getpgrp() -> pid_t { 1 }
pub unsafe fn kill(_: pid_t, _: c_int) -> c_int { -1 }
