/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "GLContextProvider.h"
#include "mozilla/gfx/gfxVars.h"

namespace mozilla::gl {

using namespace mozilla::gfx;
using namespace mozilla::widget;

already_AddRefed<GLContext> GLContextProviderLinux::CreateForCompositorWidget(
    CompositorWidget* aCompositorWidget, bool aHardwareWebRender,
    bool aForceAccelerated) {
#ifdef MOZ_X11
  if (!gfxVars::UseEGL()) {
    return GLContextProviderGLX::CreateForCompositorWidget(
        aCompositorWidget, aHardwareWebRender, aForceAccelerated);
  }
#endif
  return GLContextProviderEGL::CreateForCompositorWidget(
      aCompositorWidget, aHardwareWebRender, aForceAccelerated);
}

/*static*/
already_AddRefed<GLContext> GLContextProviderLinux::CreateHeadless(
    const GLContextCreateDesc& desc, nsACString* const out_failureId) {
#ifdef MOZ_X11
  if (!gfxVars::UseEGL() &&
      !(desc.flags & CreateContextFlags::FORBID_HARDWARE)) {
    return GLContextProviderGLX::CreateHeadless(desc, out_failureId);
  }
#endif
  // We request EGL if software is required, because we don't know
  // what X11 is using. It could be software or hardware.
  return GLContextProviderEGL::CreateHeadless(desc, out_failureId);
}

/*static*/
GLContext* GLContextProviderLinux::GetGlobalContext() {
#ifdef MOZ_X11
  if (!gfxVars::UseEGL()) {
    return GLContextProviderGLX::GetGlobalContext();
  }
#endif
  return GLContextProviderEGL::GetGlobalContext();
}

/*static*/
void GLContextProviderLinux::Shutdown() {
#ifdef MOZ_X11
  if (!gfxVars::UseEGL()) {
    GLContextProviderGLX::Shutdown();
    return;
  }
#endif
  GLContextProviderEGL::Shutdown();
}

}  // namespace mozilla::gl
