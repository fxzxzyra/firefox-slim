# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import shutil
import threading
from pathlib import Path

from mach.decorators import Command, CommandArgument, SubCommand

STORYBOOK_DIR = Path("browser/components/storybook")


@Command(
    "storybook",
    category="misc",
    description="Start the Storybook server and launch the site in a local build of Firefox. This will install npm dependencies, if necessary.",
)
@CommandArgument(
    "--no-open",
    action="store_true",
    help="Start the Storybook server without opening a local Firefox build.",
)
def storybook_server(command_context, no_open=False):
    if status := ensure_env(command_context):
        return status
    launcher = None
    if not no_open:
        # Give the server time to start before opening the browser.
        launcher = threading.Timer(5, storybook_launch, args=(command_context,))
        launcher.start()
    try:
        return run_npm(command_context, args=["run", "storybook"])
    finally:
        if launcher:
            launcher.cancel()


@SubCommand(
    "storybook",
    "build",
    description="Build the Storybook for export.",
)
def storybook_build(command_context):
    if status := ensure_env(command_context):
        return status
    return run_npm(command_context, args=["run", "build-storybook"])


@SubCommand(
    "storybook",
    "upgrade",
    description="Upgrade all storybook dependencies to latest of ranges in package.json",
)
def storybook_upgrade(command_context):
    modules = STORYBOOK_DIR / "node_modules"
    if modules.is_symlink():
        modules.unlink()
    elif modules.exists():
        shutil.rmtree(modules)
    (STORYBOOK_DIR / "package-lock.json").unlink(missing_ok=True)
    return run_npm(command_context, args=["install"])


@SubCommand(
    "storybook", "launch", description="Launch the Storybook site in your local build."
)
def storybook_launch(command_context):
    return run_mach(
        command_context,
        "run",
        argv=["http://localhost:5703"],
        setpref=[
            "svg.context-properties.content.enabled=true",
            "layout.forms.input-type-search.enabled=true",
            "layout.forms.reveal-password-button.enabled=true",
        ],
    )


def run_mach(command_context, cmd, **kwargs):
    return command_context._mach_context.commands.dispatch(
        cmd, command_context._mach_context, **kwargs
    )


def run_npm(command_context, args):
    return run_mach(
        command_context, "npm", args=[*args, f"--prefix={STORYBOOK_DIR}"]
    )


def ensure_env(command_context):
    print("Checking installed npm dependencies")
    if run_npm(command_context, args=["ls"]):
        print("Installing missing npm dependencies")
        if status := run_npm(command_context, args=["ci"]):
            return status

    print("Build ChromeMap backend")
    if status := run_mach(command_context, "build-backend", backend=["ChromeMap"]):
        return status
    source = Path(command_context.topobjdir) / "chrome-map.json"
    target = STORYBOOK_DIR / ".storybook" / "chrome-map.js"
    data = source.read_text(encoding="utf-8")
    target.write_text(f"module.exports = {data};", encoding="utf-8")
    return 0
