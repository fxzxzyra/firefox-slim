# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

import importlib.util
from pathlib import Path

import mozunit
import pytest
from mozbuild.frontend.context import VARIABLES, Context
from mozbuild.frontend.reader import BuildReader, MozbuildSandbox
from mozbuild.test.common import MockConfig

ROOT = Path(__file__).resolve().parents[2]


@pytest.mark.parametrize("wrap_stl", [False, True])
@pytest.mark.parametrize("wrap_system", [False, True])
def test_declared_stl_generator_outputs(tmp_path, wrap_stl, wrap_system):
    config = MockConfig(
        str(ROOT),
        extra_substs={
            "CC_TYPE": "clang",
            "MOZ_OPTIMIZE": True,
            "WRAP_STL_INCLUDES": wrap_stl,
            "WRAP_SYSTEM_INCLUDES": wrap_system,
            "COMPILE_ENVIRONMENT": False,
        },
    )
    config.topobjdir = str(tmp_path)
    sandbox = MozbuildSandbox(Context(VARIABLES, config))
    sandbox.exec_file(str(ROOT / "build/templates.mozbuild"))
    reader = BuildReader(config)
    contexts = reader.read_mozbuild(
        str(ROOT / "config/moz.build"),
        config,
        descend=False,
        metadata=sandbox.metadata,
    )
    generated = []
    for context in contexts:
        if "GENERATED_FILES" not in context:
            continue
        for outputs in context["GENERATED_FILES"]:
            if "stl.sentinel" in outputs:
                generated.append((outputs, context["GENERATED_FILES"][outputs]))
    assert len(generated) == int(wrap_stl)
    if not wrap_stl:
        return

    outputs, action = generated[0]
    script, entry = action.script.split(":")
    spec = importlib.util.spec_from_file_location(
        "stl_wrappers", ROOT / "config" / script
    )
    generator = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(generator)
    output_dir = Path(action.flags[0])
    output_dir.mkdir(parents=True)
    inputs = [str(ROOT / "config" / name) for name in action.inputs]
    getattr(generator, entry)(None, *inputs, *action.flags)

    headers = {Path(name).name for name in outputs if name != "stl.sentinel"}
    assert {p.name for p in output_dir.iterdir()} == headers
    for header in headers:
        text = (output_dir / header).read_text()
        assert f"#include_next <{header}>" in text
        assert f"#ifndef mozilla_{header}_h" in text


if __name__ == "__main__":
    mozunit.main()
