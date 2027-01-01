/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const embeds = [
  {
    matchPatterns: ["https://itisatracker.org/*"],
    shimId: "EmbedTestShim",
    displayName: "Test",
  },
  {
    matchPatterns: [
      "https://www.instagram.com/*",
      "https://platform.instagram.com/*",
    ],
    shimId: "InstagramEmbed",
    displayName: "Instagram",
  },
  {
    matchPatterns: ["https://www.tiktok.com/*"],
    shimId: "TikTokEmbed",
    displayName: "TikTok",
  },
  {
    matchPatterns: [
      "https://platform.twitter.com/*",
      "https://platform.x.com/*",
    ],
    shimId: "TwitterEmbed",
    displayName: "X",
  },
  {
    matchPatterns: ["https://*.disqus.com/*"],
    shimId: "DisqusEmbed",
    displayName: "Disqus",
  },
  {
    matchPatterns: ["https://*.sendtonews.com/*"],
    shimId: "SendToNewsEmbed",
    displayName: "STN Video",
  },
].map(({ matchPatterns, ...embed }) => ({
  ...embed,
  matcher: new MatchPatternSet(matchPatterns),
}));

const { STATE_ALLOWED_TRACKING_CONTENT, STATE_REPLACED_TRACKING_CONTENT } =
  Ci.nsIWebProgressListener;
const embedEvents =
  STATE_ALLOWED_TRACKING_CONTENT | STATE_REPLACED_TRACKING_CONTENT;

export const SmartBlockEmbeds = {
  getDisplayName(shimId) {
    return embeds.find(embed => embed.shimId === shimId).displayName;
  },

  getToggles(browser) {
    // In the future, we should add a flag specifically for smartblock embeds so that
    // these checks do not trigger when a non-embed-related shim is shimming
    // a smartblock compatible site, see Bug 1926461
    if (!(browser.getContentBlockingEvents() & embedEvents)) {
      return [];
    }

    const toggles = new Map();
    const log = JSON.parse(browser.getContentBlockingLog());
    for (const [origin, actions] of Object.entries(log)) {
      if (!actions.some(([flag]) => flag & embedEvents)) {
        continue;
      }
      const embed = embeds.find(({ matcher }) => matcher.matches(origin));
      if (!embed) {
        continue;
      }
      const { shimId, displayName } = embed;
      const allowed = actions.some(
        ([flag]) => flag & STATE_ALLOWED_TRACKING_CONTENT
      );
      if (allowed || !toggles.has(shimId)) {
        toggles.set(shimId, { shimId, displayName, allowed });
      }
    }
    return Array.from(toggles.values());
  },
};
