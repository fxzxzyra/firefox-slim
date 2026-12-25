/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include <cstdlib>
#include <string>

#include "gtest/gtest.h"
#include "nsCOMPtr.h"
#include "nsDebug.h"
#include "nsDirectoryServiceDefs.h"
#include "nsDirectoryServiceUtils.h"
#include "nsIFile.h"
#include "nsOSHelperAppService.h"
#include "nsString.h"

using namespace mozilla;

class ExternalAppPathTest : public testing::Test {
 protected:
  void SetUp() override {
    const char* path = getenv("PATH");
    mHadPath = path != nullptr;
    if (path) {
      mPreviousPath = path;
    }
    nsCOMPtr<nsIFile> temporary;
    ASSERT_EQ(NS_GetSpecialDirectory(NS_OS_TEMP_DIR, getter_AddRefs(temporary)),
              NS_OK);
    ASSERT_EQ(temporary->AppendNative("external-app-path"_ns), NS_OK);
    ASSERT_EQ(temporary->CreateUnique(nsIFile::DIRECTORY_TYPE, 0700), NS_OK);
    mDirectory = temporary;
    nsAutoCString directory;
    ASSERT_EQ(mDirectory->GetNativePath(directory), NS_OK);
    ASSERT_EQ(setenv("PATH", directory.get(), 1), 0);
  }

  void TearDown() override {
    if (mHadPath) {
      EXPECT_EQ(setenv("PATH", mPreviousPath.c_str(), 1), 0);
    } else {
      EXPECT_EQ(unsetenv("PATH"), 0);
    }
    if (mDirectory) {
      EXPECT_EQ(mDirectory->Remove(true), NS_OK);
    }
  }

  nsresult MakeFile(const char* aName, uint32_t aMode, nsIFile** aResult) {
    nsCOMPtr<nsIFile> file;
    nsresult rv = mDirectory->Clone(getter_AddRefs(file));
    NS_ENSURE_SUCCESS(rv, rv);
    rv = file->AppendNative(nsDependentCString(aName));
    NS_ENSURE_SUCCESS(rv, rv);
    rv = file->Create(nsIFile::NORMAL_FILE_TYPE, aMode);
    NS_ENSURE_SUCCESS(rv, rv);
    file.forget(aResult);
    return NS_OK;
  }

  nsCOMPtr<nsIFile> mDirectory;
  std::string mPreviousPath;
  bool mHadPath = false;
};

TEST_F(ExternalAppPathTest, FindsExecutableOnPath) {
  nsCOMPtr<nsIFile> expected;
  ASSERT_EQ(MakeFile("handler", 0700, getter_AddRefs(expected)), NS_OK);
  nsCOMPtr<nsIFile> actual;
  ASSERT_EQ(
      nsOSHelperAppService::FindApplication(u"handler", getter_AddRefs(actual)),
      NS_OK);
  bool equal = false;
  ASSERT_EQ(expected->Equals(actual, &equal), NS_OK);
  EXPECT_TRUE(equal);
}

TEST_F(ExternalAppPathTest, FindsAbsoluteExecutable) {
  nsCOMPtr<nsIFile> expected;
  ASSERT_EQ(MakeFile("handler", 0700, getter_AddRefs(expected)), NS_OK);
  nsAutoString path;
  ASSERT_EQ(expected->GetPath(path), NS_OK);
  nsCOMPtr<nsIFile> actual;
  ASSERT_EQ(
      nsOSHelperAppService::FindApplication(path.get(), getter_AddRefs(actual)),
      NS_OK);
  bool equal = false;
  ASSERT_EQ(expected->Equals(actual, &equal), NS_OK);
  EXPECT_TRUE(equal);
}

TEST_F(ExternalAppPathTest, RejectsNonExecutableFiles) {
  nsCOMPtr<nsIFile> file;
  ASSERT_EQ(MakeFile("inactive", 0600, getter_AddRefs(file)), NS_OK);
  nsCOMPtr<nsIFile> actual;
  EXPECT_EQ(nsOSHelperAppService::FindApplication(u"inactive",
                                                  getter_AddRefs(actual)),
            NS_ERROR_NOT_AVAILABLE);
  EXPECT_FALSE(actual);
}

TEST_F(ExternalAppPathTest, RejectsEmptyAndMissingApplications) {
  nsCOMPtr<nsIFile> actual;
  EXPECT_EQ(nsOSHelperAppService::FindApplication(u"", getter_AddRefs(actual)),
            NS_ERROR_INVALID_ARG);
  EXPECT_FALSE(actual);
  EXPECT_EQ(
      nsOSHelperAppService::FindApplication(u"missing", getter_AddRefs(actual)),
      NS_ERROR_NOT_AVAILABLE);
  EXPECT_FALSE(actual);
  nsCOMPtr<nsIFile> missing;
  ASSERT_EQ(mDirectory->Clone(getter_AddRefs(missing)), NS_OK);
  ASSERT_EQ(missing->AppendNative("missing"_ns), NS_OK);
  nsAutoString path;
  ASSERT_EQ(missing->GetPath(path), NS_OK);
  EXPECT_EQ(
      nsOSHelperAppService::FindApplication(path.get(), getter_AddRefs(actual)),
      NS_ERROR_FILE_NOT_FOUND);
  EXPECT_FALSE(actual);
}
