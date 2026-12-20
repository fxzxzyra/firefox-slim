# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

## The Enterprise Policies feature is aimed at system administrators
## who want to deploy these settings across several Firefox installations
## all at once. This is traditionally done through the Windows Group Policy
## feature, but the system also supports other forms of deployment.
## These are short descriptions for individual policies, to be displayed
## in the documentation section in about:policies.

policy-3rdparty = Set policies that WebExtensions can access via chrome.storage.managed.

policy-AllowedDomainsForApps = Define domains allowed to access Google Workspace.

policy-AllowFileSelectionDialogs = Allow file selection dialogs.

policy-Authentication = Configure integrated authentication for websites that support it.

policy-AutoLaunchProtocolsFromOrigins = Define a list of external protocols that can be used from listed origins without prompting the user.

policy-Backup = Disable backup or restore of profile data.

policy-BlockAboutAddons = Block access to the Add-ons Manager (about:addons).

policy-BlockAboutConfig2 = Block access to Advanced Preferences (about:config).

policy-BlockAboutProfiles2 = Block access to About Profiles (about:profiles).

policy-BlockAboutSupport2 = Block access to Troubleshooting Information (about:support).

policy-Bookmarks = Create bookmarks in the Bookmarks toolbar, Bookmarks menu, or a specified folder inside them.

policy-CaptivePortal = Enable or disable captive portal support.

policy-CertificatesDescription = Add certificates or use built-in certificates.

policy-ClearOnShutdown = Clear browsing data when { -brand-short-name } closes.

# CNSA 2.0 is the United States National Security Agency's Commercial National
# Security Algorithm Suite 2.0. ML-KEM-1024 is a post-quantum key agreement
# algorithm. Neither should be translated.
policy-CNSA2KeyAgreementEnabled = Enable the CNSA 2.0 ML-KEM-1024 key agreement for TLS.

policy-Cookies = Allow or deny websites to set cookies.

# Containers in this context is referring to container tabs in Firefox.
policy-Containers = Set policies related to containers.

policy-DisabledCiphers = Disable ciphers.

policy-DefaultDownloadDirectory = Set the default download directory.

policy-DefaultSerialGuardSetting = Control use of the Serial API.

policy-DisableDeveloperTools = Block access to the developer tools.

policy-DisableEncryptedClientHello = Disable use of the TLS feature Encrypted Client Hello (ECH).

policy-DisableFeedbackCommands = Disable commands to send feedback from the Help menu (Submit Feedback and Report Deceptive Site).



# Firefox Screenshots is the name of the feature, and should not be translated.
policy-DisableFirefoxScreenshots = Disable the Firefox Screenshots feature.

policy-DisableFirefoxStudies = Prevent { -brand-short-name } from running studies.

policy-DisableForgetButton = Prevent access to the Forget button.

policy-DisableFormHistory = Don’t remember search and form history.

policy-DisablePrimaryPasswordCreation = If true, a Primary Password can’t be created.

policy-DisablePrivateBrowsing = Disable Private Browsing.

policy-DisableProfileImport = Disable the menu command to Import data from another browser.

policy-DisableProfileRefresh2 = Disable the Refresh { -brand-short-name } button in Troubleshooting Information (about:support) and on support.mozilla.org, as well as the prompt offering to refresh { -brand-short-name } when it hasn’t been used for a while.

policy-DisableRemoteImprovements = Prevent { -brand-short-name } from applying performance, stability, and feature changes between updates.

policy-DisableRemoteSettingsAndAcceptSecurityConsequences = Disable remote settings.

policy-DisableSafeMode2 = Disable restarting in Troubleshoot Mode (Safe Mode).

policy-DisableSecurityBypass = Prevent the user from bypassing certain security warnings.


policy-DisableSystemAddonUpdate = Prevent the browser from installing and updating system add-ons.

policy-DisableTelemetry = Turn off Telemetry.

policy-DisplayBookmarksToolbar = Display the Bookmarks Toolbar by default.

policy-DisplayMenuBar = Display the Menu Bar by default.

policy-DownloadDirectory = Set and lock the download directory.

# “lock” means that the user won’t be able to change this setting
policy-EnableTrackingProtection = Enable or disable Content Blocking and optionally lock it.

# “lock” means that the user won’t be able to change this setting
policy-EncryptedMediaExtensions = Enable or disable Encrypted Media Extensions and optionally lock it.

policy-ExemptDomainFileTypePairsFromFileTypeDownloadWarnings = Disable warnings based on file extension for specific file types on domains.

# A “locked” extension can’t be disabled or removed by the user. This policy
# takes 3 keys (“Install”, ”Uninstall”, ”Locked”), you can either keep them in
# English or translate them as verbs.
policy-Extensions = Install, uninstall or lock extensions. The Install option takes URLs or paths as parameters. The Uninstall and Locked options take extension IDs.

policy-ExtensionSettings = Manage all aspects of extension installation.

policy-ExtensionUpdate = Enable or disable automatic extension updates.

policy-GoToIntranetSiteForSingleWordEntryInAddressBar = Force direct intranet site navigation instead of searching when typing single word entries in the address bar.

policy-Handlers = Configure default application handlers.

policy-HardwareAcceleration = If false, turn off hardware acceleration.

# “lock” means that the user won’t be able to change this setting
policy-Homepage = Set and optionally lock the homepage.

policy-HttpAllowlist = Origins that will not be upgraded to HTTPS.

policy-HttpsOnlyMode = Allow HTTPS-Only Mode to be enabled.

policy-InstallAddonsPermission = Allow certain websites to install add-ons.


## Do not translate "SameSite", it's the name of a cookie attribute.

policy-LegacySameSiteCookieBehaviorEnabled = Enable default legacy SameSite cookie behavior setting.

policy-LegacySameSiteCookieBehaviorEnabledForDomainList = Revert to legacy SameSite behavior for cookies on specified sites.

##

policy-LocalFileLinks = Allow specific websites to link to local files.

policy-LocalNetworkAccess = Enable or disable local network access checks.

policy-ManagedBookmarks = Configures a list of bookmarks managed by an administrator that cannot be changed by the user.

policy-PrimaryPassword = Require or prevent using a Primary Password.

policy-PrintingEnabled = Enable or disable printing.

policy-NetworkPrediction = Enable or disable network prediction (DNS prefetching).

policy-NoDefaultBookmarks = Disable creation of the default bookmarks bundled with { -brand-short-name }, and the Smart Bookmarks (Most Visited, Recent Tags). Note: this policy is only effective if used before the first run of the profile.

# Post-quantum refers to cryptography that is safe from attacks by quantum
# computers. See https://en.wikipedia.org/wiki/Post-quantum_cryptography
policy-PostQuantumKeyAgreementEnabled = Enable post-quantum key agreement for TLS.

policy-Permissions2 = Configure permissions for camera, microphone, location, notifications, and autoplay.

policy-PictureInPicture = Enable or disable Picture-in-Picture.

policy-PopupBlocking2 = Allow certain websites to display popups and be redirected by third-party frames.

policy-Preferences = Set and lock the value for a subset of preferences.

policy-PrivateBrowsingModeAvailability = Set availability of private browsing mode.

policy-PromptForDownloadLocation = Ask where to save files when downloading.

policy-Proxy = Configure proxy settings.

policy-RequestedLocales = Set the list of requested locales for the application in order of preference.

policy-SanitizeOnShutdown2 = Clear navigation data on shutdown.

policy-SearchBar = Set the default location of the search bar. The user is still allowed to customize it.

policy-SearchEngines2 = Configure search engine settings.

policy-SearchSuggestEnabled = Enable or disable search suggestions.

# For more information, see https://wikipedia.org/wiki/PKCS_11
policy-SecurityDevices2 = Add or delete PKCS #11 modules.

policy-ShowHomeButton = Show the home button on the toolbar.

policy-SitePolicies = Site specific policies.

# ”You represent that...” means ”You confirm/declare that...”
policy-SkipTermsOfUse2 = Do not display the Terms of Use and Privacy Notice upon startup. You represent that you accept and have the authority to accept the Terms of Use on behalf of all individuals to whom you provide access to this browser.

policy-SSLVersionMax = Set the maximum SSL version.

policy-SSLVersionMin = Set the minimum SSL version.

policy-StartDownloadsInTempDirectory = Force downloads to start off in a local, temporary location rather than the default download directory.

policy-SupportMenu = Add a custom support menu item to the help menu.

policy-UserMessaging = Don’t show certain messages to the user.

policy-UseSystemPrintDialog = Print using the system print dialog.

policy-VisualSearchEnabled = Enable or disable visual search.

# “format” refers to the format used for the value of this policy.
policy-WebsiteFilter = Block websites from being visited. See documentation for more details on the format.

# Do not translate "XSLTProcessor" as it is the name of an API interface.
policy-XSLTEnabled = Enable or disable support for the XSLTProcessor JavaScript API and the XSLT processing instruction.
