/**
 * NOTE: Do not modify this file by hand.
 * Content was generated from source XPCOM .idl files.
 * If you're updating some of the sources, see README for instructions.
 */

declare global {

// https://searchfox.org/firefox-main/source/accessible/interfaces/nsIAccessibleMacInterface.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsIAccessibleMacNSObjectWrapper) --> */
interface nsIAccessibleMacNSObjectWrapper extends nsISupports {
}

/** <!-- binding_to(idl, interface_name, XPIDL_nsIAccessibleMacInterface) --> */
interface nsIAccessibleMacInterface extends nsISupports {
  /** <!-- binding_to(idl, attribute, XPIDL_nsIAccessibleMacInterface_attributeNames) --> */
  readonly attributeNames: string[];
  /** <!-- binding_to(idl, attribute, XPIDL_nsIAccessibleMacInterface_parameterizedAttributeNames) --> */
  readonly parameterizedAttributeNames: string[];
  /** <!-- binding_to(idl, attribute, XPIDL_nsIAccessibleMacInterface_actionNames) --> */
  readonly actionNames: string[];
  /** <!-- binding_to(idl, method, XPIDL_nsIAccessibleMacInterface_getAttributeValue) --> */
  getAttributeValue(attributeName: string): any;
  /** <!-- binding_to(idl, method, XPIDL_nsIAccessibleMacInterface_getParameterizedAttributeValue) --> */
  getParameterizedAttributeValue(attributeName: string, parameter: any): any;
  /** <!-- binding_to(idl, method, XPIDL_nsIAccessibleMacInterface_getActionDescription) --> */
  getActionDescription(actionName: string): string;
  /** <!-- binding_to(idl, method, XPIDL_nsIAccessibleMacInterface_performAction) --> */
  performAction(actionName: string): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIAccessibleMacInterface_isAttributeSettable) --> */
  isAttributeSettable(attributeName: string): boolean;
  /** <!-- binding_to(idl, method, XPIDL_nsIAccessibleMacInterface_setAttributeValue) --> */
  setAttributeValue(attributeName: string, attributeValue: any): void;
}

/** <!-- binding_to(idl, interface_name, XPIDL_nsIAccessibleMacEvent) --> */
interface nsIAccessibleMacEvent extends nsISupports {
  /** <!-- binding_to(idl, attribute, XPIDL_nsIAccessibleMacEvent_macIface) --> */
  readonly macIface: nsIAccessibleMacInterface;
  /** <!-- binding_to(idl, attribute, XPIDL_nsIAccessibleMacEvent_data) --> */
  readonly data: any;
}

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

// https://searchfox.org/firefox-main/source/xpcom/io/nsILocalFileMac.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsILocalFileMac) --> */
interface nsILocalFileMac extends nsIFile {
  /** <!-- binding_to(idl, method, XPIDL_nsILocalFileMac_launchWithDoc) --> */
  launchWithDoc(aDocToLoad: nsIFile, aLaunchInBackground: boolean): void;
  /** <!-- binding_to(idl, method, XPIDL_nsILocalFileMac_isPackage) --> */
  isPackage(): boolean;
  /** <!-- binding_to(idl, attribute, XPIDL_nsILocalFileMac_bundleDisplayName) --> */
  readonly bundleDisplayName: string;
  /** <!-- binding_to(idl, method, XPIDL_nsILocalFileMac_hasXAttr) --> */
  hasXAttr(aAttrName: string): boolean;
  /** <!-- binding_to(idl, method, XPIDL_nsILocalFileMac_getXAttr) --> */
  getXAttr(aAttrName: string): u8[];
  /** <!-- binding_to(idl, method, XPIDL_nsILocalFileMac_setXAttr) --> */
  setXAttr(aAttrName: string, aAttrValue: u8[]): void;
  /** <!-- binding_to(idl, method, XPIDL_nsILocalFileMac_delXAttr) --> */
  delXAttr(aAttrName: string): void;
}

interface nsIXPCComponents_Interfaces {
  nsIAccessibleMacNSObjectWrapper: nsJSIID<nsIAccessibleMacNSObjectWrapper>;
  nsIAccessibleMacInterface: nsJSIID<nsIAccessibleMacInterface>;
  nsIAccessibleMacEvent: nsJSIID<nsIAccessibleMacEvent>;
  nsITaskbarProgress: nsJSIID<nsITaskbarProgress>;
  nsILocalFileMac: nsJSIID<nsILocalFileMac>;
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
