#!/usr/bin/env python
# Documentation: https://firefox-source-docs.mozilla.org/taskcluster/partner-repacks.html

import argparse
import json
import logging
import lzma
import os
import shutil
import tarfile
import tempfile
import urllib.parse
import urllib.request
from pathlib import Path

from redo import retry

log = logging.getLogger(__name__)

PARTNERS_DIR = Path("../../workspace/partners")
ARCHIVE = "target.tar.xz"
TASKCLUSTER_ARTIFACTS = (
    os.environ.get("TASKCLUSTER_ROOT_URL", "https://firefox-ci-tc.services.mozilla.com")
    + "/api/queue/v1/task/{taskId}/artifacts"
)


def parse_repack_config(path):
    config = {}
    for line in path.read_text().splitlines():
        key, sep, value = line.partition("=")
        if sep and not key.startswith("#"):
            config[key] = value.strip("'\"")
    if config.get("linux-x86_64", "").lower() != "true":
        return None
    return config


def get_upstream_artifacts(task_ids):
    artifacts = {}
    for task_id in task_ids:
        url = TASKCLUSTER_ARTIFACTS.format(taskId=task_id)
        with retry(urllib.request.urlopen, args=(url,)) as response:
            for artifact in json.load(response)["artifacts"]:
                name = artifact["name"]
                if not name.endswith(f"/{ARCHIVE}"):
                    continue
                if name in artifacts:
                    raise ValueError(
                        f"Duplicate {name} in tasks {artifacts[name]} and {task_id}"
                    )
                artifacts[name] = task_id
    return artifacts


def download(url, dest):
    with urllib.request.urlopen(url) as response, dest.open("wb") as out:
        shutil.copyfileobj(response, out)


def get_build(artifacts, builds_dir, locale):
    prefix = "public/build" if locale == "en-US" else f"public/build/{locale}"
    name = f"{prefix}/{ARCHIVE}"
    url = TASKCLUSTER_ARTIFACTS.format(taskId=artifacts[name])
    build = builds_dir / locale / ARCHIVE
    if not build.exists():
        build.parent.mkdir(parents=True, exist_ok=True)
        partial = build.with_suffix(".part")
        retry(download, args=(f"{url}/{urllib.parse.quote(name)}", partial))
        partial.replace(build)
    return build


def copy_customizations(partner_dir, dest, config, locale, source_locale):
    autoconfig = partner_dir / "autoconfig"
    if autoconfig.exists():
        shutil.copytree(autoconfig, dest, dirs_exist_ok=True)
        # Firefox subtracts general.config.obscure_value (13 by default).
        for cfg in dest.rglob("*.cfg"):
            cfg.write_bytes(bytes((b + 13) & 0xFF for b in cfg.read_bytes()))
    for name in ("distribution", "extensions"):
        if (partner_dir / name).exists():
            shutil.copytree(partner_dir / name, dest / name, dirs_exist_ok=True)

    ini = dest / "distribution" / "distribution.ini"
    if locale != source_locale:
        with ini.open("a") as out:
            out.write(f"\n[Locale]\nlocale={locale}\n")
    if config.get("migrationWizardDisabled", "").lower() == "true":
        if "EnableProfileMigrator" not in ini.read_text():
            with ini.open("a") as out:
                out.write("\n[XRE]\nEnableProfileMigrator=0\n")


def repack(build, partner_dir, output, config, locale, source_locale):
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=output) as tmp:
        firefox = Path(tmp) / "firefox"
        firefox.mkdir()
        copy_customizations(partner_dir, firefox, config, locale, source_locale)
        # Append without extracting or rewriting the signed build's files.
        tar = Path(tmp) / "target.tar"
        with lzma.open(build) as src, tar.open("wb") as dest:
            shutil.copyfileobj(src, dest)
        with tarfile.open(tar, "a") as archive:
            archive.add(firefox, arcname="firefox")
        result = Path(tmp) / ARCHIVE
        with tar.open("rb") as src, lzma.open(
            result, "wb", preset=9 | lzma.PRESET_EXTREME
        ) as dest:
            shutil.copyfileobj(src, dest)
        result.chmod(0o644)
        result.replace(output / ARCHIVE)


def main():
    parser = argparse.ArgumentParser(description="Repack Linux Firefox archives")
    parser.add_argument("-d", "--partners-dir", type=Path, default=PARTNERS_DIR)
    parser.add_argument("-p", "--partner", action="append", dest="partners")
    parser.add_argument("-v", "--version", required=True)
    parser.add_argument("-n", "--build-number", type=int, default=1)
    parser.add_argument("--include-oem", action="store_true")
    parser.add_argument("-q", "--quiet", action="store_true")
    parser.add_argument(
        "--taskid", action="append", help="Upstream signing task ID (repeatable)"
    )
    parser.add_argument("-l", "--limit-locale", action="append", default=[])
    options = parser.parse_args()
    logging.basicConfig(level=logging.WARNING if options.quiet else logging.INFO)
    partners_dir = options.partners_dir
    if not partners_dir.is_dir():
        parser.error(f"{partners_dir} is not a directory")
    tasks = options.taskid or os.getenv("UPSTREAM_TASKIDS", "").split()
    if not tasks:
        parser.error("specify upstream tasks with --taskid or UPSTREAM_TASKIDS")

    builds_dir = (
        Path("original_builds") / options.version / f"build{options.build_number}"
    )
    output = Path("artifacts")
    if os.getenv("MOZ_AUTOMATION"):
        output = Path("/builds/worker/artifacts")
    artifacts = get_upstream_artifacts(tasks)
    selected = None
    if "REPACK_IDS" in os.environ:
        selected = set(json.loads(os.environ["REPACK_IDS"]))
    root = Path(__file__).resolve().parents[3]
    with (root / "browser/locales/l10n-changesets.json").open() as f:
        locales = set(json.load(f)) | {"en-US"}

    for path in partners_dir.rglob("repack.cfg"):
        partner = path.relative_to(partners_dir).parts[0]
        distro = path.parent.name
        if options.partners and partner not in options.partners:
            continue
        config = parse_repack_config(path)
        if not config:
            continue
        if not options.include_oem and config.get("oem", "").lower() == "true":
            continue
        for locale in config["locales"].split():
            repack_id = f"{partner}/{distro}/{locale}"
            if selected is not None and repack_id not in selected:
                continue
            if options.limit_locale and locale not in options.limit_locale:
                continue
            source_locale = config.get(f"locale.{locale}", locale)
            if source_locale not in locales or not locale.replace("-", "").isalnum():
                continue
            log.info("Repacking %s", repack_id)
            build = get_build(artifacts, builds_dir, source_locale)
            repack(build, path.parent, output / repack_id, config, locale, source_locale)
            if selected is not None:
                selected.remove(repack_id)
    if selected:
        raise ValueError(f"Missing partner repacks: {sorted(selected)}")


if __name__ == "__main__":
    main()
