# Linux VR service

The VR manager owns the state shared with the service thread. The service borrows
that state across starts and stops. A mutex protects both snapshots. The service
consumes new browser input once. The manager can read the latest system state
repeatedly until reset. The service thread stops before the manager releases
the state. WebVR/WebXR interfaces, OpenVR/OSVR, controllers, haptics and
puppet testing remain available under their existing preferences.

The independent VR process was removed because its system shared-memory
transport has no Linux implementation. In the imported Firefox source
(`1f6ebd435f0`), `VRShMem::CreateShMem(true)` implements system mappings for
Windows and macOS; `JoinShMem()` cannot acquire state on Linux. The usable Linux
path passes heap state directly from the manager to the in-process service.

This is a platform limitation, not a permanent rejection of process isolation.
During upstream integration, check changes to the VR process, shared-memory
transport and service lifecycle. Restore the separate process when upstream
provides usable Linux support, including the corresponding startup, shutdown,
restart and state-transfer tests.
