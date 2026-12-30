installdir = $(libdir)/$(MOZ_APP_NAME)
ifeq (.,$(DEPTH))
DIST = dist
else
DIST = $(DEPTH)/dist
endif
ABS_DIST = $(topobjdir)/dist

ifeq ($(MOZ_BUILD_APP),tools/rusttests)
# Rusttest tiers aren't a subset of regular ALL_TIERS, so define them separately
ALL_TIERS := pre-export export pre-compile rusttests
else
# All possible tiers
ALL_TIERS := artifact pre-export export pre-compile rust compile misc libs tools check
endif

# All tiers that may be used manually via `mach build $tier`
RUNNABLE_TIERS := $(ALL_TIERS)
ifndef MOZ_ARTIFACT_BUILDS
RUNNABLE_TIERS := $(filter-out artifact,$(RUNNABLE_TIERS))
endif

# All tiers that run automatically on `mach build`
TIERS := $(filter-out pre-compile check,$(RUNNABLE_TIERS))
ifndef COMPILE_ENVIRONMENT
TIERS := $(filter-out rust compile,$(TIERS))
endif
ifndef MOZ_RUST_TIER
TIERS := $(filter-out rust,$(TIERS))
endif

MOZILLA_DIR = $(topsrcdir)
