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

// https://searchfox.org/firefox-main/source/widget/nsIMacSharingService.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsIMacSharingService) --> */
interface nsIMacSharingService extends nsISupports {
  /** <!-- binding_to(idl, method, XPIDL_nsIMacSharingService_getSharingProviders) --> */
  getSharingProviders(pageUrl: string): any;
  /** <!-- binding_to(idl, method, XPIDL_nsIMacSharingService_shareUrl) --> */
  shareUrl(serviceName: string, pageUrl: string, pageTitle: string): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIMacSharingService_openSharingPreferences) --> */
  openSharingPreferences(): void;
}

// https://searchfox.org/firefox-main/source/widget/nsIMacWebAppUtils.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsITrashAppCallback) --> */
type nsITrashAppCallback = Callable<{
  /** <!-- binding_to(idl, method, XPIDL_nsITrashAppCallback_trashAppFinished) --> */
  trashAppFinished(rv: nsresult): void;
}>

/** <!-- binding_to(idl, interface_name, XPIDL_nsIMacWebAppUtils) --> */
interface nsIMacWebAppUtils extends nsISupports {
  /** <!-- binding_to(idl, method, XPIDL_nsIMacWebAppUtils_pathForAppWithIdentifier) --> */
  pathForAppWithIdentifier(bundleIdentifier: string): string;
  /** <!-- binding_to(idl, method, XPIDL_nsIMacWebAppUtils_launchAppWithIdentifier) --> */
  launchAppWithIdentifier(bundleIdentifier: string): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIMacWebAppUtils_trashApp) --> */
  trashApp(path: string, callback: nsITrashAppCallback): void;
}

// https://searchfox.org/firefox-main/source/widget/nsIStandaloneNativeMenu.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsIStandaloneNativeMenu) --> */
interface nsIStandaloneNativeMenu extends nsISupports {
  /** <!-- binding_to(idl, method, XPIDL_nsIStandaloneNativeMenu_init) --> */
  init(aElement: Element): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIStandaloneNativeMenu_menuWillOpen) --> */
  menuWillOpen(): boolean;
  /** <!-- binding_to(idl, method, XPIDL_nsIStandaloneNativeMenu_activateNativeMenuItemAt) --> */
  activateNativeMenuItemAt(anIndexString: string): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIStandaloneNativeMenu_forceUpdateNativeMenuAt) --> */
  forceUpdateNativeMenuAt(anIndexString: string): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIStandaloneNativeMenu_dump) --> */
  dump(): void;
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

// https://searchfox.org/firefox-main/source/xpcom/base/nsIMacPreferencesReader.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsIMacPreferencesReader) --> */
interface nsIMacPreferencesReader extends nsISupports {
  /** <!-- binding_to(idl, method, XPIDL_nsIMacPreferencesReader_policiesEnabled) --> */
  policiesEnabled(): boolean;
  /** <!-- binding_to(idl, method, XPIDL_nsIMacPreferencesReader_readPreferences) --> */
  readPreferences(): any;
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
  nsIMacSharingService: nsJSIID<nsIMacSharingService>;
  nsITrashAppCallback: nsJSIID<nsITrashAppCallback>;
  nsIMacWebAppUtils: nsJSIID<nsIMacWebAppUtils>;
  nsIStandaloneNativeMenu: nsJSIID<nsIStandaloneNativeMenu>;
  nsITaskbarProgress: nsJSIID<nsITaskbarProgress>;
  nsIMacPreferencesReader: nsJSIID<nsIMacPreferencesReader>;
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
