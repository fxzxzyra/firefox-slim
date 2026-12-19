#![cfg(target_arch = "x86_64")]

#[test]
fn captures() {
    fn one() {
        two();
    }

    fn two() {
        three();
    }

    #[allow(unsafe_code)]
    fn three() {
        let ctx = unsafe {
            let mut ctx = std::mem::MaybeUninit::zeroed();
            assert_eq!(crash_context::crash_context_getcontext(ctx.as_mut_ptr()), 0);
            ctx.assume_init()
        };

        let gregs = &ctx.uc_mcontext.gregs;
        assert!(gregs[libc::REG_RBP as usize] != 0);
        assert!(gregs[libc::REG_RSP as usize] != 0);
        assert!(gregs[libc::REG_RIP as usize] != 0);
    }

    one();
}
