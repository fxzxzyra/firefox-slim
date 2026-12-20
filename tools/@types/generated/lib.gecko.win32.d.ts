/**
 * NOTE: Do not modify this file by hand.
 * Content was generated from source XPCOM .idl files.
 * If you're updating some of the sources, see README for instructions.
 */

declare global {

// https://searchfox.org/firefox-main/source/netwerk/socket/nsINamedPipeService.idl

// https://searchfox.org/firefox-main/source/widget/nsIPrintSettingsWin.idl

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

// https://searchfox.org/firefox-main/source/xpcom/ds/nsIWindowsRegKey.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsIWindowsRegKey) --> */
interface nsIWindowsRegKey extends nsISupports {
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ROOT_KEY_CLASSES_ROOT) --> */
  readonly ROOT_KEY_CLASSES_ROOT?: 2147483648;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ROOT_KEY_CURRENT_USER) --> */
  readonly ROOT_KEY_CURRENT_USER?: 2147483649;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ROOT_KEY_LOCAL_MACHINE) --> */
  readonly ROOT_KEY_LOCAL_MACHINE?: 2147483650;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ACCESS_BASIC) --> */
  readonly ACCESS_BASIC?: 131072;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ACCESS_QUERY_VALUE) --> */
  readonly ACCESS_QUERY_VALUE?: 1;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ACCESS_SET_VALUE) --> */
  readonly ACCESS_SET_VALUE?: 2;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ACCESS_CREATE_SUB_KEY) --> */
  readonly ACCESS_CREATE_SUB_KEY?: 4;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ACCESS_ENUMERATE_SUB_KEYS) --> */
  readonly ACCESS_ENUMERATE_SUB_KEYS?: 8;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ACCESS_NOTIFY) --> */
  readonly ACCESS_NOTIFY?: 16;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ACCESS_READ) --> */
  readonly ACCESS_READ?: 131097;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ACCESS_WRITE) --> */
  readonly ACCESS_WRITE?: 131078;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_ACCESS_ALL) --> */
  readonly ACCESS_ALL?: 131103;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_WOW64_32) --> */
  readonly WOW64_32?: 512;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_WOW64_64) --> */
  readonly WOW64_64?: 256;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_TYPE_NONE) --> */
  readonly TYPE_NONE?: 0;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_TYPE_STRING) --> */
  readonly TYPE_STRING?: 1;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_TYPE_BINARY) --> */
  readonly TYPE_BINARY?: 3;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_TYPE_INT) --> */
  readonly TYPE_INT?: 4;
  /** <!-- binding_to(idl, const, XPIDL_nsIWindowsRegKey_TYPE_INT64) --> */
  readonly TYPE_INT64?: 11;

  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_close) --> */
  close(): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_open) --> */
  open(rootKey: u32, relPath: string, mode: u32): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_create) --> */
  create(rootKey: u32, relPath: string, mode: u32): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_openChild) --> */
  openChild(relPath: string, mode: u32): nsIWindowsRegKey;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_createChild) --> */
  createChild(relPath: string, mode: u32): nsIWindowsRegKey;
  /** <!-- binding_to(idl, attribute, XPIDL_nsIWindowsRegKey_childCount) --> */
  readonly childCount: u32;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_getChildName) --> */
  getChildName(index: u32): string;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_hasChild) --> */
  hasChild(name: string): boolean;
  /** <!-- binding_to(idl, attribute, XPIDL_nsIWindowsRegKey_valueCount) --> */
  readonly valueCount: u32;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_getValueName) --> */
  getValueName(index: u32): string;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_hasValue) --> */
  hasValue(name: string): boolean;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_removeChild) --> */
  removeChild(relPath: string): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_removeValue) --> */
  removeValue(name: string): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_getValueType) --> */
  getValueType(name: string): u32;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_readStringValue) --> */
  readStringValue(name: string): string;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_readIntValue) --> */
  readIntValue(name: string): u32;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_readInt64Value) --> */
  readInt64Value(name: string): u64;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_readBinaryValue) --> */
  readBinaryValue(name: string): string;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_writeStringValue) --> */
  writeStringValue(name: string, data: string): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_writeIntValue) --> */
  writeIntValue(name: string, data: u32): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_writeInt64Value) --> */
  writeInt64Value(name: string, data: u64): void;
  /** <!-- binding_to(idl, method, XPIDL_nsIWindowsRegKey_writeBinaryValue) --> */
  writeBinaryValue(name: string, data: string): void;
}

// https://searchfox.org/firefox-main/source/toolkit/xre/nsIWinAppHelper.idl

/** <!-- binding_to(idl, interface_name, XPIDL_nsIWinAppHelper) --> */
interface nsIWinAppHelper extends nsISupports {
  /** <!-- binding_to(idl, attribute, XPIDL_nsIWinAppHelper_userCanElevate) --> */
  readonly userCanElevate: boolean;
}

interface nsIXPCComponents_Interfaces {
  nsITaskbarProgress: nsJSIID<nsITaskbarProgress>;
  nsIWindowsRegKey: nsJSIID<nsIWindowsRegKey>;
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
