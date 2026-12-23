/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef nsNativeAppSupport_h_
#define nsNativeAppSupport_h_

#include "nsISupportsImpl.h"

#ifdef MOZ_X11
#  include <X11/Xlib.h>
#  include <X11/SM/SMlib.h>
#endif

class nsNativeAppSupport final {
 public:
  NS_INLINE_DECL_REFCOUNTING(nsNativeAppSupport)

  nsNativeAppSupport() = default;
  nsresult Start();

#ifdef MOZ_X11
  void DisconnectFromSM();
#endif

 private:
  ~nsNativeAppSupport();

#ifdef MOZ_X11
  enum ClientState {
    STATE_DISCONNECTED,
    STATE_REGISTERING,
    STATE_IDLE,
    STATE_INTERACTING,
    STATE_SHUTDOWN_CANCELLED
  };

  static void SaveYourselfCB(SmcConn smc_conn, SmPointer client_data,
                             int save_style, Bool shutdown, int interact_style,
                             Bool fast);
  static void DieCB(SmcConn smc_conn, SmPointer client_data);
  static void InteractCB(SmcConn smc_conn, SmPointer client_data);
  static void SaveCompleteCB(SmcConn smc_conn, SmPointer client_data) {};
  static void ShutdownCancelledCB(SmcConn smc_conn, SmPointer client_data);
  void DoInteract();
  void SetClientState(ClientState aState);

  SmcConn mSessionConnection = nullptr;
  ClientState mClientState = STATE_DISCONNECTED;
#endif
};

#endif
