/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

requestLongerTimeout(2);

function recursivelyCheckForGleanCalls(obj, parent = null) {
  if (!obj) {
    return;
  }

  if (Array.isArray(obj)) {
    for (let item of obj) {
      recursivelyCheckForGleanCalls(item, { obj, parent });
    }
    return;
  }

  for (let key in obj) {
    if (key == "loc") {
      continue;
    }
    if (typeof obj[key] == "object") {
      recursivelyCheckForGleanCalls(obj[key], { obj, parent });
    }
  }

  if (obj.type != "Identifier" || obj.name != "Glean") {
    return;
  }

  function getMemberName(object, child) {
    if (
      object.type == "MemberExpression" &&
      !object.computed &&
      object.object === child &&
      object.property.type == "Identifier"
    ) {
      return object.property.name;
    }
    return "";
  }

  function getPrefix(object, child) {
    if (
      object.type == "MemberExpression" &&
      object.computed &&
      object.object === child &&
      object.property.type == "BinaryExpression" &&
      object.property.operator == "+" &&
      object.property.left.type == "Literal"
    ) {
      return object.property.left.value;
    }
    return "";
  }

  let cat = getMemberName(parent.obj, obj);
  if (cat) {
    if (Glean.hasOwnProperty(cat)) {
      ok(true, `The category ${cat} should exist in the global Glean object`);
    } else {
      record(
        false,
        `The category ${cat} should exist in the global Glean object`,
        undefined,
        `${obj.loc.source}:${obj.loc.start.line}`
      );
      return;
    }

    let name = getMemberName(parent.parent.obj, parent.obj);
    if (name) {
      if (Glean[cat].hasOwnProperty(name)) {
        ok(true, `The metric ${name} should exist in the Glean.${cat} object`);
      } else {
        record(
          false,
          `The metric ${name} should exist in the Glean.${cat} object`,
          undefined,
          `${obj.loc.source}:${obj.loc.start.line}`,
          // Object metrics are not supported yet in artifact builds (see bug 1883857),
          // so we expect some failures.
          Services.prefs.getBoolPref("telemetry.fog.artifact_build", false)
            ? "fail"
            : undefined
        );
        return;
      }

      let methodOrLabel = getMemberName(
        parent.parent.parent.obj,
        parent.parent.obj
      );
      if (methodOrLabel) {
        if (methodOrLabel in Glean[cat][name]) {
          ok(true, `${methodOrLabel} should exist in Glean.${cat}.${name}`);
        } else {
          record(
            false,
            `${methodOrLabel} should exist in Glean.${cat}.${name}`,
            undefined,
            `${obj.loc.source}:${obj.loc.start.line}`
          );
          return;
        }

        let object = Glean[cat][name];
        let method = methodOrLabel;
        if (typeof Glean[cat][name][methodOrLabel] == "object") {
          method = getMemberName(
            parent.parent.parent.parent.obj,
            parent.parent.parent.obj
          );
          if (!method) {
            return;
          }
          object = Glean[cat][name][methodOrLabel];
        }

        if (method in object) {
          ok(true, `${method} exists`);
          is(
            typeof object[method],
            "function",
            `${method} should be a function`
          );
        } else {
          record(
            false,
            `${method} should exist`,
            undefined,
            `${obj.loc.source}:${obj.loc.start.line}`
          );
        }
      }
    } else {
      let prefix = getPrefix(parent.parent.obj, parent.obj);
      if (prefix) {
        if (Object.keys(Glean[cat]).some(key => key.startsWith(prefix))) {
          ok(
            true,
            `some metric names in Glean.${cat} have the prefix ${prefix}`
          );
        } else {
          record(
            false,
            `some metric names in Glean.${cat} should start with ${prefix}`,
            undefined,
            `${obj.loc.source}:${obj.loc.start.line}`
          );
        }
      }
    }
  }
}

add_task(async function checkGleanMetrics() {
  await checkApplicationScripts((text, options) => {
    if (text.includes("Glean.")) {
      recursivelyCheckForGleanCalls(Reflect.parse(text, options).body);
    }
  });
});
