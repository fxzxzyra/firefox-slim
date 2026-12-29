/*
 * Copyright 2014 Mozilla Foundation
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

#include "wasm/WasmSignalHandlers.h"

#include "mozilla/Atomics.h"
#include "mozilla/Casting.h"
#include "mozilla/ThreadLocal.h"

#include "vm/JitActivation.h"  // js::jit::JitActivation
#include "vm/JSContext.h"      // TlsContext
#include "vm/Realm.h"
#include "vm/Runtime.h"
#include "wasm/WasmCode.h"
#include "wasm/WasmInstance.h"

#include <pthread.h>
#include <signal.h>
#include <ucontext.h>

using namespace js;
using namespace js::wasm;

#if !defined(JS_CODEGEN_NONE)

// Linux exposes the interrupted registers in ucontext_t. Use the host
// architecture here even when running under a JIT simulator.
#  if defined(__x86_64__)
#    define PC_sig(p) ((p)->uc_mcontext.gregs[REG_RIP])
#    define FP_sig(p) ((p)->uc_mcontext.gregs[REG_RBP])
#    define SP_sig(p) ((p)->uc_mcontext.gregs[REG_RSP])
#  elif defined(__i386__)
#    define PC_sig(p) ((p)->uc_mcontext.gregs[REG_EIP])
#    define FP_sig(p) ((p)->uc_mcontext.gregs[REG_EBP])
#    define SP_sig(p) ((p)->uc_mcontext.gregs[REG_ESP])
#  elif defined(__arm__)
#    define FP_sig(p) ((p)->uc_mcontext.arm_fp)
#    define SP_sig(p) ((p)->uc_mcontext.arm_sp)
#    define LR_sig(p) ((p)->uc_mcontext.arm_lr)
#    define PC_sig(p) ((p)->uc_mcontext.arm_pc)
#  elif defined(__aarch64__)
#    define PC_sig(p) ((p)->uc_mcontext.pc)
#    define FP_sig(p) ((p)->uc_mcontext.regs[29])
#    define SP_sig(p) ((p)->uc_mcontext.sp)
#    define LR_sig(p) ((p)->uc_mcontext.regs[30])
#  elif defined(__mips__)
#    define PC_sig(p) ((p)->uc_mcontext.pc)
#    define FP_sig(p) ((p)->uc_mcontext.gregs[30])
#    define SP_sig(p) ((p)->uc_mcontext.gregs[29])
#    define LR_sig(p) ((p)->uc_mcontext.gregs[31])
#  elif defined(__ppc64__) || defined(__PPC64__) || defined(__ppc64le__) || \
      defined(__PPC64LE__)
#    define PC_sig(p) ((p)->uc_mcontext.gp_regs[32])
#    define SP_sig(p) ((p)->uc_mcontext.gp_regs[1])
#    define FP_sig(p) ((p)->uc_mcontext.gp_regs[1])
#  elif defined(__loongarch__)
#    define PC_sig(p) ((p)->uc_mcontext.__pc)
#    define FP_sig(p) ((p)->uc_mcontext.__gregs[22])
#    define SP_sig(p) ((p)->uc_mcontext.__gregs[3])
#    define LR_sig(p) ((p)->uc_mcontext.__gregs[1])
#  elif defined(__riscv)
#    define PC_sig(p) ((p)->uc_mcontext.__gregs[REG_PC])
#    define FP_sig(p) ((p)->uc_mcontext.__gregs[REG_S0])
#    define SP_sig(p) ((p)->uc_mcontext.__gregs[REG_SP])
#    define LR_sig(p) ((p)->uc_mcontext.__gregs[REG_RA])
#  elif defined(__sparc__) && defined(__arch64__)
#    define PC_sig(p) ((p)->uc_mcontext.mc_gregs[MC_PC])
#    define FP_sig(p) ((p)->uc_mcontext.mc_fp)
#    define SP_sig(p) ((p)->uc_mcontext.mc_i7)
#  endif

static void SetContextPC(ucontext_t* context, uint8_t* pc) {
#  ifdef PC_sig
  *mozilla::BitwiseCast<uint8_t**>(&PC_sig(context)) = pc;
#  else
  MOZ_CRASH();
#  endif
}

static uint8_t* ContextToPC(ucontext_t* context) {
#  ifdef PC_sig
  return mozilla::BitwiseCast<uint8_t*>(PC_sig(context));
#  else
  MOZ_CRASH();
#  endif
}

static uint8_t* ContextToFP(ucontext_t* context) {
#  ifdef FP_sig
  return mozilla::BitwiseCast<uint8_t*>(FP_sig(context));
#  else
  MOZ_CRASH();
#  endif
}

static uint8_t* ContextToSP(ucontext_t* context) {
#  ifdef SP_sig
  return mozilla::BitwiseCast<uint8_t*>(SP_sig(context));
#  else
  MOZ_CRASH();
#  endif
}

#  ifdef LR_sig
static uint8_t* ContextToLR(ucontext_t* context) {
  return mozilla::BitwiseCast<uint8_t*>(LR_sig(context));
}
#  endif

static JS::ProfilingFrameIterator::RegisterState ToRegisterState(
    ucontext_t* context) {
  JS::ProfilingFrameIterator::RegisterState state;
  state.fp = ContextToFP(context);
  state.pc = ContextToPC(context);
  state.sp = ContextToSP(context);
#  ifdef LR_sig
  state.lr = ContextToLR(context);
#  else
  state.lr = (void*)UINTPTR_MAX;
#  endif
  return state;
}

// =============================================================================
// All signals/exceptions funnel down to this one trap-handling function which
// tests whether the pc is in a wasm module and, if so, whether there is
// actually a trap expected at this pc. These tests both avoid real bugs being
// silently converted to wasm traps and provides the trapping wasm bytecode
// offset we need to report in the error.
//
// A fault in the trap handler must be reported like any other crash.
// SA_NODEFER allows nested signals, so use a thread-local guard to forward
// a second fault to the previous handler.
// =============================================================================

static MOZ_THREAD_LOCAL(bool) sAlreadyHandlingTrap;

struct AutoHandlingTrap {
  AutoHandlingTrap() {
    MOZ_ASSERT(!sAlreadyHandlingTrap.get());
    sAlreadyHandlingTrap.set(true);
  }

  ~AutoHandlingTrap() {
    MOZ_ASSERT(sAlreadyHandlingTrap.get());
    sAlreadyHandlingTrap.set(false);
  }
};

[[nodiscard]] static bool HandleTrap(ucontext_t* context, uint8_t* faultAddr,
                                     JSContext* assertCx) {
  MOZ_ASSERT(sAlreadyHandlingTrap.get());

  uint8_t* pc = ContextToPC(context);
  const CodeBlock* codeBlock = LookupCodeBlock(pc);
  if (!codeBlock) {
    return false;
  }

  Trap trap;
  TrapSite trapSite;
  if (!codeBlock->lookupTrap(pc, &trap, &trapSite)) {
    return false;
  }

  // We have a safe, expected wasm trap, so fp is well-defined to be a Frame*.
  // For the first sanity check, the Trap::IndirectCallBadSig special case is
  // due to this trap occurring in the indirect call prologue, while fp points
  // to the caller's Frame which can be in a different Module. In any case,
  // though, the containing JSContext is the same.

  auto* frame = reinterpret_cast<Frame*>(ContextToFP(context));
  Instance* instance = GetNearestEffectiveInstance(frame);
  MOZ_RELEASE_ASSERT(&instance->code() == codeBlock->code ||
                     trap == Trap::IndirectCallBadSig);

  // For OutOfBounds triggered by a memory fault (faultAddr != nullptr), verify
  // the address is actually within a wasm memory's mapped region. This catches
  // bugs where an unrelated fault at an arbitrary address would otherwise be
  // silently swallowed as an OOB. When faultAddr is null (explicit trap
  // instruction, e.g. from an inlined bounds check), skip validation.
  uint32_t faultMemoryIndex = 0;
  uint64_t faultByteOffset = 0;
  if (trap == Trap::OutOfBounds && faultAddr) {
    if (!instance->memoryAccessInMappedRegion(faultAddr, &faultMemoryIndex,
                                              &faultByteOffset)) {
      return false;
    }
  }

  // Ensure the active FP has a valid instance pointer that the trap stub can
  // use.
  ((FrameWithInstances*)frame)->setCalleeInstance(instance);

  JSContext* cx =
      instance->realm()->runtimeFromAnyThread()->mainContextFromAnyThread();
  MOZ_RELEASE_ASSERT(!assertCx || cx == assertCx);

  // JitActivation::startWasmTrap() stores enough register state from the
  // point of the trap to allow stack unwinding or resumption, both of which
  // will call finishWasmTrap().
  jit::JitActivation* activation = cx->activation()->asJit();
  activation->startWasmTrap(trap, trapSite, ToRegisterState(context));
  if (trap == Trap::OutOfBounds && faultAddr) {
    activation->setWasmTrapFaultInfo(faultMemoryIndex, faultByteOffset);
  }
  SetContextPC(context, codeBlock->code->trapCode());
  return true;
}

#  if defined(__mips__) || defined(__loongarch__)
static const uint32_t kWasmTrapSignal = SIGFPE;
#  else
static const uint32_t kWasmTrapSignal = SIGILL;
#  endif

static struct sigaction sPrevSEGVHandler;
static struct sigaction sPrevSIGBUSHandler;
static struct sigaction sPrevWasmTrapHandler;

typedef void (*sa_sigaction_t)(int, siginfo_t*, void*);

// See the uses below for more context. We need to cast the SIG_DFL/SIG_IGN
// sentinel values to check to see if they're in the sa_sigaction field (which
// may or may not be in a union with the sa_handler field).
#  define SIG_ACTION_DFL ((sa_sigaction_t)SIG_DFL)
#  define SIG_ACTION_IGN ((sa_sigaction_t)SIG_IGN)

static void WasmTrapHandler(int signum, siginfo_t* info, void* context) {
  if (!sAlreadyHandlingTrap.get()) {
    AutoHandlingTrap aht;
    MOZ_RELEASE_ASSERT(signum == SIGSEGV || signum == SIGBUS ||
                       signum == kWasmTrapSignal);
    uint8_t* faultAddr = nullptr;
    if (signum == SIGSEGV || signum == SIGBUS) {
      faultAddr = (uint8_t*)info->si_addr;
    }
    JSContext* cx = TlsContext.get();  // Cold signal handling code
    if (HandleTrap(static_cast<ucontext_t*>(context), faultAddr, cx)) {
      return;
    }
  }

  struct sigaction* previousSignal = nullptr;
  switch (signum) {
    case SIGSEGV:
      previousSignal = &sPrevSEGVHandler;
      break;
    case SIGBUS:
      previousSignal = &sPrevSIGBUSHandler;
      break;
    case kWasmTrapSignal:
      previousSignal = &sPrevWasmTrapHandler;
      break;
  }
  MOZ_ASSERT(previousSignal);

  // This signal is not for any wasm code we expect, so we need to forward
  // the signal to the next handler. If there is no next handler (SIG_IGN or
  // SIG_DFL), then it's time to crash. To do this, we set the signal back to
  // its original disposition and return. This will cause the faulting op to
  // be re-executed which will crash in the normal way. The advantage of
  // doing this to calling _exit() is that we remove ourselves from the crash
  // stack which improves crash reports. If there is a next handler, call it.
  // It will either crash synchronously, fix up the instruction so that
  // execution can continue and return, or trigger a crash by returning the
  // signal to it's original disposition and returning.
  //
  // Note: the order of these tests matter.
  //
  // POSIX specifies that if SA_SIGINFO is set, then sa_sigaction should be
  // called instead of sa_handler. However, it appears that the flag can be set
  // even when sa_sigaction is not a valid function pointer but instead one of
  // the SIG_DFL/SIG_IGN sentinel values. In this case, we should not call the
  // function, but fallthrough.
  if ((previousSignal->sa_flags & SA_SIGINFO) &&
      previousSignal->sa_sigaction != SIG_ACTION_DFL &&
      previousSignal->sa_sigaction != SIG_ACTION_IGN) {
    previousSignal->sa_sigaction(signum, info, context);
  } else if (previousSignal->sa_handler == SIG_DFL ||
             previousSignal->sa_handler == SIG_IGN) {
    sigaction(signum, previousSignal, nullptr);
  } else {
    previousSignal->sa_handler(signum);
  }
}

static mozilla::Atomic<bool, mozilla::ReleaseAcquire> sSignalHandlersInstalled{
    false};

static void InstallSignalHandlers() {
  sAlreadyHandlingTrap.infallibleInit();

  // Forward nested faults to the previous handler without blocking the signal.
  struct sigaction action = {};
  action.sa_flags = SA_SIGINFO | SA_NODEFER | SA_ONSTACK;
  action.sa_sigaction = WasmTrapHandler;
  sigemptyset(&action.sa_mask);
  if (sigaction(SIGSEGV, &action, &sPrevSEGVHandler)) {
    MOZ_CRASH("unable to install segv handler");
  }
#  if defined(JS_CODEGEN_ARM)
  if (sigaction(SIGBUS, &action, &sPrevSIGBUSHandler)) {
    MOZ_CRASH("unable to install sigbus handler");
  }
#  endif
  if (sigaction(kWasmTrapSignal, &action, &sPrevWasmTrapHandler)) {
    MOZ_CRASH("unable to install wasm trap handler");
  }
  sSignalHandlersInstalled = true;
}
#endif  // !JS_CODEGEN_NONE

void wasm::EnsureProcessSignalHandlers() {
#ifndef JS_CODEGEN_NONE
  static pthread_once_t once = PTHREAD_ONCE_INIT;
  MOZ_RELEASE_ASSERT(pthread_once(&once, InstallSignalHandlers) == 0);
#endif
}

bool wasm::SignalHandlersInstalled() {
#ifdef JS_CODEGEN_NONE
  return false;
#else
  return sSignalHandlersInstalled;
#endif
}

bool wasm::MemoryAccessTraps(const RegisterState& regs, uint8_t* addr,
                             uint32_t numBytes, uint8_t** newPC) {
#ifdef JS_CODEGEN_NONE
  return false;
#else
  const wasm::CodeBlock* codeBlock = wasm::LookupCodeBlock(regs.pc);
  if (!codeBlock) {
    return false;
  }

  Trap trap;
  TrapSite trapSite;
  if (!codeBlock->code->lookupTrap(regs.pc, &trap, &trapSite)) {
    return false;
  }
  switch (trap) {
    case Trap::OutOfBounds:
      break;
    case Trap::NullPointerDereference:
    case Trap::BadCast:
      if ((uintptr_t)addr >= NullPtrGuardSize) {
        return false;
      }
      break;
#  ifdef WASM_HAS_HEAPREG
    case Trap::IndirectCallToNull:
      // Null pointer plus the appropriate offset.
      if (addr !=
          reinterpret_cast<uint8_t*>(wasm::Instance::offsetOfMemory0Base())) {
        return false;
      }
      break;
#  endif
    default:
      return false;
  }

  // This is a safe and expected wasm trap. This guarantees that FP is pointing
  // at a wasm frame.
  FrameWithInstances* frame = (FrameWithInstances*)(regs.fp);
  Instance& instance = *GetNearestEffectiveInstance(frame);
  MOZ_ASSERT(&instance.code() == codeBlock->code);

  // Ensure the active FP has a valid instance pointer that the trap stub can
  // use.
  frame->setCalleeInstance(&instance);

  uint32_t faultMemoryIndex = 0;
  uint64_t faultByteOffset = 0;
  switch (trap) {
    case Trap::OutOfBounds:
      if (!instance.memoryAccessInGuardRegion((uint8_t*)addr, numBytes)) {
        return false;
      }
      MOZ_ALWAYS_TRUE(instance.memoryAccessInMappedRegion(
          (uint8_t*)addr, &faultMemoryIndex, &faultByteOffset));
      break;
    case Trap::NullPointerDereference:
    case Trap::BadCast:
#  ifdef WASM_HAS_HEAPREG
    case Trap::IndirectCallToNull:
#  endif
      break;
    default:
      MOZ_CRASH("Should not happen");
  }

  JSContext* cx = TlsContext.get();  // Cold simulator helper function
  jit::JitActivation* activation = cx->activation()->asJit();
  activation->startWasmTrap(trap, trapSite, regs);
  if (trap == Trap::OutOfBounds) {
    activation->setWasmTrapFaultInfo(faultMemoryIndex, faultByteOffset);
  }
  *newPC = codeBlock->code->trapCode();
  return true;
#endif
}

bool wasm::HandleIllegalInstruction(const RegisterState& regs,
                                    uint8_t** newPC) {
#ifdef JS_CODEGEN_NONE
  return false;
#else
  const wasm::CodeBlock* codeBlock = wasm::LookupCodeBlock(regs.pc);
  if (!codeBlock) {
    return false;
  }

  Trap trap;
  TrapSite trapSite;
  if (!codeBlock->code->lookupTrap(regs.pc, &trap, &trapSite)) {
    return false;
  }

  // This is a safe and expected wasm trap. This guarantees that FP is pointing
  // at a wasm frame.
  FrameWithInstances* frame = (FrameWithInstances*)(regs.fp);
  Instance& instance = *GetNearestEffectiveInstance(frame);
  MOZ_ASSERT(&instance.code() == codeBlock->code);

  // Ensure the active FP has a valid instance pointer that the trap stub can
  // use.
  frame->setCalleeInstance(&instance);

  JSContext* cx = TlsContext.get();  // Cold simulator helper function
  jit::JitActivation* activation = cx->activation()->asJit();
  activation->startWasmTrap(trap, trapSite, regs);
  *newPC = codeBlock->code->trapCode();
  return true;
#endif
}
