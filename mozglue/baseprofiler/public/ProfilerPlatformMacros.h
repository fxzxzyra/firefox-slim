/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef PLATFORM_MACROS_H
#define PLATFORM_MACROS_H

// Define platform selection macros in a consistent way. Don't add anything
// else to this file, so it can remain freestanding. The primary factorisation
// is on (ARCH,OS) pairs ("PLATforms") but ARCH_ and OS_ macros are defined
// too, since they are sometimes convenient.
//
// Note: "GP" is short for "Gecko Profiler".

// Keep this in sync with moz.build to compile the right shared-libraries-XXX.cc

#undef GP_PLAT_x86_linux
#undef GP_PLAT_amd64_linux
#undef GP_PLAT_arm_linux
#undef GP_PLAT_arm64_linux
#undef GP_PLAT_mips64_linux
#undef GP_PLAT_loongarch64_linux
#undef GP_PLAT_riscv64_linux

#undef GP_ARCH_x86
#undef GP_ARCH_amd64
#undef GP_ARCH_arm
#undef GP_ARCH_arm64
#undef GP_ARCH_mips64
#undef GP_ARCH_loongarch64
#undef GP_ARCH_riscv64

#undef GP_OS_linux

#if defined(__linux__) && defined(__i386__)
#  define GP_PLAT_x86_linux 1
#  define GP_ARCH_x86 1
#  define GP_OS_linux 1

#elif defined(__linux__) && defined(__x86_64__)
#  define GP_PLAT_amd64_linux 1
#  define GP_ARCH_amd64 1
#  define GP_OS_linux 1

#elif defined(__linux__) && defined(__arm__)
#  define GP_PLAT_arm_linux 1
#  define GP_ARCH_arm 1
#  define GP_OS_linux 1

#elif defined(__linux__) && defined(__aarch64__)
#  define GP_PLAT_arm64_linux 1
#  define GP_ARCH_arm64 1
#  define GP_OS_linux 1

#elif defined(__linux__) && defined(__mips64)
#  define GP_PLAT_mips64_linux 1
#  define GP_ARCH_mips64 1
#  define GP_OS_linux 1

#elif defined(__linux__) && defined(__loongarch__) && (__loongarch_grlen == 64)
#  define GP_PLAT_loongarch64_linux 1
#  define GP_ARCH_loongarch64 1
#  define GP_OS_linux 1

#elif defined(__linux__) && defined(__riscv) && (__riscv_xlen == 64)
#  define GP_PLAT_riscv64_linux 1
#  define GP_ARCH_riscv64 1
#  define GP_OS_linux 1

#endif

#endif /* ndef PLATFORM_MACROS_H */
