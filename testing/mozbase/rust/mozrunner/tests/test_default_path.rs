mod snap {
    use mozrunner::firefox_default_path;
    use std::env;
    use std::ffi::OsString;
    use std::fs::{self, File};
    use std::os::unix::fs::PermissionsExt;
    use std::ops::Drop;
    use std::path::PathBuf;
    use std::sync::{LazyLock, Mutex, MutexGuard};

    static SNAP_KEY: &str = "SNAP_INSTANCE_NAME";
    static PATH_KEY: &str = "PATH";

    static ENV_MUTEX: LazyLock<Mutex<()>> = LazyLock::new(Mutex::default);

    pub(crate) struct SnapEnvironment<'environment> {
        initial_environment: (Option<OsString>, Option<OsString>),
        _guard: MutexGuard<'environment, ()>,
    }

    impl<'environment> SnapEnvironment<'environment> {
        pub(crate) fn new() -> SnapEnvironment<'environment> {
            let guard = ENV_MUTEX.lock().unwrap();
            SnapEnvironment {
                initial_environment: (env::var_os(SNAP_KEY), env::var_os(PATH_KEY)),
                _guard: guard,
            }
        }

        pub(crate) fn set(&self, value: Option<OsString>, path: Option<OsString>) {
            fn set_env(key: &str, value: Option<OsString>) {
                // SAFETY: Safe as long as no other threads try to modify the environment
                // This is enforced by SnapEnvironment taking a mutex, so tests can't run
                // in parallel.
                unsafe {
                    match value {
                        Some(value) => env::set_var(key, value),
                        None => env::remove_var(key),
                    }
                }
            }
            set_env(SNAP_KEY, value);
            set_env(PATH_KEY, path);
        }
    }

    impl Drop for SnapEnvironment<'_> {
        fn drop(&mut self) {
            self.set(
                self.initial_environment.0.clone(),
                self.initial_environment.1.clone(),
            );
        }
    }

    #[test]
    fn test_default_path_linux() {
        let snap_path = Some(PathBuf::from("/snap/firefox/current/usr/lib/firefox/firefox"));

        let directory = tempfile::tempdir().unwrap();
        let binary = directory.path().join("firefox");
        File::create(&binary).unwrap();
        fs::set_permissions(&binary, fs::Permissions::from_mode(0o755)).unwrap();
        let path = Some(directory.path().as_os_str().to_owned());
        let snap_env = SnapEnvironment::new();

        snap_env.set(None, path.clone());
        assert_eq!(firefox_default_path(), Some(binary));

        snap_env.set(Some("value".into()), path);
        assert_eq!(firefox_default_path(), snap_path);
    }
}
