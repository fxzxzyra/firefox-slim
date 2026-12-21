/**
 * NOTE: Do not modify this file by hand.
 * Content was generated from source XPCOM .idl files.
 * If you're updating some of the sources, see README for instructions.
 */

declare global {

// https://searchfox.org/firefox-main/source/widget/nsITaskbarProgress.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsITaskbarProgress) --> */
interface nsITaskbarProgress extends nsISupports {
  /** <!-- binding_to(idl, const, XPIDL_nsITaskbarProgress_STATE_NO_PROGRESS) --> */
  readonly STATE_NO_PROGRESS?: 0;
  /** <!-- binding_to(idl, const, XPIDL_nsITaskbarProgress_STATE_INDETERMINATE) --> */
  readonly STATE_INDETERMINATE?: 1;
  /** <!-- binding_to(idl, const, XPIDL_nsITaskbarProgress_STATE_NORMAL) --> */
  readonly STATE_NORMAL?: 2;
  /** <!-- binding_to(idl, const, XPIDL_nsITaskbarProgress_STATE_ERROR) --> */
  readonly STATE_ERROR?: 3;
  /** <!-- binding_to(idl, const, XPIDL_nsITaskbarProgress_STATE_PAUSED) --> */
  readonly STATE_PAUSED?: 4;

  /** <!-- binding_to(idl, method, XPIDL_nsITaskbarProgress_setProgressState) --> */
  setProgressState(state: nsTaskbarProgressState, currentValue?: u64, maxValue?: u64): void;
}

// https://searchfox.org/firefox-main/source/toolkit/xre/nsIWinAppHelper.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsIWinAppHelper) --> */
interface nsIWinAppHelper extends nsISupports {
  /** <!-- binding_to(idl, attribute, XPIDL_nsIWinAppHelper_userCanElevate) --> */
  readonly userCanElevate: boolean;
}

interface nsIXPCComponents_Interfaces {
  nsITaskbarProgress: nsJSIID<nsITaskbarProgress>;
  nsIWinAppHelper: nsJSIID<nsIWinAppHelper>;
}

}  // global

// Typedefs from xpidl.
type CSPDirective = nsIContentSecurityPolicy.CSPDirective;
type PRTime = i64;
type RequireTrustedTypesForDirectiveState = nsIContentSecurityPolicy.RequireTrustedTypesForDirectiveState;
type nsContentPolicyType = nsIContentPolicy.nsContentPolicyType;
type nsTaskbarProgressState = i32;

// XPCOM internal utility types.

/** XPCOM inout param is passed in as a js object with a value property. */
type InOutParam<T> = { value: T };

/** XPCOM out param is written to the passed in object's value property. */
type OutParam<T> = { value?: T };

/** Enable interfaces to inherit from enums: pick variants as optional. */
type Enums<enums> = Partial<Pick<enums, keyof enums>>;

/** Callable accepts either form of a [function] interface. */
type Callable<iface> = iface | Extract<iface[keyof iface], Function>

export {};
