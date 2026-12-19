fn main() {
    cfg_aliases::cfg_aliases! {
        wgpu_validate_locks: { all(debug_assertions, wgpu_validate_locks_debug) }
    }
}
