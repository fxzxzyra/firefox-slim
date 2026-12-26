/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "PuppetWidget.h"
#include "chrome/common/ipc_message.h"
#include "gtest/gtest.h"
#include "ipc/nsGUIEventIPC.h"
#include "mozilla/RefPtr.h"
#include "mozilla/TextEvents.h"
#include "mozilla/UniquePtr.h"

namespace mozilla {

MOZ_CAN_RUN_SCRIPT_BOUNDARY static bool InitializeKeyboardEditCommands(
    WidgetKeyboardEvent& aEvent, NativeKeyBindingsType aType) {
  return aEvent.InitEditCommandsFor(aType, Nothing());
}

static bool RoundTripKeyboardEvent(const WidgetKeyboardEvent& aIn,
                                   WidgetKeyboardEvent* aOut) {
  auto message = MakeUnique<IPC::Message>(MSG_ROUTING_NONE, 0);
  {
    IPC::MessageWriter writer(*message);
    IPC::ParamTraits<WidgetKeyboardEvent>::Write(&writer, aIn);
  }
  IPC::MessageReader reader(*message);
  return IPC::ParamTraits<WidgetKeyboardEvent>::Read(&reader, aOut);
}

TEST(KeyboardEditCommands, CachedCommandsSurviveIPCWithoutNativeWidget)
{
  WidgetKeyboardEvent event(true, eKeyDown, nullptr);
  event.mFlags.mIsSynthesizedForTests = true;
  event.mKeyNameIndex = KEY_NAME_INDEX_ArrowLeft;
  event.mKeyCode = NS_VK_LEFT;
  event.mModifiers = MODIFIER_CONTROL | MODIFIER_SHIFT;

  for (const auto type : {NativeKeyBindingsType::SingleLineEditor,
                          NativeKeyBindingsType::MultiLineEditor,
                          NativeKeyBindingsType::RichTextEditor}) {
    ASSERT_TRUE(InitializeKeyboardEditCommands(event, type));
    const auto& commands = event.EditCommandsConstRef(type);
    ASSERT_EQ(commands.Length(), 1u);
    EXPECT_EQ(commands[0], static_cast<CommandInt>(Command::SelectLeft2));
  }

  WidgetKeyboardEvent received(true, eKeyDown, nullptr);
  ASSERT_TRUE(RoundTripKeyboardEvent(event, &received));
  received.mFlags.mIsSynthesizedForTests = false;
  ASSERT_TRUE(received.AreAllEditCommandsInitialized());
  ASSERT_FALSE(received.mWidget);

  for (const auto type : {NativeKeyBindingsType::SingleLineEditor,
                          NativeKeyBindingsType::MultiLineEditor,
                          NativeKeyBindingsType::RichTextEditor}) {
    ASSERT_TRUE(InitializeKeyboardEditCommands(received, type));
    const auto& commands = received.EditCommandsConstRef(type);
    ASSERT_EQ(commands.Length(), 1u);
    EXPECT_EQ(commands[0], static_cast<CommandInt>(Command::SelectLeft2));
  }
}

TEST(KeyboardEditCommands, PreventedCommandsStayDisabledAfterIPC)
{
  WidgetKeyboardEvent event(true, eKeyDown, nullptr);
  event.mFlags.mIsSynthesizedForTests = true;
  event.mKeyNameIndex = KEY_NAME_INDEX_ArrowLeft;
  event.mKeyCode = NS_VK_LEFT;
  event.mModifiers = MODIFIER_CONTROL | MODIFIER_SHIFT;
  event.PreventNativeKeyBindings();

  WidgetKeyboardEvent received(true, eKeyDown, nullptr);
  ASSERT_TRUE(RoundTripKeyboardEvent(event, &received));
  ASSERT_TRUE(received.AreAllEditCommandsInitialized());
  for (const auto type : {NativeKeyBindingsType::SingleLineEditor,
                          NativeKeyBindingsType::MultiLineEditor,
                          NativeKeyBindingsType::RichTextEditor}) {
    EXPECT_TRUE(InitializeKeyboardEditCommands(received, type));
    EXPECT_TRUE(received.EditCommandsConstRef(type).IsEmpty());
  }
}

TEST(KeyboardEditCommands, DisconnectedPuppetRejectsUncachedCommands)
{
  RefPtr<widget::PuppetWidget> puppet = new widget::PuppetWidget(nullptr);
  WidgetKeyboardEvent event(true, eKeyDown, puppet);
  event.mKeyNameIndex = KEY_NAME_INDEX_ArrowLeft;
  event.mKeyCode = NS_VK_LEFT;

  EXPECT_FALSE(InitializeKeyboardEditCommands(
      event, NativeKeyBindingsType::SingleLineEditor));
  EXPECT_FALSE(
      event.IsEditCommandsInitialized(NativeKeyBindingsType::SingleLineEditor));
  EXPECT_FALSE(event.HasEditCommands());
}

}  // namespace mozilla
