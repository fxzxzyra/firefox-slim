/* Any copyright is dedicated to the Public Domain.
   http://creativecommons.org/publicdomain/zero/1.0/ */

"use strict";

add_task(async function () {
  await assertUnsupportedSchemaPreserved(FIRST_DOWNSTREAM_SCHEMA_VERSION - 1);
});
