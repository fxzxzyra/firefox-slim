/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

#include "ProfileBuffer.h"
#include "platform.h"

#include "mozilla/ProfileBufferChunkManagerWithLocalLimit.h"
#include "mozilla/ProfileChunkedBuffer.h"

#include "gtest/gtest.h"

// Make sure we can record one entry and read it
TEST(ThreadProfile, InsertOneEntry)
{
  mozilla::ProfileBufferChunkManagerWithLocalLimit chunkManager(
      2 * (1 + uint32_t(sizeof(ProfileBufferEntry))) * 4,
      2 * (1 + uint32_t(sizeof(ProfileBufferEntry))));
  mozilla::ProfileChunkedBuffer profileChunkedBuffer(
      mozilla::ProfileChunkedBuffer::ThreadSafety::WithMutex, chunkManager);
  ProfileBuffer buffer(profileChunkedBuffer);
  const uint64_t position = buffer.AddEntry(ProfileBufferEntry::Time(123.1));
  ASSERT_EQ(buffer.BufferRangeStart(), position);
  int count = 0;
  profileChunkedBuffer.ReadEach(
      [&](mozilla::ProfileBufferEntryReader& aReader) {
        EXPECT_EQ(position,
                  aReader.CurrentBlockIndex().ConvertToProfileBufferIndex());
        EXPECT_EQ(ProfileBufferEntry::Kind::Time,
                  aReader.ReadObject<ProfileBufferEntry::Kind>());
        EXPECT_EQ(123.1, aReader.ReadObject<double>());
        ++count;
      });
  ASSERT_EQ(1, count);
}

// See if we can insert some entries
TEST(ThreadProfile, InsertEntriesNoWrap)
{
  mozilla::ProfileBufferChunkManagerWithLocalLimit chunkManager(
      100 * (1 + uint32_t(sizeof(ProfileBufferEntry))),
      100 * (1 + uint32_t(sizeof(ProfileBufferEntry))) / 4);
  mozilla::ProfileChunkedBuffer profileChunkedBuffer(
      mozilla::ProfileChunkedBuffer::ThreadSafety::WithMutex, chunkManager);
  ProfileBuffer buffer(profileChunkedBuffer);
  const int test_size = 50;
  for (int i = 0; i < test_size; i++) {
    buffer.AddEntry(ProfileBufferEntry::Time(i));
  }
  int times = 0;
  profileChunkedBuffer.ReadEach(
      [&](mozilla::ProfileBufferEntryReader& aReader) {
        EXPECT_EQ(ProfileBufferEntry::Kind::Time,
                  aReader.ReadObject<ProfileBufferEntry::Kind>());
        EXPECT_EQ(times, aReader.ReadObject<double>());
        ++times;
      });
  ASSERT_EQ(test_size, times);
}

// A sample with JIT return addresses can be referenced by a SameSample entry,
// but must not be copied.
TEST(ThreadProfile, DuplicateLastSampleWithJitReturnAddrs)
{
  mozilla::ProfileBufferChunkManagerWithLocalLimit chunkManager(4096, 256);
  mozilla::ProfileChunkedBuffer profileChunkedBuffer(
      mozilla::ProfileChunkedBuffer::ThreadSafety::WithMutex, chunkManager);
  ProfileBuffer buffer(profileChunkedBuffer);
  const ProfilerThreadId threadId = ProfilerThreadId::FromNumber(1);

  mozilla::Maybe<uint64_t> lastSample =
      mozilla::Some(buffer.AddThreadIdEntry(threadId));
  buffer.AddEntry(ProfileBufferEntry::Time(1.0));
  buffer.AddEntry(
      ProfileBufferEntry::JitReturnAddr(reinterpret_cast<void*>(0x1000)));

  // The last sample is in the current chunk, so it is referenced, not copied.
  const uint64_t sample = *lastSample;
  ASSERT_TRUE(buffer.DuplicateLastSample(
      threadId, 2.0, lastSample,
      /* aLastSampleHasJitReturnAddrs */ true, RunningTimes()));
  ASSERT_EQ(mozilla::Some(sample), lastSample);

  // Move on to a later chunk, so that duplication needs a copy.
  for (int i = 0; i < 100; i++) {
    buffer.AddEntry(ProfileBufferEntry::Time(3.0));
  }

  const uint64_t rangeEnd = buffer.BufferRangeEnd();
  ASSERT_FALSE(buffer.DuplicateLastSample(
      threadId, 4.0, lastSample,
      /* aLastSampleHasJitReturnAddrs */ true, RunningTimes()));
  ASSERT_EQ(rangeEnd, buffer.BufferRangeEnd());

  ASSERT_TRUE(buffer.DuplicateLastSample(
      threadId, 4.0, lastSample,
      /* aLastSampleHasJitReturnAddrs */ false, RunningTimes()));
  ASSERT_NE(mozilla::Some(sample), lastSample);
  ASSERT_TRUE(lastSample.isSome());
  const auto index =
      mozilla::ProfileBufferBlockIndex::CreateFromProfileBufferIndex(
          *lastSample);
  const bool found = profileChunkedBuffer.ReadAt(
      index, [&](mozilla::Maybe<mozilla::ProfileBufferEntryReader>&& aReader) {
        if (!aReader) {
          return false;
        }
        const auto kind = aReader->ReadObject<ProfileBufferEntry::Kind>();
        aReader->SetRemainingBytes(0);
        return aReader->CurrentBlockIndex() == index &&
               kind == ProfileBufferEntry::Kind::ThreadId;
      });
  ASSERT_TRUE(found);
}
