/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

use super::*;
use heck::ToUpperCamelCase;

pub fn map_type_node(input: general::TypeNode, context: &Context) -> Result<TypeNode> {
    let mut flags = HashSet::new();
    if let Some(config) = &context.current_namespace_config {
        collect_type_flags(&input.ty, config, &mut flags);
    }
    if flags.len() > 1 {
        bail!(
            "Type {:?} depends on multiple optional features: {:?}",
            input.ty,
            flags,
        );
    }
    Ok(TypeNode {
        cpp_ifdef: flags.into_iter().next(),
        id: input.id,
        ty: input.ty,
        canonical_name: input.canonical_name,
        is_used_as_error: input.is_used_as_error,
        ffi_type: input.ffi_type.map_node(context)?,
    })
}

fn collect_type_flags(ty: &Type, config: &Config, flags: &mut HashSet<String>) {
    match ty {
        Type::Optional { inner_type }
        | Type::Sequence { inner_type }
        | Type::Set { inner_type }
        | Type::Box { inner_type } => collect_type_flags(inner_type, config, flags),
        Type::Map {
            key_type,
            value_type,
        } => {
            collect_type_flags(key_type, config, flags);
            collect_type_flags(value_type, config, flags);
        }
        _ => {
            if let Some(flag) = ty.name().and_then(|name| config.cpp_ifdefs.get(name)) {
                flags.insert(flag.clone());
            }
        }
    }
}

impl TypeDefinition {
    pub fn cpp_ifdef(&self) -> Option<&str> {
        let ty = match self {
            Self::Simple(ty) => ty,
            Self::Optional(ty) => &ty.self_type,
            Self::Sequence(ty) => &ty.self_type,
            Self::Map(ty) => &ty.self_type,
            Self::Set(ty) => &ty.self_type,
            Self::Box(ty) => &ty.self_type,
            Self::Record(ty) => &ty.self_type,
            Self::Enum(ty) => &ty.self_type,
            Self::Interface(ty) => &ty.self_type,
            Self::Custom(ty) => &ty.self_type,
            Self::CallbackInterface(ty) => &ty.self_type,
            Self::External(ty) => &ty.self_type,
        };
        ty.cpp_ifdef.as_deref()
    }
}

pub fn map_external_type(input: general::ExternalType, context: &Context) -> Result<ExternalType> {
    Ok(ExternalType {
        self_type: input.self_type.map_node(context)?,
        namespace: namespaces::format_module_name(&input.namespace),
        name: input.name.to_upper_camel_case(),
    })
}

impl TypeNode {
    pub fn ffi_converter(&self) -> String {
        format!("FfiConverter{}", self.canonical_name)
    }

    /// Name of the JS class for this type (only set for user-defined types like
    /// enums/records/interfaces).
    pub fn class_name(&self) -> Option<String> {
        class_name(&self.ty)
    }

    pub fn jsdoc_name(&self) -> String {
        jsdoc_name(&self.ty)
    }
}

fn class_name(ty: &Type) -> Option<String> {
    match ty {
        Type::Interface { name, .. }
        | Type::Record { name, .. }
        | Type::Enum { name, .. }
        | Type::CallbackInterface { name, .. }
        | Type::Custom { name, .. } => Some(name.clone()),
        Type::UInt8
        | Type::Int8
        | Type::UInt16
        | Type::Int16
        | Type::UInt32
        | Type::Int32
        | Type::UInt64
        | Type::Int64
        | Type::Float32
        | Type::Float64
        | Type::Boolean
        | Type::String
        | Type::Bytes
        | Type::Timestamp
        | Type::Duration
        | Type::Sequence { .. }
        | Type::Map { .. }
        | Type::Set { .. } => None,
        Type::Optional { inner_type } | Type::Box { inner_type } => class_name(inner_type),
    }
}

fn jsdoc_name(ty: &Type) -> String {
    match ty {
        Type::Int8
        | Type::UInt8
        | Type::Int16
        | Type::UInt16
        | Type::Int32
        | Type::UInt32
        | Type::Int64
        | Type::UInt64
        | Type::Float32
        | Type::Float64 => "number".into(),
        Type::String => "string".into(),
        // TODO: should be Uint8Array
        Type::Bytes => "string".into(),
        Type::Boolean => "boolean".into(),
        Type::Interface { name, .. }
        | Type::Record { name, .. }
        | Type::CallbackInterface { name, .. }
        | Type::Custom { name, .. } => name.to_upper_camel_case(),
        Type::Enum { name, .. } => {
            let name = name.to_upper_camel_case();
            format!("{name}[keyof {name}]")
        }
        Type::Optional { inner_type } => format!("?{}", jsdoc_name(inner_type)),
        Type::Box { inner_type } => format!("{}", jsdoc_name(inner_type)),
        Type::Sequence { inner_type } => format!("Array.<{}>", jsdoc_name(inner_type)),
        Type::Map { .. } => "Map".into(),
        Type::Set { .. } => "Set".into(),
        Type::Timestamp => unimplemented!("Timestamp"),
        Type::Duration => unimplemented!("Duration"),
    }
}
