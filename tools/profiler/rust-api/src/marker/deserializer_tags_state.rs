/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

use crate::json_writer::JSONWriter;
use crate::marker::schema::MarkerSchema;
use crate::marker::{deserialize_and_stream, ProfilerMarker};
use std::any::TypeId;
use std::collections::HashMap;
use std::sync::{LazyLock, RwLock};

static DESERIALIZER_TAGS_STATE: LazyLock<RwLock<DeserializerTagsState>> =
    LazyLock::new(|| RwLock::new(DeserializerTagsState::default()));

/// Assigns each marker type a tag for deserializing its payload.
#[derive(Default)]
struct DeserializerTagsState {
    /// Tags are one-based and limited to 250, matching the C++ registry.
    marker_type_id_to_deserializer_tag: HashMap<TypeId, u8>,
    /// Callbacks at index tag - 1 persist across profiler runs.
    marker_type_functions_1_based: Vec<MarkerTypeFunctions>,
}

/// Functions that will be stored per marker type, so we can serialize the marker
/// schema and stream the marker payload for a specific type.
#[derive(Clone, Copy)]
pub struct MarkerTypeFunctions {
    /// A function that returns the name of the marker type.
    pub marker_type_name_fn: fn() -> &'static str,
    /// A function that returns a `MarkerSchema`, which contains all the
    /// information needed to stream the display schema associated with a
    /// marker type.
    pub marker_type_display_fn: fn() -> MarkerSchema,
    /// A function that can read a serialized payload from bytes and streams it
    /// as JSON object properties.
    pub deserialize_and_stream_fn:
        unsafe fn(payload: *const u8, payload_size: usize, json_writer: &mut JSONWriter),
}

/// Get or insert the deserializer tag for a marker type. Tag zero is reserved;
/// at most 250 marker types are supported, matching the C++ registry.
pub fn get_or_insert_deserializer_tag<T>() -> u8
where
    T: ProfilerMarker + 'static,
{
    let type_id = TypeId::of::<T>();

    // Fast path: already-registered types only need a shared read lock.
    if let Some(deserializer_tag) = DESERIALIZER_TAGS_STATE
        .read()
        .unwrap()
        .marker_type_id_to_deserializer_tag
        .get(&type_id)
        .copied()
    {
        return deserializer_tag;
    }

    // Slow path: first registration takes the write lock and re-checks.
    let mut state = DESERIALIZER_TAGS_STATE.write().unwrap();
    if let Some(deserializer_tag) = state
        .marker_type_id_to_deserializer_tag
        .get(&type_id)
        .copied()
    {
        return deserializer_tag;
    }

    let type_count = state.marker_type_functions_1_based.len();
    assert!(
        type_count < 250,
        "Too many Rust marker payload types for the profiler tag size."
    );
    let deserializer_tag = type_count as u8 + 1;

    state
        .marker_type_id_to_deserializer_tag
        .insert(type_id, deserializer_tag);
    state
        .marker_type_functions_1_based
        .push(MarkerTypeFunctions {
            marker_type_name_fn: T::marker_type_name,
            marker_type_display_fn: T::marker_type_display,
            deserialize_and_stream_fn: deserialize_and_stream::<T>,
        });
    deserializer_tag
}

/// Copy a marker's callbacks so they can run without holding the registry lock.
pub fn get_marker_type_functions(deserializer_tag: u8) -> MarkerTypeFunctions {
    let state = DESERIALIZER_TAGS_STATE.read().unwrap();
    usize::from(deserializer_tag)
        .checked_sub(1)
        .and_then(|index| state.marker_type_functions_1_based.get(index))
        .copied()
        .expect("Failed to find the marker type functions for given deserializer tag")
}

/// Snapshot the callbacks before invoking schema producers, which may register
/// other marker types.
pub fn marker_type_functions() -> Vec<MarkerTypeFunctions> {
    DESERIALIZER_TAGS_STATE
        .read()
        .unwrap()
        .marker_type_functions_1_based
        .clone()
}
