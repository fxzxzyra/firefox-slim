export const FeatureManifest: {
    "no-feature-firefox-desktop": {
        description: string;
        owner: string;
        applications: string[];
        hasExposure: boolean;
        allowCoenrollment: boolean;
        variables: {};
    };
    testFeature: {
        description: string;
        owner: string;
        applications: string[];
        hasExposure: boolean;
        isEarlyStartup: boolean;
        variables: {
            enabled: {
                type: string;
                description: string;
            };
            testInt: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            testSetString: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    testPlatformExposureFeature: {
        description: string;
        owner: string;
        applications: string[];
        hasExposure: boolean;
        exposureDescription: string;
        isEarlyStartup: boolean;
        variables: {
            enabled: {
                type: string;
                description: string;
            };
        };
    };
    "nimbus-qa-1": {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            value: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    "nimbus-qa-2": {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            value: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    prefFlips: {
        description: string;
        owner: string;
        hasExposure: boolean;
        allowCoenrollment: boolean;
        variables: {
            prefs: {
                type: string;
                description: string;
            };
        };
        schema: {
            uri: string;
            path: string;
        };
    };
    search: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            scotchBonnetEnableOverride: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            trendingRequireSearchMode: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            trendingMaxResultsNoSearchMode: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            targetExperiment: {
                type: string;
                description: string;
            };
            visualSearchEnabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            highlightToSearchEnabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            highlightToSearchIgnoredSites: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            highlightToSearchDetectPageMenus: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    searchConfiguration: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            experiment: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            extraParams: {
                type: string;
                description: string;
            };
            separatePrivateDefaultUIEnabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            separatePrivateDefaultUrlbarResultEnabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    urlbar: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            actionsOnboardingTimesToShow: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            addonsFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            addonsShowLessFrequentlyCap: {
                type: string;
                description: string;
            };
            allowSearchSuggestionsForSimpleOrigins: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            ampFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            ampMatchingStrategy: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            autoFillAdaptiveHistoryEnabled: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            autoFillAdaptiveHistoryMinCharsThreshold: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            autoFillAdaptiveHistoryUseCountThreshold: {
                type: string;
                description: string;
            };
            autoFillAdaptiveHistoryUrlMinPicks: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            autoFillAdaptiveHistoryUrlPicksAgeDays: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            autoFillBackspaceBlockDurationMs: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            autoFillBackspaceThreshold: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            autoFillDismissalBlockDurationMs: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            deduplicationEnabled: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            fakespotFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            flightStatusFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            importantDatesFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            keywordExposureResults: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            marketFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            mdnFeatureGate: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            merinoClientVariants: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            merinoEndpointURL: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            merinoOhttpConfigURL: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            merinoOhttpRelayURL: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            merinoProviders: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            merinoTimeoutMs: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            exposureResults: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            showExposureResults: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            quickSuggestAmpTopPickCharThreshold: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestAmpTopPickScoreForLargeIcon: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            quickSuggestDynamicSuggestionTypes: {
                type: string;
                setPref: {
                    pref: string;
                    branch: string;
                };
                description: string;
            };
            quickSuggestEnabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestImpressionCapsSponsoredEnabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestImpressionCapsNonSponsoredEnabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestMlInitDelaySeconds: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestMlEnabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestNonSponsoredEnabled: {
                type: string;
                description: string;
            };
            quickSuggestNonSponsoredIndex: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestOnlineAvailable: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestRankingMode: {
                type: string;
                fallbackPref: string;
                description: string;
                enum: string[];
            };
            quickSuggestScoreMap: {
                type: string;
                description: string;
            };
            quickSuggestSettingsUi: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestSponsoredEnabled: {
                type: string;
                description: string;
            };
            quickSuggestSponsoredIndex: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            quickSuggestSponsoredPriority: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            realtimeMinKeywordLength: {
                type: string;
                description: string;
            };
            realtimeShowLessFrequentlyCap: {
                type: string;
                description: string;
            };
            recentSearchesFeatureGate: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            recentSearchesMaxResults: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            resultExplanationsFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            showDebuggingIcons: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            sportsFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            suggestCalculator: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            temporalFeatureGate: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            trackerCountFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            unitConversionEnabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            weatherFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            weatherKeywordsMinimumLength: {
                type: string;
                description: string;
            };
            weatherShowLessFrequentlyCap: {
                type: string;
                description: string;
            };
            weatherUiTreatment: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            wikipediaFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            yelpMinKeywordLength: {
                type: string;
                description: string;
            };
            yelpMlEnabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            yelpFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            yelpServiceResultDistinction: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            yelpShowLessFrequentlyCap: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            yelpSuggestNonPriorityIndex: {
                type: string;
                description: string;
            };
            yelpSuggestPriority: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            yelpRealtimeFeatureGate: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            originsAlternativeEnable: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            originsDaysCutOff: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pagesAlternativeEnable: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pagesNumSampledVisits: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pagesHalfLifeDays: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pagesMaxVisitGap: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pagesViewTimeSeconds: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pageViewTimeIfManyKeypressesSeconds: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            manyKeypresses: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pagesVeryHighWeight: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pagesHighWeight: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pagesMediumWeight: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            pagesLowWeight: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    aboutwelcome: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        isEarlyStartup: boolean;
        variables: {
            enabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            id: {
                type: string;
                description: string;
            };
            screens: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            languageMismatchEnabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            transitions: {
                type: string;
                description: string;
            };
            backdrop: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            toolbarButtonEnabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    preonboarding: {
        description: string;
        owner: string;
        hasExposure: boolean;
        isEarlyStartup: boolean;
        variables: {
            enabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            screens: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            requireAction: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            currentVersion: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            minimumVersion: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            firstRunURL: {
                type: string;
                fallbackPref: string;
                description: string;
            };
        };
    };
    moreFromMozilla: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            enabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            template: {
                type: string;
                fallbackPref: string;
                description: string;
            };
        };
    };
    firefoxBridge: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    diskCache: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            diskCacheEnabled: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            diskCacheEncryptionEnabled: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    newtab: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        isEarlyStartup: boolean;
        variables: {
            newTheme: {
                type: string;
                description: string;
            };
            customizationMenuEnabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            prefsButtonIcon: {
                type: string;
                description: string;
            };
            topSitesContileEnabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
            topSitesUseAdditionalTilesFromContile: {
                type: string;
                description: string;
            };
        };
    };
    sessionRestore: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            startupBehavior: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    sessionRestoreNewTab: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            showSetting: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    screenshots: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            buttonOnToolbarByDefault: {
                type: string;
                description: string;
            };
        };
    };
    upgradeDialog: {
        description: string;
        owner: string;
        hasExposure: boolean;
        isEarlyStartup: boolean;
        variables: {
            enabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
        };
    };
    includeForWebPush: {
        description: string;
        owner: string;
        hasExposure: boolean;
        allowCoenrollment: boolean;
        variables: {};
    };
    privacySecurityMessaging: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            blockingMilestoneMessagingEnabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            blockingMilestones: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            blockingMilestoneUpdateInterval: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    whatsNewPage: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            overrideUrl: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            maxVersion: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            minVersion: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            disableWNP: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    privateWindowRedesign: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            pbwRedesignGate: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    protectionsPanelRedesign: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            protectionsPanelRedesignGate: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    pictureinpicture: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            title: {
                type: string;
                description: string;
            };
            message: {
                type: string;
                description: string;
            };
            showIconOnly: {
                type: string;
                description: string;
            };
            oldToggle: {
                type: string;
                description: string;
            };
            displayDuration: {
                type: string;
                description: string;
            };
        };
    };
    glean: {
        description: string;
        owner: string;
        applications: string[];
        hasExposure: boolean;
        allowCoenrollment: boolean;
        variables: {
            gleanMetricConfiguration: {
                type: string;
                description: string;
            };
        };
    };
    gleanInternalSdk: {
        description: string;
        owner: string;
        applications: string[];
        hasExposure: boolean;
        variables: {
            finalInactive: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gleanMetricConfiguration: {
                type: string;
                description: string;
            };
            gleanMaxPingsPerMinute: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            enableFOGTransport: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    legacyTelemetry: {
        description: string;
        owner: string;
        applications: string[];
        hasExposure: boolean;
        variables: {
            disabledPings: {
                type: string;
                description: string;
            };
            disableMainPingScalars: {
                type: string;
                description: string;
            };
            disableMainPingHgrams: {
                type: string;
                description: string;
            };
        };
    };
    browserLowMemoryPrefs: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            lowMemoryResponseMask: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            lowMemoryResponseOnWarn: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            tabsUnloadOnLowMemory: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    echPrefs: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            tlsEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            h3Enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            forceWaitHttpsRR: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            insecureFallback: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            tlsGreaseProb: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            h3GreaseEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            disableGreaseOnFallback: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            greasePaddingSize: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    dohPrefs: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            nativeHTTPSRecords: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networking: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            preconnect: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            enableOffMainThreadStreamDecompression: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            offMainThreadStreamDecompressionThreshold: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            http3UseNSPRForIO: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            prefetchNext: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networkingEarlyHints: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            ehPreloadEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            ehPreconnectEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networkingDNS: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            dnsMaxPriorityThreads: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            dnsMaxAnyPriorityThreads: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            maxDnsCacheEntries: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            dnsGracePeriod: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            dnsNegativeCacheExpiration: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networkingCongestionControl: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            http3CCalgorithm: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            http3SlowStartAlgorithm: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            http3HyStartAlternativeCssBaseline: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            http3SpuriousRecovery: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            http3Abe: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            http3EcnMark: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networkingConnections: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            httpMaxConnections: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            httpMaxPersistentConnectionsPerServer: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            httpMaxUrgentStartExcessiveConnectionsPerHost: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            speculativeConnectionLimit: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            happyEyeballsEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            happyEyeballsResolutionDelay: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            happyEyeballsConnectionAttemptDelay: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networkingSendOnDataFinished: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            sendOnDataFinished: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            sendOnDataFinishedFromInputStreamPump: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            sendOnDataFinishedToHtml5parser: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            sendOnDataFinishedToCssLoader: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networkingBannedPorts: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            bannedPortList: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    localNetworkAccess: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enableLNAWithETPStrict: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            blockTrackers: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            lnaPromptsEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            lnaFeatureEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            blockInsecureContexts: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    essentialFallbackDomains: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            essentialDomainsEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    disableHttp3: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            withThirdPartyRoots: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networkPrioritization: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            priorityHeader: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            fetchPriority: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            h3FetchPriority: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            sendNoRFC7540Setting: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            h2deps: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            h3BackgroundTabDeprioritization: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            documentPriorityIncremental: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            imagePriorityIncremental: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            imageAdjustLayoutPriority: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadScriptLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadScriptHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadScriptAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustModuleScriptLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustModuleScriptHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustModuleScriptAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustAsyncOrDeferScriptLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustAsyncOrDeferScriptHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustAsyncOrDeferScriptAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustScriptInHeadLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustScriptInHeadHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustScriptInHeadAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustOtherScriptLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustOtherScriptHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustOtherScriptAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadFontLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadFontHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadFontAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadFetchLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadFetchHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadFetchAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustDeferredStyleLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustDeferredStyleHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustDeferredStyleAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadStyleLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadStyleHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustLinkPreloadStyleAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustNonDeferredStyleLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustNonDeferredStyleHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustNonDeferredStyleAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustGlobalFetchApiLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustGlobalFetchApiHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustGlobalFetchApiAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustImagesLow: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustImagesHigh: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            adjustImagesAuto: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            lowerTrackersPriority: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            enableHttpTailing: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            httpTailingUrgency: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            httpTailingDelayQuantum: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            httpTailingDelayQuantumAfterDCL: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            httpTailingMaxDelay: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            httpTailingTotalMaxDelay: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networkingAuth: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            redirectForAuthRetriesEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    networkingDenyIpAddrAny: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            denyIpAddrAny: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    compressionDictionaries: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enableDictionaries: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    streamingUpload: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enableFetchStreamingUpload: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    pingsender: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            backgroundTaskEnabled: {
                type: string;
                fallbackPref: string;
                description: string;
            };
        };
    };
    dapTelemetry: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                description: string;
            };
            task1Enabled: {
                type: string;
                description: string;
            };
            task1TaskId: {
                type: string;
                description: string;
            };
            visitCountingEnabled: {
                type: string;
                description: string;
            };
            visitCountingExperimentList: {
                type: string;
                description: string;
            };
        };
    };
    dapIncrementality: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            measurementType: {
                type: string;
                description: string;
            };
            advertiser: {
                type: string;
                description: string;
            };
            taskId: {
                type: string;
                description: string;
            };
            length: {
                type: string;
                description: string;
            };
            timePrecision: {
                type: string;
                description: string;
            };
            visitCountUrls: {
                type: string;
                description: string;
            };
            referrerUrls: {
                type: string;
                description: string;
            };
            targetUrls: {
                type: string;
                description: string;
            };
            unknownReferrerBucket: {
                type: string;
                description: string;
            };
            unknownReferrerMetricName: {
                type: string;
                description: string;
            };
        };
    };
    dapAggregators: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            leader_url: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            leader_hpke: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            helper_url: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            helper_hpke: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    etpLevel2PBMPref: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    etpStrictFeatures: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            features: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    thirdPartyCookieBlocking: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            enabledPBM: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    googleSafeBrowsingV5: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    safeBrowsingRealTime: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            globalCacheEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            simulationEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            simulationCacheTTLSec: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            simulationHitProbability: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            simulationNegativeCacheEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            simulationNegativeCacheTTLSec: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    fingerprintingProtection: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabledNormal: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            enabledPrivate: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            overrides: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            fdlibm_math: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            canvas_random_use_siphash: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            enabledBaseline: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            overridesBaseline: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    userCharacteristics: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            currentVersion: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    mediaCapabilities: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            webrtcEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            webrtcAllowlist: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            legacyEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            legacyAllowlist: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    migrationWizard: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            showImportAll: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            showPreferencesEntrypoint: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            aboutWelcomeBehavior: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            migrateExtensions: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            chromeCanRequestPermissions: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    mixedContentUpgrading: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    gc: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            max_nursery_size: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            min_nursery_size: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_allocation_threshold_mb: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_balanced_heap_limits: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_compacting: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_generational: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_heap_growth_factor: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_helper_thread_ratio: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_high_frequency_large_heap_growth: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_high_frequency_small_heap_growth: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_high_frequency_time_limit_ms: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_incremental: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            incremental_weakmap: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_incremental_slice_ms: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_large_heap_incremental_limit: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_large_heap_size_min_mb: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_low_frequency_heap_growth: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_malloc_threshold_base_mb: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_max_empty_chunk_count: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_max_helper_threads: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_min_empty_chunk_count: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_parallel_marking: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_parallel_marking_threshold_mb: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_max_parallel_marking_threads: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_per_zone: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_small_heap_incremental_limit: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_small_heap_size_max_mb: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            gc_urgent_threshold_mb: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            nursery_eager_collection_threshold_kb: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            nursery_eager_collection_threshold_percent: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            nursery_eager_collection_timeout_ms: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            nursery_max_time_goal_ms: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    jsParallelParsing: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    jitThresholds: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            blinterp_threshold: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            baseline_threshold: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            ion_threshold: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            ion_bailout_threshold: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            ion_offthread_compilation: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            inlining_max_length: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    jitHintsCache: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    scriptloader: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            bytecode_cache_strategy: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            delazification_strategy: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            delazification_max_size: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            delazification_min_mem: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            speculate_async_enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            speculate_link_preload_enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            speculate_non_parser_inserted_enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            speculate_enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            navigation_cache_enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    speculationRulesPrefetch: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            dryRun: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    opaqueResponseBlocking: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        isEarlyStartup: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            javascriptValidator: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            filterFetchResponse: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            mediaExceptionsStrategy: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    powerSaver: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            reduceFrameRates: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            mediaAutoPlay: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            backgroundTimerMinTime: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            backgroundTimerRegenerationRate: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    bookmarks: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enableBookmarksToolbar: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            showOtherBookmarks: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    backgroundThreads: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            use_low_power: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            lower_mainthread_priority_in_background: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    phc: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            phcEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            phcMinRamMB: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            phcAvgDelayFirst: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            phcAvgDelayNormal: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            phcAvgDelayPageReuse: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            phcAvgDelayContentFirst: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            phcAvgDelayContentNormal: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            phcAvgDelayContentPageReuse: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            phcMaxSize: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    mailto: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            dialog: {
                type: string;
                description: string;
            };
        };
    };
    nimbusIsReady: {
        description: string;
        owner: string;
        hasExposure: boolean;
        applications: string[];
        variables: {
            eventCount: {
                description: string;
                type: string;
            };
        };
    };
    nimbusTelemetry: {
        description: string;
        owner: string;
        hasExposure: boolean;
        applications: string[];
        variables: {
            gleanMetricConfiguration: {
                description: string;
                type: string;
            };
            nimbusTargetingEnvironment: {
                description: string;
                type: string;
            };
            reducedEnrollmentStatusTelemetryEnabled: {
                description: string;
                type: string;
            };
        };
        schema: {
            uri: string;
            path: string;
        };
    };
    httpsFirst: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            enabledPbm: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            enabledSchemeless: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            backgroundTimerMs: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    netErrorSearchCTA: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    backupService: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            sqlitePagesPerStep: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            sqliteStepDelayMs: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            idleThresholdSeconds: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            minTimeBetweenBackupsSeconds: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            archiveKillswitch: {
                type: string;
                description: string;
            };
            restoreKillswitch: {
                type: string;
                description: string;
            };
        };
    };
    pqcrypto: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            tlsEnableMlkem: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            h3EnableMlkem: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            dtlsWebRTCEnableMlkem: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    dtlsWebRTC: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            tlsVersionDTLS: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    certCompression: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            tlsEnableZlib: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            h3EnableZlib: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            tlsEnableBrotli: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            h3EnableBrotli: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            tlsEnableZstd: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            h3EnableZstd: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    bounceTrackingProtection: {
        description: string;
        owner: string;
        isEarlyStartup: boolean;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            mode: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            requireStatefulBounces: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    remoteTabManagement: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            closeTabsEnabled: {
                description: string;
                type: string;
                fallbackPref: string;
            };
        };
    };
    crlite: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            channel: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            mode: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            timestamps_for_coverage: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    resourceMonitor: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    sidebar: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            minVersion: {
                type: string;
                description: string;
            };
            revamp: {
                type: string;
                description: string;
            };
            verticalTabs: {
                type: string;
                description: string;
            };
            visibility: {
                type: string;
                description: string;
            };
        };
    };
    certificateTransparency: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            mode: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    tabNotes: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    tabGroups: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    tabContextMenu: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            altStructureEnabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    externalLinkHandling: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            openBehavior: {
                description: string;
                type: string;
                enum: number[];
                fallbackPref: string;
            };
        };
    };
    smartblockEmbeds: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    storageAccessHeuristics: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            popup_past_interaction: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            popup_interaction: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            navigation: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            redirect: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            redirect_tracker: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    "partitioned-cookie-attribute": {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            chipsMigrationTarget: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            chipsPartitionLimitEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            chipsPartitionLimitDryRun: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            chipsPartitionLimitByteCapacity: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            chipsAffectsTCP: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    trackingProtectionExperimentation: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            deferAnnotationEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    contentClassifier: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            protectionEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            protectionEngines: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            protectionEnginesPbmode: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            annotationEnabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            annotationEngines: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            annotationEnginesPbmode: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            mirrorMode: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            skipURLClassifier: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    "auto-pip": {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    "urlbar-ime-search": {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    "web-rtc-global-mute-toggles": {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    "jpeg-xl": {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                description: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    windowsUIAutomation: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                description: string;
                enum: number[];
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    deletePrivate: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    fireButton: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            flow: {
                type: string;
                enum: string[];
                fallbackPref: string;
                description: string;
            };
        };
    };
    webApps: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    xpcom: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            low_commit_space_threshold_mb: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            low_commit_space_threshold_percent: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    layout: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            lower_priority_refresh_driver_during_load: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            sessionstore_max_tabs_undo: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            sessionstore_max_windows_undo: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            sessionstore_interval: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            sessionhistory_max_total_viewers: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            smooth_scroll: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            frame_rate: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            frame_rate_throttled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            min_background_timeout_value_without_budget_throttling: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            timeout_throttling_delay: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            initialpaint_delay: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            initialpaint_delay_oopif: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            page_load_deprioritization_period: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    ipc: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            backend_mach: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            process_count: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            process_count_web_isolated: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            preallocated_process_count: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            priority_manager_enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            priority_manager_background_grace_period_ms: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            priority_manager_background_perceivable_grace_period_ms: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            priority_manager_background_uses_ecoqos: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    graphics: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            gfx_webrender_all: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            layers_acceleration_force_enabled: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    image: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            image_cache_size: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
            image_mem_decode_bytes_at_a_time: {
                description: string;
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
            };
        };
    };
    walletCustomSchemes: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabledSchemes: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    macAppMenuSetAsDefault: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            shown: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    contentSharing: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
            serverUrl: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    urlbarShareButton: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    referrals: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    webNotificationsPermissionUi: {
        description: string;
        owner: string;
        hasExposure: boolean;
        exposureDescription: string;
        variables: {
            headline: {
                type: string;
                description: string;
            };
            body: {
                type: string;
                description: string;
            };
            primaryCtaLabel: {
                type: string;
                description: string;
            };
            primaryCtaAccessKey: {
                type: string;
                description: string;
            };
            secondaryCtaLabel: {
                type: string;
                description: string;
            };
            secondaryCtaAccessKey: {
                type: string;
                description: string;
            };
            logoUrl: {
                type: string;
                description: string;
            };
            useSiteFavicon: {
                type: string;
                description: string;
            };
            activationTargeting: {
                type: string;
                description: string;
            };
            headlineL10nId: {
                type: string;
                description: string;
            };
            bodyL10nId: {
                type: string;
                description: string;
            };
            primaryCtaLabelL10nId: {
                type: string;
                description: string;
            };
            secondaryCtaLabelL10nId: {
                type: string;
                description: string;
            };
        };
    };
    editContext: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    nova: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
    trustedTypesReadinessTelemetry: {
        description: string;
        owner: string;
        hasExposure: boolean;
        variables: {
            enabled: {
                type: string;
                setPref: {
                    branch: string;
                    pref: string;
                };
                description: string;
            };
        };
    };
};
