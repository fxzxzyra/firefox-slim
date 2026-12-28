/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

#ifndef mozilla_dom_ScreenOrientation_h
#define mozilla_dom_ScreenOrientation_h

#include "mozilla/DOMEventTargetHelper.h"
#include "mozilla/dom/BindingDeclarations.h"
#include "mozilla/dom/ScreenOrientationBinding.h"

class nsIRunnable;
class nsScreen;

namespace mozilla::dom {

class BrowsingContext;
class Document;
class Promise;

class ScreenOrientation final : public DOMEventTargetHelper {
 public:
  NS_DECL_ISUPPORTS_INHERITED
  NS_DECL_CYCLE_COLLECTION_CLASS_INHERITED(ScreenOrientation,
                                           mozilla::DOMEventTargetHelper)

  IMPL_EVENT_HANDLER(change)

  // Called when the orientation may have changed.
  void MaybeChanged();

  // Called when we might need to dispatch orientation change event.
  void MaybeDispatchChangeEvent(BrowsingContext* aBrowsingContext);

  // Called when we might need to dispatch orientation change events
  // in case of orientation override being set, updated or removed.
  MOZ_CAN_RUN_SCRIPT void MaybeDispatchEventsForOverride(
      BrowsingContext* aBrowsingContext, bool aOldHasOrientationOverride,
      bool aOverrideIsDifferentThanDevice);

  static already_AddRefed<ScreenOrientation> Create(nsPIDOMWindowInner* aWindow,
                                                    nsScreen* aScreen);

  already_AddRefed<Promise> Lock(OrientationLockType aOrientation,
                                 ErrorResult& aRv);

  void Unlock(ErrorResult& aRv);

  // Physical orientation for internal use, before document overrides.
  OrientationType DeviceType() const { return mType; }
  // GTK reports the dimensions after rotation.
  static constexpr uint16_t DeviceAngle() { return 0; }

  // GetType and GetAngle gets the type and angle of the responsible document
  // (as defined in specification).
  OrientationType GetType(CallerType aCallerType, ErrorResult& aRv) const;
  uint16_t GetAngle(CallerType aCallerType, ErrorResult& aRv) const;

  JSObject* WrapObject(JSContext* aCx,
                       JS::Handle<JSObject*> aGivenProto) override;

 private:
  ScreenOrientation(nsPIDOMWindowInner* aWindow, nsScreen* aScreen);
  ~ScreenOrientation() override;

  class VisibleEventListener;

  nsresult CheckLockRequest(bool aLock) const;
  nsCOMPtr<nsIRunnable> CreateChangeEventTask();

  // aBrowsingContext must be top level in process.
  static void DispatchChangeEventToChildren(BrowsingContext* aBrowsingContext);

  // Gets the responsible document as defined in the spec.
  Document* GetResponsibleDocument() const;

  RefPtr<nsScreen> mScreen;
  RefPtr<VisibleEventListener> mVisibleListener;
  OrientationType mType{};
};

}  // namespace mozilla::dom

#endif  // mozilla_dom_ScreenOrientation_h
