/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at https://mozilla.org/MPL/2.0/. */

use mozbuild::config;
use std::{
    ffi::OsStr,
    fs::{self, File},
    io::{self, Write},
    path::PathBuf,
};

/// Initialize logging
pub(crate) fn init() {
    let user_app_data_dir = user_app_data_dir(
        dirs::data_dir(),
        std::env::var_os("FLATPAK_ID").as_deref(),
    );
    let log_target = make_log_target(user_app_data_dir, config::MOZ_UPDATE_CHANNEL);

    env_logger::builder()
        .filter_level(log::LevelFilter::Warn)
        .parse_env(
            env_logger::Env::new()
                .filter("CRASH_HELPER_LOG")
                .write_style("CRASH_HELPER_LOG_STYLE"),
        )
        .target(env_logger::fmt::Target::Pipe(log_target))
        .init();
}

fn user_app_data_dir(
    data_directory: Option<PathBuf>,
    flatpak_id: Option<&OsStr>,
) -> Option<PathBuf> {
    let mut data_path = data_directory?;
    if flatpak_id != Some(OsStr::new("org.mozilla.firefox")) {
        data_path.push(config::MOZ_APP_NAME);
    }
    Some(data_path)
}

fn make_log_target(
    log_directory: Option<PathBuf>,
    update_channel: &str,
) -> Box<dyn Write + Send + 'static> {
    if let Some(log_directory) = log_directory.map(|path| path.join("Crash Reports")) {
        if fs::create_dir_all(&log_directory).is_ok() {
            if let Ok(log) = File::create(log_directory.join(log_file_name(update_channel))) {
                return Box::new(log);
            }
        }
    }

    Box::new(io::stderr())
}

// The log is truncated on every start so that it only holds the errors of the
// latest run. Its name includes the update channel so that builds from
// different channels sharing the same data directory don't overwrite each
// other's log.
fn log_file_name(update_channel: &str) -> String {
    format!("{}-{}.log", env!("CARGO_PKG_NAME"), update_channel)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn application_namespace_matches_flatpak_scope() {
        let directory = PathBuf::from("/configured/data");
        for flatpak in [None, Some(OsStr::new("org.example.other"))] {
            assert_eq!(
                user_app_data_dir(Some(directory.clone()), flatpak),
                Some(directory.join(config::MOZ_APP_NAME))
            );
        }
        assert_eq!(
            user_app_data_dir(
                Some(directory.clone()),
                Some(OsStr::new("org.mozilla.firefox"))
            ),
            Some(directory)
        );
        assert_eq!(user_app_data_dir(None, None), None);
    }

    fn create_test_directory(name: &str) -> PathBuf {
        let directory = std::env::temp_dir().join(format!("{name}_{}", uuid::Uuid::new_v4()));
        fs::create_dir(&directory).unwrap();
        directory
    }

    #[test]
    fn log_file_is_truncated_on_start() {
        let directory = create_test_directory("crash_helper_truncate");

        for line in ["first\n", "second\n"] {
            let mut log = make_log_target(Some(directory.clone()), "nightly");
            log.write_all(line.as_bytes()).unwrap();
            log.flush().unwrap();
        }
        let path = directory
            .join("Crash Reports")
            .join("crash_helper_server-nightly.log");
        assert_eq!(fs::read_to_string(&path).unwrap(), "second\n");

        fs::remove_dir_all(&directory).unwrap();
    }

    #[test]
    fn log_files_of_other_channels_are_kept() {
        let directory = create_test_directory("crash_helper_channels");

        let mut release_log = make_log_target(Some(directory.clone()), "release");
        release_log.write_all(b"release error\n").unwrap();
        release_log.flush().unwrap();
        drop(release_log);

        for line in ["first nightly run\n", "second nightly run\n"] {
            let mut nightly_log = make_log_target(Some(directory.clone()), "nightly");
            nightly_log.write_all(line.as_bytes()).unwrap();
            nightly_log.flush().unwrap();
        }

        let crash_reports = directory.join("Crash Reports");
        assert_eq!(
            fs::read_to_string(crash_reports.join("crash_helper_server-release.log")).unwrap(),
            "release error\n"
        );
        assert_eq!(
            fs::read_to_string(crash_reports.join("crash_helper_server-nightly.log")).unwrap(),
            "second nightly run\n"
        );

        fs::remove_dir_all(&directory).unwrap();
    }
}
