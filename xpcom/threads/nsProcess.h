/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef nsProcess_h
#define nsProcess_h

#include "mozilla/Mutex.h"
#include "nsIObserver.h"
#include "nsIProcess.h"
#include "nsMaybeWeakPtr.h"
#include "nsString.h"
#include "prthread.h"

class nsIFile;

class nsProcess final : public nsIProcess, public nsIObserver {
 public:
  NS_DECL_THREADSAFE_ISUPPORTS
  NS_DECL_NSIPROCESS
  NS_DECL_NSIOBSERVER

  nsProcess();

 private:
  ~nsProcess();
  PRThread* CreateMonitorThread();
  static void Monitor(void* aArg);
  void ProcessComplete();
  template <typename CharT>
  nsresult RunProcess(bool aBlocking, const CharT** aArgs, uint32_t aCount,
                      nsIObserver* aObserver, bool aHoldWeak);

  PRThread* mThread;
  mozilla::Mutex mLock;
  bool mShutdown MOZ_GUARDED_BY(mLock);
  bool mBlocking;
  nsCString mTargetPath;
  int32_t mPid;
  nsMaybeWeakPtr<nsIObserver> mObserver;

  // These members are modified by multiple threads, any accesses should be
  // protected with mLock.
  int32_t mExitValue MOZ_GUARDED_BY(mLock);
};

#endif  // nsProcess_h
