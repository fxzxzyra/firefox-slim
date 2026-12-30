/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

requestLongerTimeout(2);

add_task(async function checkAllTheJS() {
  await checkApplicationScripts((text, options) => {
    Reflect.parse(text, options);
  });
});
