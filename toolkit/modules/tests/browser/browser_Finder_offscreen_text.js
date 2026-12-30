/* Any copyright is dedicated to the Public Domain.
 * http://creativecommons.org/publicdomain/zero/1.0/ */

add_task(async function test_offscreen_text() {
  // Generate URI of a big DOM that contains the target text at several
  // line positions (to force some targets to be offscreen).
  const linesToGenerate = 155;
  const linesToInsertTargetText = [5, 50, 150];
  let targetCount = linesToInsertTargetText.length;
  let t = 0;
  const TARGET_TEXT = "findthis";

  let URI = "<body>";
  for (let i = 0; i < linesToGenerate; i++) {
    URI += i + "<br>";
    if (t < targetCount && linesToInsertTargetText[t] == i) {
      URI += TARGET_TEXT;
      t++;
    }
  }
  URI += "</body>";

  await BrowserTestUtils.withNewTab(
    {
      gBrowser,
      url: "data:text/html;charset=utf-8," + encodeURIComponent(URI),
    },
    async function (browser) {
      let finder = browser.finder;
      let listener = {
        onFindResult() {
          ok(false, "callback wasn't replaced");
        },
      };
      finder.addResultListener(listener);

      function waitForFind() {
        return new Promise(resolve => {
          listener.onFindResult = resolve;
        });
      }

      // Find each of the targets.
      for (let t = 0; t < targetCount; ++t) {
        let promiseFind = waitForFind();
        if (t == 0) {
          finder.fastFind(TARGET_TEXT, false, false);
        } else {
          finder.findAgain(TARGET_TEXT, false, false, false);
        }
        let findResult = await promiseFind;
        is(
          findResult.result,
          Ci.nsITypeAheadFind.FIND_FOUND,
          "Found target " + t
        );
      }

      // Find one more time and make sure we wrap.
      let promiseFind = waitForFind();
      finder.findAgain(TARGET_TEXT, false, false, false);
      let findResult = await promiseFind;
      is(
        findResult.result,
        Ci.nsITypeAheadFind.FIND_WRAPPED,
        "Wrapped to first target"
      );

      finder.removeResultListener(listener);
    }
  );
});

add_task(async function testClippedRangeFragments() {
  const html =
    '<span style="position: relative; left: -200vw">A</span><span>B</span>';
  await BrowserTestUtils.withNewTab(
    { gBrowser, url: "data:text/html," + encodeURIComponent(html) },
    async browser => {
      await SpecialPowers.spawn(browser, [], () => {
        const { FinderHighlighter } = ChromeUtils.importESModule(
          "resource://gre/modules/FinderHighlighter.sys.mjs"
        );
        const doc = content.document;
        const [first, second] = doc.querySelectorAll("span");
        const range = doc.createRange();
        range.setStart(first.firstChild, 0);
        range.setEnd(second.firstChild, 1);

        const highlighter = new FinderHighlighter(null);
        const { rectList, textList } = highlighter._getRangeRectsAndTexts(range);
        Assert.equal(rectList.length, 1, "Only the second fragment is visible");
        Assert.deepEqual(textList, ["B"], "Text follows the visible rectangle");
      });
    }
  );
});
