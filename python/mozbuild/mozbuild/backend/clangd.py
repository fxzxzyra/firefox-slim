# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this file,
# You can obtain one at http://mozilla.org/MPL/2.0/.

# This module provides a backend for `clangd` in order to have support for
# code completion, compile errors, go-to-definition and more.
# It is based on `database.py` with the difference that we don't generate
# an unified `compile_commands.json` but we generate a per file basis `arguments` in
# `objdir/clangd/compile_commands.json`

import os
import shutil

import mozpack.path as mozpath

from mozbuild.compilation.database import CompileDBBackend


def find_vscode_or_vscodium_cmd(ide):
    if ide not in {"vscode", "vscodium"}:
        return None

    # Prefer the requested editor's launcher, including remote shells.
    launcher = "code" if ide == "vscode" else "codium"
    path = shutil.which(launcher)
    if path is None:
        path = shutil.which(launcher, path="/usr/local/bin:/snap/bin:/usr/bin")
    if path is None and ide == "vscode":
        path = shutil.which("code-insiders", path="/usr/bin")
    return [path] if path else None


class ClangdBackend(CompileDBBackend):
    """
    Configuration that generates the backend for clangd, it is used with `clangd`
    extension for vscode
    """

    def _init(self):
        CompileDBBackend._init(self)

    def _get_compiler_args(self, cenv, canonical_suffix):
        compiler_args = super()._get_compiler_args(cenv, canonical_suffix)
        if compiler_args is None:
            return None

        # A compiler wrapper (ccache and/or --with-compiler-wrapper) is
        # prepended to the compiler invocation, but clangd treats the leading
        # token as the driver and misparses the rest of the command, so strip
        # the whole wrapper prefix.
        wrapper = list(self.environment.substs.get("COMPILER_WRAPPER", []))
        if wrapper and compiler_args[: len(wrapper)] == wrapper:
            del compiler_args[: len(wrapper)]
        return compiler_args

    def _build_cmd(self, cmd, filename, unified):
        cmd = list(cmd)

        cmd.append(filename)

        return cmd

    def _outputfile_path(self):
        clangd_cc_path = os.path.join(self.environment.topobjdir, "clangd")

        if not os.path.exists(clangd_cc_path):
            os.mkdir(clangd_cc_path)

        # Output the database (a JSON file) to objdir/clangd/compile_commands.json
        return mozpath.join(clangd_cc_path, "compile_commands.json")

    def _process_unified_sources(self, obj):
        self._process_unified_sources_without_mapping(obj)
