/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

// Exercise the poison address selected by MFBT alongside accessible and
// inaccessible control pages. Each access runs in a separate child process.

#include <errno.h>
#include <inttypes.h>
#include <signal.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/mman.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <unistd.h>

#include "mozilla/Poison.h"

#define SIZxPTR ((int)(sizeof(uintptr_t) * 2))

/* This program assumes that a whole number of return instructions fit into
 * 32 bits, and that 32-bit alignment is sufficient for a branch destination.
 * For architectures where this is not true, fiddling with RETURN_INSTR_TYPE
 * can be enough.
 */

#if defined __i386__ || defined __x86_64__ || defined __i386 || \
    defined __x86_64
#  define RETURN_INSTR 0xC3C3C3C3 /* ret; ret; ret; ret */

#elif defined __arm__
#  define RETURN_INSTR 0xE12FFF1E /* bx lr */

#elif defined _ARCH_PPC || defined _ARCH_PWR || defined _ARCH_PWR2
#  define RETURN_INSTR 0x4E800020 /* blr */

#elif defined __m68k__
#  define RETURN_INSTR 0x4E754E75 /* rts; rts */

#elif defined __riscv
#  define RETURN_INSTR 0x80828082 /* ret; ret */

#elif defined __sparc || defined __sparcv9
#  define RETURN_INSTR 0x81c3e008 /* retl */

#elif defined __alpha
#  define RETURN_INSTR 0x6bfa8001 /* ret */

#elif defined __hppa
#  define RETURN_INSTR 0xe840c002 /* bv,n r0(rp) */

#elif defined __mips
#  define RETURN_INSTR 0x03e00008 /* jr ra */

#  ifdef __MIPSEL
/* On mipsel, jr ra needs to be followed by a nop.
   0x03e00008 as a 64 bits integer just does that */
#    define RETURN_INSTR_TYPE uint64_t
#  endif

#elif defined __s390__
#  define RETURN_INSTR 0x07fe0000 /* br %r14 */

#elif defined __sh__
#  define RETURN_INSTR 0x0b000b00 /* rts; rts */

#elif defined __aarch64__
#  define RETURN_INSTR 0xd65f03c0 /* ret */

#elif defined __loongarch64
#  define RETURN_INSTR 0x4c000020 /* jirl zero, ra, 0 */

#elif defined __ia64
struct ia64_instr {
  uint32_t mI[4];
};
static const ia64_instr _return_instr = {
    {0x00000011, 0x00000001, 0x80000200, 0x00840008}}; /* br.ret.sptk.many b0 */

#  define RETURN_INSTR _return_instr
#  define RETURN_INSTR_TYPE ia64_instr

#else
#  error "Need return instruction for this architecture"
#endif

#ifndef RETURN_INSTR_TYPE
#  define RETURN_INSTR_TYPE uint32_t
#endif

static uintptr_t gPageSize;

static void* ReserveRegion(bool aAccessible) {
  int prot = aAccessible ? PROT_READ | PROT_WRITE : PROT_NONE;
  return mmap(nullptr, gPageSize, prot,
              MAP_PRIVATE | MAP_ANONYMOUS, -1, 0);
}

/* The "positive control" area confirms that we can allocate a page with the
 * proper characteristics.
 */
static uintptr_t ReservePositiveControl() {
  void* result = ReserveRegion(false);
  if (result == MAP_FAILED) {
    printf("ERROR | allocating positive control | %s\n", strerror(errno));
    return 0;
  }
  printf("INFO | positive control allocated at 0x%.*" PRIxPTR "\n", SIZxPTR,
         (uintptr_t)result);
  return (uintptr_t)result;
}

/* The "negative control" area confirms that our probe logic does detect a
 * page that is readable, writable, or executable.
 */
static uintptr_t ReserveNegativeControl() {
  void* result = ReserveRegion(true);
  if (result == MAP_FAILED) {
    printf("ERROR | allocating negative control | %s\n", strerror(errno));
    return 0;
  }

  // Fill the page with return instructions.
  RETURN_INSTR_TYPE* p = reinterpret_cast<RETURN_INSTR_TYPE*>(result);
  RETURN_INSTR_TYPE* limit = reinterpret_cast<RETURN_INSTR_TYPE*>(
      reinterpret_cast<char*>(result) + gPageSize);
  while (p < limit) {
    *p++ = RETURN_INSTR;
  }

  // Now mark it executable as well as readable and writable.
  if (mprotect(result, gPageSize, PROT_READ | PROT_WRITE | PROT_EXEC)) {
    printf("ERROR | making negative control executable | %s\n", strerror(errno));
    munmap(result, gPageSize);
    return 0;
  }

  printf("INFO | negative control allocated at 0x%.*" PRIxPTR "\n", SIZxPTR,
         (uintptr_t)result);
  return (uintptr_t)result;
}

static void JumpTo(uintptr_t aOpaddr) {
#ifdef __ia64
  struct func_call {
    uintptr_t mFunc;
    uintptr_t mGp;
  } call = {
      aOpaddr,
  };
  ((void (*)())&call)();
#else
  ((void (*)())aOpaddr)();
#endif
}

/* Test each page.  */
static bool TestPage(const char* aPageLabel, uintptr_t aPageAddr,
                     bool aShouldSucceed) {
  const char* oplabel;
  uintptr_t opaddr;

  bool failed = false;
  for (unsigned int test = 0; test < 3; test++) {
    switch (test) {
        // The execute test must be done before the write test, because the
        // write test will clobber memory at the target address.
      case 0:
        oplabel = "reading";
        opaddr = aPageAddr + gPageSize / 2 - 1;
        break;
      case 1:
        oplabel = "executing";
        opaddr = aPageAddr + gPageSize / 2;
        break;
      case 2:
        oplabel = "writing";
        opaddr = aPageAddr + gPageSize / 2 - 1;
        break;
      default:
        abort();
    }

    pid_t pid = fork();
    if (pid == -1) {
      printf("ERROR | %s %s | fork=%s\n", oplabel, aPageLabel, strerror(errno));
      exit(2);
    } else if (pid == 0) {
      volatile unsigned char scratch;
      switch (test) {
        case 0:
          scratch = *(volatile unsigned char*)opaddr;
          break;
        case 1:
          JumpTo(opaddr);
          break;
        case 2:
          *(volatile unsigned char*)opaddr = 0;
          break;
        default:
          abort();
      }
      (void)scratch;
      _exit(0);
    } else {
      int status;
      if (waitpid(pid, &status, 0) != pid) {
        printf("ERROR | %s %s | wait=%s\n", oplabel, aPageLabel, strerror(errno));
        exit(2);
      }

      if (WIFEXITED(status) && WEXITSTATUS(status) == 0) {
        if (aShouldSucceed) {
          printf("TEST-PASS | %s %s\n", oplabel, aPageLabel);
        } else {
          printf("TEST-UNEXPECTED-FAIL | %s %s | unexpected successful exit\n",
                 oplabel, aPageLabel);
          failed = true;
        }
      } else if (WIFEXITED(status)) {
        printf("ERROR | %s %s | unexpected exit code %d\n", oplabel, aPageLabel,
               WEXITSTATUS(status));
        exit(2);
      } else if (WIFSIGNALED(status)) {
        if (aShouldSucceed ||
            (WTERMSIG(status) != SIGSEGV && WTERMSIG(status) != SIGBUS)) {
          printf("TEST-UNEXPECTED-FAIL | %s %s | unexpected signal %d\n",
                 oplabel, aPageLabel, WTERMSIG(status));
          failed = true;
        } else {
          printf("TEST-PASS | %s %s | signal %d (as expected)\n", oplabel,
                 aPageLabel, WTERMSIG(status));
        }
      } else {
        printf("ERROR | %s %s | unexpected exit status %d\n", oplabel,
               aPageLabel, status);
        exit(2);
      }
    }
  }
  return failed;
}

int main() {
  long pageSize = sysconf(_SC_PAGESIZE);
  if (pageSize <= 0) {
    return 2;
  }
  gPageSize = pageSize;
  if (!gMozillaPoisonBase || gMozillaPoisonSize != gPageSize ||
      gMozillaPoisonBase % gPageSize != 0 ||
      mozPoisonValue() != gMozillaPoisonBase + gPageSize / 2 - 1) {
    printf("ERROR | invalid poison region or fill value\n");
    return 2;
  }

  uintptr_t ncontrol = ReserveNegativeControl();
  uintptr_t pcontrol = ReservePositiveControl();
  if (!ncontrol || !pcontrol) {
    return 2;
  }

  bool failed = TestPage("negative control", ncontrol, true);
  failed |= TestPage("positive control", pcontrol, false);
  failed |= TestPage("poison area", gMozillaPoisonBase, false);
  return failed ? 1 : 0;
}
