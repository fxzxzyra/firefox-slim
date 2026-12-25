/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "DownloadPlatform.h"

#include <gtk/gtk.h>

#include "mozilla/Preferences.h"
#include "nsDebug.h"
#include "nsIFile.h"
#include "nsISupportsImpl.h"
#include "nsIURI.h"
#include "nsString.h"

#define PREF_BDM_ADDTORECENTDOCS "browser.download.manager.addToRecentDocs"

using namespace mozilla;

DownloadPlatform* DownloadPlatform::gDownloadPlatformService = nullptr;

NS_IMPL_ISUPPORTS(DownloadPlatform, mozIDownloadPlatform);

DownloadPlatform* DownloadPlatform::GetDownloadPlatform() {
  if (!gDownloadPlatformService) {
    gDownloadPlatformService = new DownloadPlatform();
  }

  NS_ADDREF(gDownloadPlatformService);

  return gDownloadPlatformService;
}

static void gio_set_metadata_done(GObject* source_obj, GAsyncResult* res,
                                  [[maybe_unused]] gpointer user_data) {
  GError* err = nullptr;
  g_file_set_attributes_finish(G_FILE(source_obj), res, nullptr, &err);
  if (err) {
#ifdef DEBUG
    NS_DebugBreak(NS_DEBUG_WARNING, "Set file metadata failed: ", err->message,
                  __FILE__, __LINE__);
#endif
    g_error_free(err);
  }
}

nsresult DownloadPlatform::DownloadDone(nsIURI* aSource, nsIFile* aTarget,
                                        bool aIsPrivate) {
  if (aIsPrivate || !aTarget) {
    return NS_OK;
  }

  nsAutoString path;
  if (NS_FAILED(aTarget->GetPath(path))) {
    return NS_OK;
  }

  NS_ConvertUTF16toUTF8 filename(path);
  if (Preferences::GetBool(PREF_BDM_ADDTORECENTDOCS)) {
    GtkRecentManager* manager = gtk_recent_manager_get_default();
    gchar* uri = g_filename_to_uri(filename.get(), nullptr, nullptr);
    if (uri) {
      gtk_recent_manager_add_item(manager, uri);
      g_free(uri);
    }
  }

  nsCString source_uri;
  nsresult rv = aSource->GetSpec(source_uri);
  NS_ENSURE_SUCCESS(rv, rv);

  GFile* gio_file = g_file_new_for_path(filename.get());
  GFileInfo* file_info = g_file_info_new();
  g_file_info_set_attribute_string(file_info, "metadata::download-uri",
                                   source_uri.get());
  g_file_set_attributes_async(gio_file, file_info, G_FILE_QUERY_INFO_NONE,
                              G_PRIORITY_DEFAULT, nullptr,
                              gio_set_metadata_done, nullptr);
  g_object_unref(file_info);
  g_object_unref(gio_file);
  return NS_OK;
}
