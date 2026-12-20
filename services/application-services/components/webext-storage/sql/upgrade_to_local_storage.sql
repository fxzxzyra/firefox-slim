-- This Source Code Form is subject to the terms of the Mozilla Public
-- License, v. 2.0. If a copy of the MPL was not distributed with this
-- file, You can obtain one at http://mozilla.org/MPL/2.0/.

INSERT INTO extension_data(ext_id, data)
SELECT ext_id, data FROM storage_sync_data WHERE data IS NOT NULL;
DROP TABLE storage_sync_data;
