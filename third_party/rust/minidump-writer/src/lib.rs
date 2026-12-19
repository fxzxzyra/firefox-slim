mod linux;

failspot::failspot_name! {
    pub enum FailSpotName {
        StopProcess,
        FillMissingAuxvInfo,
        ThreadName,
        SuspendThreads,
        CpuInfoFileOpen,
        StackPointerMapping,
        ThreadStackCopy,
        CrashingThreadIpCopy,
    }
}

pub use linux::*;

pub mod dir_section;
pub mod mem_writer;
pub mod minidump_cpu;
pub mod minidump_format;
pub mod module_reader;
pub mod process_reader;

mod serializers;

/// Re-export of crash-context
pub use ::crash_context;
