#!/bin/sh
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.
#
# This script builds the official interpreter for the python language,
# while also packing in a few default extra packages.

set -e
set -x

# Required fetch artifact
python_src=${MOZ_FETCHES_DIR}/cpython-source

# Make the compiler-rt available to clang.
env UPLOAD_DIR= $GECKO_PATH/taskcluster/scripts/misc/repack-clang.sh

# Use host gcc on Linux
export LDFLAGS="${LDFLAGS} -Wl,-rpath,\\\$ORIGIN/../.."
# Without pkg-config, Python 3.12+ only finds the ncursesw headers through the include path.
export CPPFLAGS="${CPPFLAGS} -I/usr/include/ncursesw"

# Patch Python to honor MOZPYTHONHOME instead of PYTHONHOME. That way we have a
# relocatable python for free, while not interfering with the system Python that
# already honors PYTHONHOME.
# Only rewrite the files that need it: touching the others would make the
# Makefile regenerate sources such as Modules/_blake2/blake2s_impl.c with the
# host python3, which is too old for Tools/clinic since Python 3.12.
grep -rlZ PYTHONHOME ${python_src} | xargs -0 perl -i -pe "s,PYTHONHOME,MOZPYTHONHOME,g"

# Actual build
work_dir=`pwd`
tardir=python

cd `mktemp -d`
${python_src}/configure --prefix=/${tardir} --enable-optimizations --with-lto || { exit_status=$? && cat config.log && exit $exit_status ; }
# make re-adds these to the configure-recorded flags.
# Escape $ORIGIN for make, which links the extension modules since Python 3.12.
sed -i 's/\\\$ORIGIN/\\$$ORIGIN/g' Makefile
unset CPPFLAGS LDFLAGS

export MAKEFLAGS=-j`nproc`
make
make DESTDIR=${work_dir} install
cd ${work_dir}

sysconfig_file=$(
  ls "${work_dir}/${tardir}/lib"/python3.*/*_sysconfigdata*.py 2>/dev/null \
  | head -n1
)
if [ -n "$sysconfig_file" ]; then
  cat >> "$sysconfig_file" << 'PYCODE'
import sys
build_time_vars = {
    k: v.replace("/python", sys.base_prefix) if isinstance(v, str) and v.startswith("/python") else v
    for k, v in build_time_vars.items()
}
PYCODE
fi

if ${work_dir}/python/bin/python3 -c "import sys; sys.exit(sys.version_info < (3, 12))"; then
    pip_version=24.0
else
    pip_version=23.0
fi
${work_dir}/python/bin/python3 -m pip install --upgrade pip==${pip_version}
${work_dir}/python/bin/python3 -m pip install -r ${GECKO_PATH}/build/psutil_requirements.txt -r ${GECKO_PATH}/build/zstandard_requirements.txt -r ${GECKO_PATH}/build/pyyaml_requirements.txt
${work_dir}/python/bin/python3 -c "import yaml; assert yaml.__with_libyaml__"
${work_dir}/python/bin/python3 -c "import curses"
readelf -d ${work_dir}/python/lib/python3.*/lib-dynload/_curses.*.so | grep -F '[$ORIGIN/../..]'

cp /usr/lib/$(uname -m)-linux-gnu/libffi.so.* ${work_dir}/python/lib/
cp /usr/lib/$(uname -m)-linux-gnu/libssl.so.* ${work_dir}/python/lib/
cp /usr/lib/$(uname -m)-linux-gnu/libcrypto.so.* ${work_dir}/python/lib/
cp /lib/$(uname -m)-linux-gnu/libncursesw.so.* ${work_dir}/python/lib/
cp /lib/$(uname -m)-linux-gnu/libtinfo.so.* ${work_dir}/python/lib/

$(dirname $0)/pack.sh ${tardir}
