/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "ScrollbarDrawingAndroid.h"

#include "nsIFrame.h"
#include "nsNativeTheme.h"

using namespace mozilla;
using namespace mozilla::widget;

LayoutDeviceIntSize ScrollbarDrawingAndroid::GetMinimumWidgetSize(
    nsPresContext* aPresContext, StyleAppearance aAppearance,
    nsIFrame* aFrame) {
  MOZ_ASSERT(nsNativeTheme::IsWidgetScrollbarPart(aAppearance));
  auto size =
      GetScrollbarSize(aPresContext, StyleScrollbarWidth::Auto, Overlay::Yes);
  return LayoutDeviceIntSize{size, size};
}

template <typename PaintBackendData>
void ScrollbarDrawingAndroid::DoPaintScrollbarThumb(
    PaintBackendData& aPaintData, const LayoutDeviceRect& aRect,
    ScrollbarKind aScrollbarKind, nsIFrame* aFrame, const ComputedStyle& aStyle,
    const ElementState& aElementState, const Colors& aColors,
    const DPIRatio& aDpiRatio) {
  // TODO(emilio): Maybe do like macOS and draw a stroke?
  const auto color =
      ComputeScrollbarThumbColor(aFrame, aStyle, aElementState, aColors);
  const bool horizontal = aScrollbarKind == ScrollbarKind::Horizontal;

  // Draw the thumb rect centered in the scrollbar.
  LayoutDeviceRect thumbRect(aRect);
  if (horizontal) {
    thumbRect.height *= 0.5f;
    thumbRect.y += thumbRect.height * 0.5f;
  } else {
    thumbRect.width *= 0.5f;
    thumbRect.x += thumbRect.width * 0.5f;
  }

  const LayoutDeviceCoord radius =
      (horizontal ? thumbRect.height : thumbRect.width) / 2.0f;
  ThemeDrawing::PaintRoundedRectWithRadius(aPaintData, thumbRect, color,
                                           sRGBColor::White(0.0f), 0.0f,
                                           radius / aDpiRatio, aDpiRatio);
}

bool ScrollbarDrawingAndroid::PaintScrollbarThumb(
    DrawTarget& aDt, const LayoutDeviceRect& aRect,
    ScrollbarKind aScrollbarKind, nsIFrame* aFrame, const ComputedStyle& aStyle,
    const ElementState& aElementState, const Colors& aColors,
    const DPIRatio& aDpiRatio) {
  DoPaintScrollbarThumb(aDt, aRect, aScrollbarKind, aFrame, aStyle,
                        aElementState, aColors, aDpiRatio);
  return true;
}

bool ScrollbarDrawingAndroid::PaintScrollbarThumb(
    WebRenderBackendData& aWrData, const LayoutDeviceRect& aRect,
    ScrollbarKind aScrollbarKind, nsIFrame* aFrame, const ComputedStyle& aStyle,
    const ElementState& aElementState, const Colors& aColors,
    const DPIRatio& aDpiRatio) {
  DoPaintScrollbarThumb(aWrData, aRect, aScrollbarKind, aFrame, aStyle,
                        aElementState, aColors, aDpiRatio);
  return true;
}

void ScrollbarDrawingAndroid::RecomputeScrollbarParams() {
  ConfigureScrollbarSize(6);
}
