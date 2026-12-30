/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "gtest/gtest.h"
#include "mozilla/gtest/MozAssertions.h"

#include <sys/stat.h>
#include <unistd.h>

#include "SpecialSystemDirectory.h"
#include "mozilla/Printf.h"
#include "nsAppDirectoryServiceDefs.h"
#include "nsDirectoryService.h"
#include "nsIDirectoryService.h"
#include "nsIFile.h"
#include "nsPrintfCString.h"
#include "nsReadableUtils.h"
#include "nsTHashMap.h"
#include "nsXREDirProvider.h"
#include "nsXULAppAPI.h"
#include "prenv.h"

using namespace mozilla;

class XREAppDir : public ::testing::Test {
 protected:
  void SetUp() override {
    ASSERT_NS_SUCCEEDED(nsXREDirProvider::ClearUserDataProfileDirectoryFromGTest(
        getter_AddRefs(mDataDirProfileLocal), getter_AddRefs(mDataDirProfile)));

    mMockedHomeDir = GetNewHome();
    ASSERT_FALSE(mMockedHomeDir.IsEmpty());
    for (const char* name : {"XDG_CONFIG_HOME", "XDG_DATA_HOME", "XDG_CACHE_HOME",
                             "FLATPAK_ID"}) {
      UnsetEnv(name);
    }
  }

  void TearDown() override {
    nsresult rv = nsXREDirProvider::RestoreUserDataProfileDirectoryFromGTest(
        mDataDirProfileLocal, mDataDirProfile);
    EXPECT_NS_SUCCEEDED(rv);

    for (auto& entry : mRestoreEnv) {
      PR_SetEnv(ToNewCString(entry.GetKey() + "="_ns + entry.GetData()));
    }

    nsDirectoryService::gService->Undefine(NS_APP_USER_PROFILES_ROOT_DIR);
    nsDirectoryService::gService->Undefine(NS_APP_USER_PROFILES_LOCAL_ROOT_DIR);
    if (mOwnsHome) {
      rv = mMockedHome->Remove(true);
      EXPECT_NS_SUCCEEDED(rv);
    }
  }

  void CheckDirectories(const nsCString& aConfig, const nsCString& aData,
                        const nsCString& aCache) {
    EXPECT_EQ(aConfig, GetFromXREDirProvider(XRE_USER_APP_CONFIG_DIR));
    EXPECT_EQ(aConfig, GetFromXREDirProvider(XRE_USER_NATIVE_MANIFESTS));
    EXPECT_EQ(aData, GetFromXREDirProvider(XRE_USER_APP_DATA_DIR));
    EXPECT_EQ(aCache, GetUserLocalDataDirectory());
#ifdef ENABLE_SYSTEM_EXTENSION_DIRS
    EXPECT_EQ(nsCString(aData + "/extensions"_ns),
              GetFromXREDirProvider(XRE_USER_SYS_EXTENSION_DIR));
#endif

    nsCString profiles(aData + "/profiles"_ns);
    nsCString localProfiles(aCache + "/profiles"_ns);
    EXPECT_EQ(profiles, GetUserProfilesRootDir());
    EXPECT_EQ(localProfiles, GetUserProfilesLocalDir());
    EXPECT_EQ(profiles, GetFromDirectoryService(NS_APP_USER_PROFILES_ROOT_DIR));
    EXPECT_EQ(localProfiles,
              GetFromDirectoryService(NS_APP_USER_PROFILES_LOCAL_ROOT_DIR));

    // Appending subdirectories must not change the cached roots.
    EXPECT_EQ(aData, GetFromXREDirProvider(XRE_USER_APP_DATA_DIR));
    EXPECT_EQ(aCache, GetUserLocalDataDirectory());
  }

  void CheckDefaults() {
    CheckDirectories(nsCString(mMockedHomeDir + "/.config/firefox"_ns),
                     nsCString(mMockedHomeDir + "/.local/share/firefox"_ns),
                     nsCString(mMockedHomeDir + "/.cache/firefox"_ns));
  }

  nsCString GetUserProfilesRootDir() {
    RefPtr<nsXREDirProvider> ds = nsXREDirProvider::GetSingleton();

    nsCOMPtr<nsIFile> localDir;
    nsresult rv = ds->GetUserProfilesRootDir(getter_AddRefs(localDir));
    EXPECT_NS_SUCCEEDED(rv);
    return localDir ? nsCString(localDir->NativePath()) : nsCString();
  }

  nsCString GetUserProfilesLocalDir() {
    RefPtr<nsXREDirProvider> ds = nsXREDirProvider::GetSingleton();

    nsCOMPtr<nsIFile> localDir;
    nsresult rv = ds->GetUserProfilesLocalDir(getter_AddRefs(localDir));
    EXPECT_NS_SUCCEEDED(rv);
    return localDir ? nsCString(localDir->NativePath()) : nsCString();
  }

  nsCString GetUserLocalDataDirectory() {
    nsCOMPtr<nsIFile> localDir;
    nsresult rv =
        nsXREDirProvider::GetUserLocalDataDirectory(getter_AddRefs(localDir));
    EXPECT_NS_SUCCEEDED(rv);
    return localDir ? nsCString(localDir->NativePath()) : nsCString();
  }

  nsCString GetFromXREDirProvider(const char* aName) {
    RefPtr<nsXREDirProvider> ds = nsXREDirProvider::GetSingleton();

    bool dummy;
    nsCOMPtr<nsIFile> localDir;
    nsresult rv = ds->GetFile(aName, &dummy, getter_AddRefs(localDir));
    EXPECT_NS_SUCCEEDED(rv);
    return localDir ? nsCString(localDir->NativePath()) : nsCString();
  }

  nsCString GetFromDirectoryService(const char* aName) {
    nsCOMPtr<nsIFile> localDir;
    nsDirectoryService::gService->Undefine(aName);
    nsresult rv = nsDirectoryService::gService->Get(aName, NS_GET_IID(nsIFile),
                                                    getter_AddRefs(localDir));
    EXPECT_NS_SUCCEEDED(rv);
    return localDir ? nsCString(localDir->NativePath()) : nsCString();
  }

  // Create a temp dir and set HOME to it.  Upon successful completion, return
  // the string with the path of the homedir.
  nsCString GetNewHome() {
    nsresult rv = GetSpecialSystemDirectory(
        SystemDirectories::OS_TemporaryDirectory, getter_AddRefs(mMockedHome));
    EXPECT_NS_SUCCEEDED(rv);

    rv = mMockedHome->AppendNative(
        nsPrintfCString("xreappdir-gtest-%d", getpid()));
    EXPECT_NS_SUCCEEDED(rv);

    rv = mMockedHome->CreateUnique(nsIFile::DIRECTORY_TYPE, 0700);
    EXPECT_NS_SUCCEEDED(rv);
    if (NS_FAILED(rv)) {
      return nsCString();
    }
    mOwnsHome = true;

    nsCString homedir = mMockedHome->NativePath();
    SetEnv("HOME", homedir.get());
    return homedir;
  }

  nsTHashMap<nsCString, nsCString> mRestoreEnv;

  static const char* GetEnv(const char* aName) { return PR_GetEnv(aName); }

  void SaveEnv(const char* aName) {
    mRestoreEnv.LookupOrInsertWith(nsDependentCString(aName), [aName] {
      const char* value = GetEnv(aName);
      return value ? nsCString(value) : ""_ns;
    });
  }

  void SetEnv(const char* aName, const char* aValue) {
    SaveEnv(aName);
    auto envValue = Smprintf("%s=%s", aName, aValue);
    ASSERT_EQ(0, PR_SetEnv(envValue.release()));
    ASSERT_STREQ(aValue, GetEnv(aName));
  }

  void UnsetEnv(const char* aName) { SetEnv(aName, ""); }

  void MkHomeSubdir(const char* aSubdir, nsCString& subdir) {
    subdir = mMockedHomeDir;
    if (aSubdir[0] != '/') {
      subdir += "/";
    }
    subdir += aSubdir;
    ASSERT_EQ(0, mkdir(subdir.get(), S_IRWXU));
  }

  nsCOMPtr<nsIFile> mMockedHome;
  bool mOwnsHome = false;
  nsCString mMockedHomeDir;

  nsCOMPtr<nsIFile> mDataDirProfileLocal;
  nsCOMPtr<nsIFile> mDataDirProfile;
};

TEST_F(XREAppDir, DefaultDirectories) { CheckDefaults(); }

TEST_F(XREAppDir, IgnoreLegacyProfileDirectory) {
  nsCString legacy;
  MkHomeSubdir(".mozilla", legacy);
  MkHomeSubdir(".mozilla/firefox", legacy);
  CheckDefaults();
}

TEST_F(XREAppDir, IgnoreRelativeDirectories) {
  SetEnv("XDG_CONFIG_HOME", "relative/config");
  SetEnv("XDG_DATA_HOME", "relative/data");
  SetEnv("XDG_CACHE_HOME", "relative/cache");
  CheckDefaults();
}

TEST_F(XREAppDir, IndependentDataDirectory) {
  nsCString data;
  MkHomeSubdir("data", data);
  SetEnv("XDG_DATA_HOME", data.get());
  CheckDirectories(nsCString(mMockedHomeDir + "/.config/firefox"_ns),
                   nsCString(data + "/firefox"_ns),
                   nsCString(mMockedHomeDir + "/.cache/firefox"_ns));
}

class XDGXREAppDir : public XREAppDir {
 protected:
  void SetUp() override {
    XREAppDir::SetUp();
    ASSERT_FALSE(HasFatalFailure());
    MkHomeSubdir("configuration", mConfig);
    MkHomeSubdir("data", mData);
    MkHomeSubdir("cache", mCache);
    SetEnv("XDG_CONFIG_HOME", mConfig.get());
    SetEnv("XDG_DATA_HOME", mData.get());
    SetEnv("XDG_CACHE_HOME", mCache.get());
  }

  nsCString mConfig;
  nsCString mData;
  nsCString mCache;
};

TEST_F(XDGXREAppDir, AbsoluteDirectories) {
  CheckDirectories(nsCString(mConfig + "/firefox"_ns),
                   nsCString(mData + "/firefox"_ns),
                   nsCString(mCache + "/firefox"_ns));
}

TEST_F(XDGXREAppDir, FlatpakDirectories) {
  SetEnv("FLATPAK_ID", "org.mozilla.firefox");
  CheckDirectories(mConfig, mData, mCache);
}

TEST_F(XDGXREAppDir, FlatpakDirectoriesWithoutHome) {
  SetEnv("FLATPAK_ID", "org.mozilla.firefox");
  UnsetEnv("HOME");
  CheckDirectories(mConfig, mData, mCache);
}

TEST_F(XREAppDir, SystemNativeManifests) {
#ifdef HAVE_USR_LIB64_DIR
  const nsCString root("/usr/lib64/mozilla"_ns);
#else
  const nsCString root("/usr/lib/mozilla"_ns);
#endif
  EXPECT_EQ(root, GetFromXREDirProvider(XRE_SYS_NATIVE_MANIFESTS));
#ifdef ENABLE_SYSTEM_EXTENSION_DIRS
  EXPECT_EQ(nsCString(root + "/extensions"_ns),
            GetFromXREDirProvider(XRE_SYS_LOCAL_EXTENSION_PARENT_DIR));
#endif
}
