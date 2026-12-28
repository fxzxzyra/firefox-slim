/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "ScreenOrientation.h"

#include "mozilla/DOMEventTargetHelper.h"
#include "mozilla/HalScreenConfiguration.h"
#include "mozilla/Preferences.h"
#include "mozilla/dom/BrowsingContext.h"
#include "mozilla/dom/Document.h"
#include "mozilla/dom/Event.h"
#include "mozilla/dom/Promise.h"
#include "nsContentUtils.h"
#include "nsGlobalWindowInner.h"
#include "nsIDOMEventListener.h"
#include "nsPIDOMWindowInlines.h"
#include "nsRFPService.h"
#include "nsSandboxFlags.h"
#include "nsScreen.h"
#include "nsThreadUtils.h"

using namespace mozilla;
using namespace mozilla::dom;

NS_IMPL_CYCLE_COLLECTION_INHERITED(ScreenOrientation, DOMEventTargetHelper,
                                   mScreen);

NS_INTERFACE_MAP_BEGIN_CYCLE_COLLECTION(ScreenOrientation)
NS_INTERFACE_MAP_END_INHERITING(DOMEventTargetHelper)

NS_IMPL_ADDREF_INHERITED(ScreenOrientation, DOMEventTargetHelper)
NS_IMPL_RELEASE_INHERITED(ScreenOrientation, DOMEventTargetHelper)

static OrientationType InternalOrientationToType(
    hal::ScreenOrientation aOrientation) {
  switch (aOrientation) {
    case hal::ScreenOrientation::PortraitPrimary:
      return OrientationType::Portrait_primary;
    case hal::ScreenOrientation::PortraitSecondary:
      return OrientationType::Portrait_secondary;
    case hal::ScreenOrientation::LandscapePrimary:
      return OrientationType::Landscape_primary;
    case hal::ScreenOrientation::LandscapeSecondary:
      return OrientationType::Landscape_secondary;
    default:
      MOZ_CRASH("Bad aOrientation value");
  }
}

ScreenOrientation::ScreenOrientation(nsPIDOMWindowInner* aWindow,
                                     nsScreen* aScreen)
    : DOMEventTargetHelper(aWindow), mScreen(aScreen) {
  MOZ_ASSERT(aWindow);
  MOZ_ASSERT(aScreen);
}

/* static */ already_AddRefed<ScreenOrientation> ScreenOrientation::Create(
    nsPIDOMWindowInner* aWindow, nsScreen* aScreen) {
  RefPtr screenOrientation = new ScreenOrientation(aWindow, aScreen);

  screenOrientation->mAngle = aScreen->GetOrientationAngle();
  screenOrientation->mType =
      InternalOrientationToType(aScreen->GetOrientationType());

  Document* doc = screenOrientation->GetResponsibleDocument();
  BrowsingContext* bc = doc ? doc->GetBrowsingContext() : nullptr;
  if (bc && !bc->IsDiscarded()) {
    if (!bc->HasOrientationOverride()) {
      MOZ_ALWAYS_SUCCEEDS(bc->SetCurrentOrientation(screenOrientation->mType,
                                                    screenOrientation->mAngle));
    } else if (!bc->IsTop() && bc->HasOrientationOverride()) {
      // Resync the override for newly created iframes.
      BrowsingContext* topBC = bc->Top();
      MOZ_ALWAYS_SUCCEEDS(
          bc->SetOrientationOverride(topBC->GetCurrentOrientationType(),
                                     topBC->GetCurrentOrientationAngle()));
    }
  }

  return screenOrientation.forget();
}

class ScreenOrientation::VisibleEventListener final
    : public nsIDOMEventListener {
  ~VisibleEventListener() = default;

 public:
  VisibleEventListener() = default;

  NS_DECL_ISUPPORTS
  NS_DECL_NSIDOMEVENTLISTENER
};

ScreenOrientation::~ScreenOrientation() = default;

nsresult ScreenOrientation::CheckLockRequest(bool aLock) const {
  nsPIDOMWindowInner* owner = GetOwnerWindow();
  Document* doc = owner ? owner->GetDoc() : nullptr;
  if (!doc || !owner->GetDocShell()) {
    return NS_ERROR_DOM_INVALID_STATE_ERR;
  }
  if (owner->GetBrowsingContext()->IsChrome()) {
    return NS_OK;
  }
  if (!owner->IsFullyActive()) {
    return NS_ERROR_DOM_INVALID_STATE_ERR;
  }
  if ((doc->GetSandboxFlags() & SANDBOXED_ORIENTATION_LOCK) || doc->Hidden()) {
    return NS_ERROR_DOM_SECURITY_ERR;
  }
  if (aLock && !doc->Fullscreen() && !doc->HasPendingFullscreenRequests() &&
      !Preferences::GetBool(
          "dom.screenorientation.testing.non_fullscreen_lock_allow", false)) {
    return NS_ERROR_DOM_SECURITY_ERR;
  }
  return NS_OK;
}

already_AddRefed<Promise> ScreenOrientation::Lock(OrientationLockType,
                                                 ErrorResult& aRv) {
  // Linux does not support locking. Document and permission errors take
  // precedence over NotSupportedError.
  nsresult rv = CheckLockRequest(true);
  aRv.Throw(NS_FAILED(rv) ? rv : NS_ERROR_DOM_NOT_SUPPORTED_ERR);
  return nullptr;
}

void ScreenOrientation::Unlock(ErrorResult& aRv) {
  nsresult rv = CheckLockRequest(false);
  if (NS_FAILED(rv)) {
    aRv.Throw(rv);
  }
}

OrientationType ScreenOrientation::DeviceType(CallerType aCallerType) const {
  if (nsContentUtils::ShouldResistFingerprinting(
          aCallerType, GetRelevantGlobal(), RFPTarget::ScreenOrientation)) {
    Document* doc = GetResponsibleDocument();
    BrowsingContext* bc = doc ? doc->GetBrowsingContext() : nullptr;
    if (!bc) {
      return nsRFPService::GetDefaultOrientationType();
    }
    CSSIntSize size = bc->TopInnerSizeSpoofedForRFP();
    return nsRFPService::ViewportSizeToOrientationType(size.width, size.height);
  }
  return mType;
}

uint16_t ScreenOrientation::DeviceAngle(CallerType aCallerType) const {
  if (nsContentUtils::ShouldResistFingerprinting(
          aCallerType, GetRelevantGlobal(), RFPTarget::ScreenOrientation)) {
    Document* doc = GetResponsibleDocument();
    BrowsingContext* bc = doc ? doc->GetBrowsingContext() : nullptr;
    if (!bc) {
      return 0;
    }
    CSSIntSize size = bc->TopInnerSizeSpoofedForRFP();
    return nsRFPService::ViewportSizeToAngle(size.width, size.height);
  }
  return mAngle;
}

OrientationType ScreenOrientation::GetType(CallerType aCallerType,
                                           ErrorResult& aRv) const {
  Document* doc = GetResponsibleDocument();
  BrowsingContext* bc = doc ? doc->GetBrowsingContext() : nullptr;
  if (!bc) {
    aRv.Throw(NS_ERROR_UNEXPECTED);
    return OrientationType::Portrait_primary;
  }

  OrientationType orientation = bc->GetCurrentOrientationType();
  if (nsContentUtils::ShouldResistFingerprinting(
          aCallerType, GetRelevantGlobal(), RFPTarget::ScreenOrientation)) {
    CSSIntSize size = bc->TopInnerSizeSpoofedForRFP();
    return nsRFPService::ViewportSizeToOrientationType(size.width, size.height);
  }
  return orientation;
}

uint16_t ScreenOrientation::GetAngle(CallerType aCallerType,
                                     ErrorResult& aRv) const {
  Document* doc = GetResponsibleDocument();
  BrowsingContext* bc = doc ? doc->GetBrowsingContext() : nullptr;
  if (!bc) {
    aRv.Throw(NS_ERROR_UNEXPECTED);
    return 0;
  }

  uint16_t angle = static_cast<uint16_t>(bc->GetCurrentOrientationAngle());
  if (nsContentUtils::ShouldResistFingerprinting(
          aCallerType, GetRelevantGlobal(), RFPTarget::ScreenOrientation)) {
    CSSIntSize size = bc->TopInnerSizeSpoofedForRFP();
    return nsRFPService::ViewportSizeToAngle(size.width, size.height);
  }
  return angle;
}

Document* ScreenOrientation::GetResponsibleDocument() const {
  nsCOMPtr<nsPIDOMWindowInner> owner = GetOwnerWindow();
  if (!owner) {
    return nullptr;
  }

  return owner->GetDoc();
}

void ScreenOrientation::MaybeChanged() {
  RefPtr<Document> doc = GetResponsibleDocument();
  if (!doc || doc->ShouldResistFingerprinting(RFPTarget::ScreenOrientation)) {
    return;
  }

  RefPtr<BrowsingContext> bc = doc->GetBrowsingContext();
  if (!bc) {
    return;
  }

  hal::ScreenOrientation orientation = mScreen->GetOrientationType();
  if (orientation != hal::ScreenOrientation::PortraitPrimary &&
      orientation != hal::ScreenOrientation::PortraitSecondary &&
      orientation != hal::ScreenOrientation::LandscapePrimary &&
      orientation != hal::ScreenOrientation::LandscapeSecondary) {
    return;
  }

  OrientationType previousOrientation = mType;
  mAngle = mScreen->GetOrientationAngle();
  mType = InternalOrientationToType(orientation);

  DebugOnly<nsresult> rv;
  if (mScreen && mType != previousOrientation) {
    // Use of mozorientationchange is deprecated.
    rv = mScreen->DispatchTrustedEvent(u"mozorientationchange"_ns);
    NS_WARNING_ASSERTION(NS_SUCCEEDED(rv), "DispatchTrustedEvent failed");

    doc = GetResponsibleDocument();
    bc = doc ? doc->GetBrowsingContext() : nullptr;
    if (!bc) {
      return;
    }
  }

  if (doc->Hidden() && !mVisibleListener) {
    mVisibleListener = new VisibleEventListener();
    rv = doc->AddSystemEventListener(u"visibilitychange"_ns, mVisibleListener,
                                     /* aUseCapture = */ true);
    NS_WARNING_ASSERTION(NS_SUCCEEDED(rv), "AddSystemEventListener failed");
    return;
  }

  if (mType != bc->GetCurrentOrientationType()) {
    rv = bc->SetCurrentOrientation(mType, mAngle);
    NS_WARNING_ASSERTION(NS_SUCCEEDED(rv), "SetCurrentOrientation failed");

    MaybeDispatchChangeEvent(bc);
  }
}

void ScreenOrientation::MaybeDispatchChangeEvent(
    BrowsingContext* aBrowsingContext) {
  // change event has to be dispatched by descendantDocs.
  // Looking for top level browsing context that has screen in process.
  // If parent document has screen, we don't dispatch it at this time.
  // change event will be dispatched by parent's
  // ScreenOrientation::MaybeChanged.
  BrowsingContext* rootBc = aBrowsingContext;
  bool dispatchChangeEvent = true;
  while (rootBc->GetParent()) {
    rootBc = rootBc->GetParent();
    if (Document* doc = rootBc->GetExtantDocument()) {
      if (auto* win = nsGlobalWindowInner::Cast(doc->GetInnerWindow())) {
        if (win->HasScreen()) {
          // Parent of browsing context has screen object. Child shouldn't
          // dispatch change event.
          dispatchChangeEvent = false;
          break;
        }
      }
    }
  }
  if (dispatchChangeEvent) {
    DispatchChangeEventToChildren(rootBc);
  }
}

void ScreenOrientation::MaybeDispatchEventsForOverride(
    BrowsingContext* aBrowsingContext, bool aOldHasOrientationOverride,
    bool aOverrideIsDifferentThanDevice) {
  Document* doc = aBrowsingContext->GetExtantDocument();
  nsCOMPtr<nsPIDOMWindowOuter> outerWindow = doc->GetWindow();

  // Send the event if the orientation was already overriden or different
  // from device metrics or the override was reset and it is different from
  // device metrics.
  if ((aBrowsingContext->HasOrientationOverride() &&
       (aOldHasOrientationOverride || aOverrideIsDifferentThanDevice)) ||
      (!aBrowsingContext->HasOrientationOverride() &&
       aOldHasOrientationOverride && aOverrideIsDifferentThanDevice)) {
    outerWindow->DispatchCustomEvent(u"orientationchange"_ns);
    MaybeDispatchChangeEvent(aBrowsingContext);
  }
}

void ScreenOrientation::DispatchChangeEventToChildren(
    BrowsingContext* aBrowsingContext) {
  // XXX(m_kato):
  // If crossing process, child process's document might receive change event
  // before parent process is received.
  aBrowsingContext->PreOrderWalk([](BrowsingContext* aContext) {
    if (Document* doc = aContext->GetExtantDocument()) {
      if (auto* win = nsGlobalWindowInner::Cast(doc->GetInnerWindow())) {
        if (win->HasScreen()) {
          ScreenOrientation* orientation = win->Screen()->Orientation();
          nsCOMPtr<nsIRunnable> runnable =
              orientation->CreateChangeEventTask();
          DebugOnly<nsresult> rv = NS_DispatchToMainThread(runnable);
          NS_WARNING_ASSERTION(NS_SUCCEEDED(rv),
                               "NS_DispatchToMainThread failed");
        }
      }
    }
  });
}

nsCOMPtr<nsIRunnable> ScreenOrientation::CreateChangeEventTask() {
  return NS_NewRunnableFunction(
      "dom::ScreenOrientation::DispatchChangeEvent", [self = RefPtr{this}] {
        DebugOnly<nsresult> rv = self->DispatchTrustedEvent(u"change"_ns);
        NS_WARNING_ASSERTION(NS_SUCCEEDED(rv), "DispatchTrustedEvent failed");
      });
}

JSObject* ScreenOrientation::WrapObject(JSContext* aCx,
                                        JS::Handle<JSObject*> aGivenProto) {
  return ScreenOrientation_Binding::Wrap(aCx, this, aGivenProto);
}

NS_IMPL_ISUPPORTS(ScreenOrientation::VisibleEventListener, nsIDOMEventListener)

NS_IMETHODIMP
ScreenOrientation::VisibleEventListener::HandleEvent(Event* aEvent) {
  // Document may have become visible, if the page is visible, run the steps
  // following the "now visible algorithm" as specified.
  MOZ_ASSERT(aEvent->GetCurrentTarget());
  nsCOMPtr<nsINode> eventTargetNode =
      nsINode::FromEventTarget(aEvent->GetCurrentTarget());
  if (!eventTargetNode || !eventTargetNode->IsDocument() ||
      eventTargetNode->AsDocument()->Hidden()) {
    return NS_OK;
  }

  RefPtr<Document> doc = eventTargetNode->AsDocument();
  auto* win = nsGlobalWindowInner::Cast(doc->GetInnerWindow());
  if (!win) {
    return NS_OK;
  }

  ScreenOrientation* orientation = win->Screen()->Orientation();
  MOZ_ASSERT(orientation);

  doc->RemoveSystemEventListener(u"visibilitychange"_ns, this, true);

  BrowsingContext* bc = doc->GetBrowsingContext();
  if (bc && bc->GetCurrentOrientationType() !=
                orientation->DeviceType(CallerType::System)) {
    nsresult result =
        bc->SetCurrentOrientation(orientation->DeviceType(CallerType::System),
                                  orientation->DeviceAngle(CallerType::System));
    NS_ENSURE_SUCCESS(result, result);

    nsCOMPtr<nsIRunnable> runnable =
        orientation->CreateChangeEventTask();
    MOZ_TRY(NS_DispatchToMainThread(runnable));
  }
  return NS_OK;
}
