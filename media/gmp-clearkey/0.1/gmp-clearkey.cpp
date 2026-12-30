/*
 * Copyright 2015, Mozilla Foundation and contributors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 * http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

#include <stddef.h>
#include <string.h>
#include <unistd.h>

#include <vector>

#include "ClearKeyCDM.h"
#include "ClearKeySessionManager.h"
#include "content_decryption_module.h"
#include "content_decryption_module_ext.h"
#include "mozilla/dom/KeySystemNames.h"
#include "nss.h"

extern "C" {

CDM_API
void INITIALIZE_CDM_MODULE() {}

#ifdef MOZILLA_OFFICIAL
static bool sCanReadHostVerificationFiles = false;
#endif

CDM_API
void* CreateCdmInstance(int cdm_interface_version, const char* key_system,
                        uint32_t key_system_size,
                        GetCdmHostFunc get_cdm_host_func, void* user_data) {
  CK_LOGE("ClearKey CreateCDMInstance");

  if (cdm_interface_version != cdm::ContentDecryptionModule_11::kVersion) {
    CK_LOGE(
        "ClearKey CreateCDMInstance failed due to requesting unsupported "
        "version %d.",
        cdm_interface_version);
    return nullptr;
  }

  if (NSS_NoDB_Init(nullptr) == SECFailure) {
    CK_LOGE("Unable to initialize NSS");
    return nullptr;
  }

#ifdef MOZILLA_OFFICIAL
  // Test that we're able to read the host files.
  if (!sCanReadHostVerificationFiles) {
    return nullptr;
  }
#endif

  cdm::Host_11* host = static_cast<cdm::Host_11*>(
      get_cdm_host_func(cdm_interface_version, user_data));
  ClearKeyCDM* clearKey = new ClearKeyCDM(host);

  CK_LOGE("Created ClearKeyCDM instance!");

  if (strncmp(key_system, mozilla::kClearKeyWithProtectionQueryKeySystemName,
              key_system_size) == 0) {
    CK_LOGE("Enabling protection query on ClearKeyCDM instance!");
    clearKey->EnableProtectionQuery();
  }

  return clearKey;
}

CDM_API
bool VerifyCdmHost_0(const cdm::HostFile* aHostFiles, uint32_t aNumFiles) {
  // ClearKey, the plugin container, Firefox and libxul.
  bool rv = aNumFiles == 4;
  std::vector<uint8_t> buffer(16 * 1024);
  // Verify that each binary is readable inside the sandbox,
  // and close the handle.
  for (uint32_t i = 0; i < aNumFiles; i++) {
    const cdm::HostFile& hostFile = aHostFiles[i];
    if (hostFile.file != cdm::kInvalidPlatformFile) {
      if (read(hostFile.file, buffer.data(), buffer.size()) <= 0) {
        rv = false;
      }
      close(hostFile.file);
    }
    if (hostFile.sig_file != cdm::kInvalidPlatformFile) {
      close(hostFile.sig_file);
    }
  }
#ifdef MOZILLA_OFFICIAL
  sCanReadHostVerificationFiles = rv;
#endif
  return rv;
}

}  // extern "C".
