/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

//! Application configuration.

use crate::std::borrow::Cow;
use crate::std::ffi::{OsStr, OsString};
use crate::std::path::{Path, PathBuf};
use crate::std::process::Command;
use crate::{lang, logging::LogTarget, prefs::Prefs, std};
use anyhow::Context;
use once_cell::sync::Lazy;

#[cfg(test)]
pub mod test {
    use crate::std::{env, mock, path::PathBuf};

    fn config() -> super::Config {
        super::Config::new()
    }

    #[test]
    fn data_dir_root_xdg_default() {
        mock::builder()
            .set(env::MockEnv("HOME".into()), "/home/user".into())
            .run(|| {
                assert_eq!(config().get_data_dir_root("vendor").unwrap(),
                    PathBuf::from("/home/user/.local/share"));
            });
    }

    #[test]
    fn data_dir_root_xdg_home() {
        mock::builder()
            .set(env::MockEnv("HOME".into()), "/home/user".into())
            .set(env::MockEnv("XDG_DATA_HOME".into()), "/data".into())
            .run(|| {
                assert_eq!(config().get_data_dir_root("vendor").unwrap(),
                    PathBuf::from("/data"));
            });
    }

    #[test]
    fn data_dir_root_relative_xdg_ignored() {
        mock::builder()
            .set(env::MockEnv("HOME".into()), "/home/user".into())
            .set(env::MockEnv("XDG_DATA_HOME".into()), "relative".into())
            .run(|| {
                assert_eq!(config().get_data_dir_root("vendor").unwrap(),
                    PathBuf::from("/home/user/.local/share"));
            });
    }

    #[test]
    fn data_dir_root_missing_home() {
        mock::builder().run(|| {
            assert!(config().get_data_dir_root("vendor").is_err());
        });
    }

    #[test]
    fn development_installation_paths() {
        mock::builder()
            .set(
                env::MockEnv("MOZ_DEVELOPER_OBJ_DIR".into()),
                "/build/obj".into(),
            )
            .run(|| {
                assert_eq!(
                    super::installation_program_path("firefox"),
                    PathBuf::from("/build/obj/dist/bin/firefox")
                );
                assert_eq!(
                    super::installation_library_path(),
                    PathBuf::from("/build/obj/dist/bin")
                );
                assert_eq!(
                    super::installation_resource_path(),
                    PathBuf::from("/build/obj/dist/bin")
                );
            });
    }

    #[test]
    fn installed_paths_ignore_adjacent_libraries() {
        use crate::std::fs::{MockFS, MockFiles};

        let helpers = PathBuf::from("/installation/libexec/firefox");
        for adjacent_library in [false, true] {
            let files = MockFiles::new();
            if adjacent_library {
                files
                    .add_dir("/installation/libexec/firefox")
                    .add_file("/installation/libexec/firefox/libxul.so", "decoy");
            }
            mock::builder()
                .set(
                    env::MockCurrentExe,
                    "/installation/libexec/firefox/crashreporter".into(),
                )
                .set(MockFS, files)
                .run(|| {
                    assert_eq!(
                        super::installation_program_path("firefox"),
                        helpers
                            .join(mozbuild::config::MOZ_APP_BINDIR_FROM_LIBEXEC)
                            .join("firefox")
                    );
                    assert_eq!(
                        super::installation_library_path(),
                        helpers.join(mozbuild::config::MOZ_APP_LIBDIR_FROM_LIBEXEC)
                    );
                    assert_eq!(
                        super::installation_resource_path(),
                        helpers.join(mozbuild::config::MOZ_APP_DATADIR_FROM_LIBEXEC)
                    );
                });
        }
    }

    #[test]
    fn empty_developer_directory_uses_installed_paths() {
        mock::builder()
            .set(env::MockEnv("MOZ_DEVELOPER_OBJ_DIR".into()), "".into())
            .set(
                env::MockCurrentExe,
                "/installation/libexec/firefox/crashreporter".into(),
            )
            .run(|| {
                assert_eq!(
                    super::installation_program_path("firefox"),
                    PathBuf::from("/installation/libexec/firefox")
                        .join(mozbuild::config::MOZ_APP_BINDIR_FROM_LIBEXEC)
                        .join("firefox")
                );
            });
    }

    #[test]
    fn restart_command_no_extra() {
        let extra = serde_json::from_str("{}").unwrap();
        assert!(!super::Config::should_suppress_restart(&extra));
    }

    #[test]
    fn restart_command_standard_shutdown() {
        let extra = serde_json::from_str(
            r#"{
            "ShutdownProgress": "quit-application",
            "ShutdownReason": "AppClose"
        }"#,
        )
        .unwrap();
        assert!(super::Config::should_suppress_restart(&extra));
    }

    #[test]
    fn restart_command_shutdown_for_restart() {
        let extra = serde_json::from_str(
            r#"{
            "ShutdownProgress": "quit-application",
            "ShutdownReason": "AppRestart"
        }"#,
        )
        .unwrap();
        assert!(!super::Config::should_suppress_restart(&extra));
    }
}

mod buildid_section {
    include!(concat!(env!("OUT_DIR"), "/buildid_section.rs"));
}

const VENDOR_KEY: &str = "Vendor";
const PRODUCT_KEY: &str = "ProductName";
const DEFAULT_VENDOR: &str = "Mozilla";
const DEFAULT_PRODUCT: &str = "Firefox";

#[derive(Default)]
pub struct Config {
    /// Whether reports should be automatically submitted.
    pub auto_submit: bool,
    /// Whether all threads of the process should be dumped (versus just the crashing thread).
    pub dump_all_threads: bool,
    /// Whether to delete the dump files after submission.
    pub delete_dump: bool,
    /// Whether to run memtest while ui is shown
    pub run_memtest: bool,
    /// The data directory.
    pub data_dir: Option<PathBuf>,
    /// The events directory.
    pub events_dir: Option<PathBuf>,
    /// The profile directory in use when the crash occurred.
    pub profile_dir: Option<PathBuf>,
    /// The dump file.
    ///
    /// If missing, an error dialog is displayed.
    pub dump_file: Option<PathBuf>,
    /// The XUL_APP_FILE to define if restarting the application.
    pub app_file: Option<OsString>,
    /// The path to the application to use when restarting the crashed process.
    pub restart_command: Option<OsString>,
    /// The arguments to pass if restarting the application.
    pub restart_args: Vec<OsString>,
    /// The URL to which to send reports.
    pub report_url: Option<OsString>,
    /// The localized strings to use.
    pub strings: Option<lang::LangStrings>,
    /// The log target.
    pub log_target: Option<LogTarget>,
    /// The loaded prefs data.
    pub prefs: Prefs,
}

pub struct ConfigStringBuilder<'a>(lang::LangStringBuilder<'a>);

impl<'a> ConfigStringBuilder<'a> {
    /// Set an argument for the string.
    pub fn arg<V: Into<Cow<'a, str>>>(self, key: &'a str, value: V) -> Self {
        ConfigStringBuilder(self.0.arg(key, value))
    }

    /// Get the localized string.
    pub fn get(self) -> String {
        self.0.get()
    }
}

impl Config {
    /// Return a configuration with no values set, and all bool values false.
    pub fn new() -> Self {
        Self::default()
    }

    /// Load the prefs from the installation directory.
    pub fn read_app_prefs(&mut self) {
        self.prefs.update_from_resource_dir(&installation_resource_path());
    }

    /// Load a configuration from the application environment.
    #[cfg_attr(mock, allow(unused))]
    pub fn read_from_environment(&mut self) {
        self.auto_submit = env_bool(ekey!("AUTO_SUBMIT"));
        self.dump_all_threads = env_bool(ekey!("DUMP_ALL_THREADS"));
        self.delete_dump = !env_bool(ekey!("NO_DELETE_DUMP"));
        self.run_memtest = env_bool(ekey!("RUN_MEMTEST"));
        self.data_dir = env_path(ekey!("DATA_DIRECTORY"));
        self.events_dir = env_path(ekey!("EVENTS_DIRECTORY"));
        self.app_file = std::env::var_os(ekey!("RESTART_XUL_APP_FILE"));

        self.update_log_file();

        self.restart_command =
            Some(installation_program_path(mozbuild::config::MOZ_APP_NAME).into());

        // We no longer use `MOZ_CRASHREPORTER_RESTART_ARG_0`, see bug 1872920.
        self.restart_args = (1..)
            .into_iter()
            .map_while(|arg_num| std::env::var_os(format!("{}_{}", ekey!("RESTART_ARG"), arg_num)))
            // Sometimes these are empty, in which case they should be ignored.
            .filter(|s| !s.is_empty())
            .collect();

        self.report_url = std::env::var_os(ekey!("URL"));

        let mut args = std::env::args_os()
            // skip program name
            .skip(1);
        self.dump_file = args.next().map(|p| p.into());
        while let Some(arg) = args.next() {
            log::warn!("ignoring extraneous argument: {}", arg.to_string_lossy());
        }

        self.strings = Some(lang::load());

        self.read_app_prefs();
    }

    /// Get the localized string for the given index.
    pub fn string(&self, index: &str) -> String {
        self.build_string(index).get()
    }

    /// Build the localized string for the given index.
    pub fn build_string<'a>(&'a self, index: &'a str) -> ConfigStringBuilder<'a> {
        ConfigStringBuilder(
            self.strings
                .as_ref()
                .expect("strings not set")
                .builder(index),
        )
    }

    /// Whether the configured language has right-to-left text flow.
    pub fn is_rtl(&self) -> bool {
        self.strings
            .as_ref()
            .map(|s| s.is_rtl())
            .unwrap_or_default()
    }

    /// Load the extra file, updating configuration.
    pub fn load_extra_file(&mut self) -> anyhow::Result<serde_json::Value> {
        let extra_file = self.extra_file().unwrap();

        // Load the extra file (which minidump-analyzer just updated).
        let extra: serde_json::Value =
            serde_json::from_reader(std::fs::File::open(&extra_file).with_context(|| {
                self.build_string("crashreporter-error-opening-file")
                    .arg("path", extra_file.display().to_string())
                    .get()
            })?)
            .with_context(|| {
                self.build_string("crashreporter-error-loading-file")
                    .arg("path", extra_file.display().to_string())
                    .get()
            })?;

        // Set report url if not already set.
        if self.report_url.is_none() {
            if let Some(url) = extra["ServerURL"].as_str() {
                self.report_url = Some(url.into());
            }
        }

        // Set the data dir if not already set.
        // TODO bug 1910736: if we don't need to support VENDOR_KEY and PRODUCT_KEY in the extra
        // file, it'd simplify the data_dir logic and things like glean initialization (which
        // relies on the data dir).
        if self.data_dir.is_none() {
            let vendor = extra[VENDOR_KEY].as_str().unwrap_or(DEFAULT_VENDOR);
            let product = extra[PRODUCT_KEY].as_str().unwrap_or(DEFAULT_PRODUCT);
            self.data_dir = Some(self.get_data_dir(vendor, product)?);
            self.update_log_file();
        }

        if Self::should_suppress_restart(&extra) {
            self.restart_command = None;
        }

        self.load_profile_directory_from_extra(&extra);
        Ok(extra)
    }

    // Do not restart a browser that was shutting down, except for an intentional restart.
    fn should_suppress_restart(extra: &serde_json::Value) -> bool {
        extra.get("ShutdownProgress").is_some()
            && extra.get("ShutdownReason").and_then(|v| v.as_str()) != Some("AppRestart")
    }

    /// Load the profile directory from the extra file information.
    ///
    /// This also loads the following information that relies on the profile directory:
    /// * profile-specific prefs
    /// * localization strings from langpacks
    fn load_profile_directory_from_extra(&mut self, extra: &serde_json::Value) {
        let Some(profile_dir) = extra
            .get("ProfileDirectory")
            .and_then(|v| v.as_str())
            .map(PathBuf::from)
        else {
            return;
        };
        if !profile_dir.exists() {
            return;
        }

        self.prefs.update_from_profile_dir(&profile_dir);
        self.profile_dir = Some(profile_dir);

        // Update the localization information.
        if let Some(strings) = self.strings.as_mut() {
            if let Err(e) = strings.add_langpack(
                &self.prefs,
                self.profile_dir.as_deref().unwrap(),
                extra.get("useragent_locale").and_then(|v| v.as_str()),
            ) {
                log::warn!("failed to read localization information from profile: {e:#}")
            }
        }
    }

    /// Get the path to the extra file.
    ///
    /// Returns None if no dump_file is set.
    pub fn extra_file(&self) -> Option<PathBuf> {
        self.dump_file.clone().map(extra_file_for_dump_file)
    }

    /// Get the path to the memory file.
    ///
    /// Returns None if no dump_file is set or if the memory file does not exist.
    pub fn memory_file(&self) -> Option<PathBuf> {
        self.dump_file.clone().and_then(|p| {
            let p = memory_file_for_dump_file(p);
            p.exists().then_some(p)
        })
    }

    /// The path to the data directory.
    ///
    /// Panics if no data directory is set.
    pub fn data_dir(&self) -> &Path {
        self.data_dir.as_deref().unwrap()
    }

    /// The path to the dump file.
    ///
    /// Panics if no dump file is set.
    pub fn dump_file(&self) -> &Path {
        self.dump_file.as_deref().unwrap()
    }

    /// The id of the local dump file (the base filename without extension).
    ///
    /// Panics if no dump file is set.
    pub fn local_dump_id(&self) -> Cow<'_, str> {
        self.dump_file().file_stem().unwrap().to_string_lossy()
    }

    /// Move crash data to the pending folder.
    pub fn move_crash_data_to_pending(&mut self) -> anyhow::Result<()> {
        let pending_crashes_dir = self.data_dir().join("pending");
        std::fs::create_dir_all(&pending_crashes_dir).with_context(|| {
            self.build_string("crashreporter-error-creating-dir")
                .arg("path", pending_crashes_dir.display().to_string())
                .get()
        })?;

        let move_file = |from: &Path| -> anyhow::Result<PathBuf> {
            let to = pending_crashes_dir.join(from.file_name().unwrap());
            // Try to rename, but copy and remove if it fails. `rename` won't work across
            // mount points. (bug 506009)
            if let Err(e) = std::fs::rename(from, &to) {
                log::warn!("failed to move {} to {}: {e}", from.display(), to.display());
                log::info!("trying to copy and remove instead");

                std::fs::copy(from, &to).with_context(|| {
                    self.build_string("crashreporter-error-moving-path")
                        .arg("from", from.display().to_string())
                        .arg("to", to.display().to_string())
                        .get()
                })?;
                if let Err(e) = std::fs::remove_file(from) {
                    log::warn!("failed to remove {}: {e}", from.display());
                }
            }
            Ok(to)
        };

        let new_dump_file = move_file(self.dump_file())?;
        move_file(self.extra_file().unwrap().as_ref())?;
        // Failing to move the memory file is recoverable.
        if let Some(memory_file) = self.memory_file() {
            if let Err(e) = move_file(memory_file.as_ref()) {
                log::warn!("failed to move memory file: {e}");
                if let Err(e) = std::fs::remove_file(&memory_file) {
                    log::warn!("failed to remove {}: {e}", memory_file.display());
                }
            }
        }

        self.dump_file = Some(new_dump_file);

        Ok(())
    }

    /// Form the path which signals EOL for a particular version.
    pub fn version_eol_file(&self, version: &str) -> PathBuf {
        self.data_dir().join(format!("EndOfLife{version}"))
    }

    /// Return the path used to store submitted crash ids.
    pub fn submitted_crash_dir(&self) -> PathBuf {
        self.data_dir().join("submitted")
    }

    /// Delete files related to the crash report.
    pub fn delete_files(&self) {
        if !self.delete_dump {
            return;
        }

        for file in [&self.dump_file, &self.extra_file(), &self.memory_file()]
            .into_iter()
            .flatten()
        {
            if let Err(e) = std::fs::remove_file(file) {
                log::warn!("failed to remove {}: {e}", file.display());
            }
        }
    }

    /// Restart the program based on the configured restart command.
    pub fn restart_process(&self) {
        if self.restart_command.is_none() {
            // The restart button should be hidden in this case, so this error should not occur.
            log::error!("no process configured for restart");
            return;
        }

        let mut cmd = Command::new(self.restart_command.as_ref().unwrap());
        cmd.args(&self.restart_args)
            .stdin(std::process::Stdio::null())
            .stdout(std::process::Stdio::null())
            .stderr(std::process::Stdio::null());
        if let Some(xul_app_file) = &self.app_file {
            cmd.env("XUL_APP_FILE", xul_app_file);
        }
        log::debug!("restarting process: {:?}", cmd);
        if let Err(e) = cmd.spawn() {
            log::error!("failed to restart process: {e}");
        }
    }

    /// Update the log file based on the current configured data_dir.
    fn update_log_file(&self) {
        if let (Some(log_target), Some(data_dir)) = (&self.log_target, &self.data_dir) {
            log_target.set_file(&data_dir.join("submit.log"));
        }
    }

    #[cfg(all(target_os = "linux", any(not(mock), test)))]
    fn get_data_dir_root(&self, _vendor: &str) -> anyhow::Result<PathBuf> {
        let data_path = std::env::var_os("XDG_DATA_HOME")
            .map(std::path::PathBuf::from)
            .filter(|path| path.is_absolute())
            .or_else(|| {
                std::env::var_os("HOME").map(|home| {
                    std::path::PathBuf::from(home).join(".local/share")
                })
            })
            .with_context(|| self.string("crashreporter-error-no-home-dir"))?;
        Ok(data_path.into())
    }

    #[cfg(mock)]
    fn get_data_dir(&self, vendor: &str, product: &str) -> anyhow::Result<PathBuf> {
        let mut path = PathBuf::from("data_dir");
        path.push(vendor);
        path.push(product);
        path.push("Crash Reports");
        Ok(path)
    }

    #[cfg(not(mock))]
    fn get_data_dir(&self, vendor: &str, product: &str) -> anyhow::Result<PathBuf> {
        let mut data_path = self.get_data_dir_root(vendor)?;
        if std::env::var_os("FLATPAK_ID").as_deref() != Some(OsStr::new("org.mozilla.firefox")) {
            data_path.push(product.to_lowercase());
        }
        data_path.push("Crash Reports");
        Ok(data_path)
    }

}

/// Get the path of a program in the installation.
///
/// The returned path isn't guaranteed to exist.
pub fn installation_program_path<N: AsRef<OsStr>>(program: N) -> PathBuf {
    application_directory(mozbuild::config::MOZ_APP_BINDIR_FROM_LIBEXEC).join(program.as_ref())
}

/// Get the private library directory containing the Firefox installation.
pub fn installation_library_path() -> PathBuf {
    application_directory(mozbuild::config::MOZ_APP_LIBDIR_FROM_LIBEXEC)
}

/// Get the shared directory containing installation resources.
pub fn installation_resource_path() -> PathBuf {
    application_directory(mozbuild::config::MOZ_APP_DATADIR_FROM_LIBEXEC)
}

fn application_directory(relative_to_helpers: &str) -> PathBuf {
    if let Some(obj_dir) = std::env::var_os("MOZ_DEVELOPER_OBJ_DIR").filter(|p| !p.is_empty()) {
        PathBuf::from(obj_dir).join("dist/bin")
    } else {
        let executable: PathBuf = std::env::current_exe()
            .expect("failed to locate crashreporter executable")
            .into();
        executable
            .parent()
            .expect("crashreporter executable has no parent directory")
            .join(relative_to_helpers)
    }
}

/// Read the buildid from the installation.
///
/// This may fail if installation files are not found.
pub fn buildid() -> Option<&'static str> {
    static BUILDID: Lazy<Option<String>> = Lazy::new(|| {
        let section_name = buildid_section::MOZ_BUILDID_SECTION_NAME.to_str().ok()?;
        let xul_path = installation_library_path().join("libxul.so");
        #[cfg(mock)]
        let xul_path = xul_path.as_ref();
        match buildid_reader::BuildIdReader::new(&xul_path)
            .and_then(|mut reader| reader.read_string_build_id(section_name))
        {
            Ok(s) => {
                log::info!("read build id from XUL: {s}");
                Some(s)
            }
            Err(e) => {
                log::warn!("failed to read build id from XUL: {e}");
                None
            }
        }
    });
    BUILDID.as_deref()
}

#[cfg(target_os = "linux")]
pub mod linux {
    #![cfg_attr(mock, allow(unused))]

    #[cfg(mock)]
    use crate::std::mock::MockKey;
    use crate::std::{mock::mocked_static, path::Path};
    use once_cell::sync::Lazy;

    struct IsRunningUnderFlatpak {
        inner: Lazy<bool>,
    }

    impl IsRunningUnderFlatpak {
        const fn new() -> Self {
            Self {
                inner: Lazy::new(|| {
                    // https://gitlab.gnome.org/GNOME/gtk/-/blob/4300a5c609306ce77cbc8a3580c19201dccd8d13/gdk/gdk.c#L472
                    Path::new("/.flatpak-info").exists()
                }),
            }
        }
    }

    impl IsRunningUnderFlatpak {
        fn get(&self) -> bool {
            *self.inner
        }
    }

    mocked_static! {
        static IS_RUNNING_UNDER_FLATPAK: IsRunningUnderFlatpak = IsRunningUnderFlatpak::new();
        mocked type = bool;

        impl IS_RUNNING_UNDER_FLATPAK {
            fn get(&self) -> bool {
                Self.try_get(|v| *v).unwrap_or(false)
            }
        }
    }

    pub fn is_running_under_flatpak() -> bool {
        IS_RUNNING_UNDER_FLATPAK.get()
    }
}

fn env_bool<K: AsRef<OsStr>>(name: K) -> bool {
    std::env::var(name).map(|s| !s.is_empty()).unwrap_or(false)
}

fn env_path<K: AsRef<OsStr>>(name: K) -> Option<PathBuf> {
    std::env::var_os(name).map(PathBuf::from)
}

fn extra_file_for_dump_file(mut dump_file: PathBuf) -> PathBuf {
    dump_file.set_extension("extra");
    dump_file
}

fn memory_file_for_dump_file(mut dump_file: PathBuf) -> PathBuf {
    dump_file.set_extension("memory.json.gz");
    dump_file
}
