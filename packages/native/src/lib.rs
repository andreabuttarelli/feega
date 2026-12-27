use std::path::Path;

use ignore::WalkBuilder;
use napi_derive::napi;
use oxc_allocator::Allocator;
use oxc_ast::ast::{JSXElementName, JSXOpeningElement};
use oxc_ast_visit::Visit;
use oxc_parser::Parser;
use oxc_span::{GetSpan, SourceType};

const SKIPPED_DIRS: &[&str] = &[
    ".git",
    "node_modules",
    "dist",
    "build",
    ".svelte-kit",
    ".next",
    ".nuxt",
    ".output",
    "coverage",
    ".astro",
    ".vercel",
    ".turbo",
    ".feega",
    "out",
];

#[napi(object)]
pub struct JsxTag {
    pub offset: u32,
    pub line: u32,
    pub col: u32,
    pub name: String,
}

fn is_skipped_dir(path: &Path) -> bool {
    let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
        return false;
    };
    SKIPPED_DIRS.contains(&name)
}

#[napi]
pub fn scan_project(root: String) -> Vec<String> {
    let root_path = Path::new(&root);

    WalkBuilder::new(root_path)
        .standard_filters(false)
        .sort_by_file_name(|a, b| a.cmp(b))
        .filter_entry(|entry| {
            if entry.depth() == 0 {
                return true;
            }
            if entry.file_type().is_some_and(|ft| ft.is_dir()) {
                return !is_skipped_dir(entry.path());
            }
            true
        })
        .build()
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_some_and(|ft| ft.is_file()))
        .filter_map(|entry| {
            let rel = entry.path().strip_prefix(root_path).ok()?;
            Some(rel.to_string_lossy().replace('\\', "/"))
        })
        .collect()
}

struct RawTag {
    start: usize,
    name_end: usize,
    name: String,
}

struct TagCollector {
    tags: Vec<RawTag>,
}

impl<'a> Visit<'a> for TagCollector {
    fn visit_jsx_opening_element(&mut self, elem: &JSXOpeningElement<'a>) {
        match &elem.name {
            JSXElementName::Identifier(id) => {
                self.tags.push(RawTag {
                    start: elem.span.start as usize,
                    name_end: id.span.end as usize,
                    name: id.name.to_string(),
                });
            }
            JSXElementName::IdentifierReference(id) => {
                self.tags.push(RawTag {
                    start: elem.span.start as usize,
                    name_end: id.span.end as usize,
                    name: id.name.to_string(),
                });
            }
            JSXElementName::MemberExpression(member) => {
                if let oxc_ast::ast::JSXMemberExpressionObject::IdentifierReference(obj) = &member.object {
                    let name = format!("{}.{}", obj.name, member.property.name);
                    self.tags.push(RawTag {
                        start: elem.span.start as usize,
                        name_end: member.span().end as usize,
                        name,
                    });
                }
            }
            _ => {}
        }
        oxc_ast_visit::walk::walk_jsx_opening_element(self, elem);
    }
}

fn source_type_for(filename: &str) -> SourceType {
    let clean = filename.split('?').next().unwrap_or(filename);
    match SourceType::from_path(clean) {
        Ok(st) => st.with_module(true).with_jsx(true),
        Err(_) => SourceType::tsx(),
    }
}

fn to_utf16_tags(source: &str, raw: Vec<RawTag>) -> Vec<JsxTag> {
    if raw.is_empty() {
        return Vec::new();
    }
    let bytes = source.as_bytes();
    let mut cursor = 0usize;
    let mut utf16 = 0u32;
    let mut line = 1u32;
    let mut line_start_utf16 = 0u32;
    let mut out = Vec::with_capacity(raw.len());

    let advance = |target: usize,
                   cursor: &mut usize,
                   utf16: &mut u32,
                   line: &mut u32,
                   line_start_utf16: &mut u32| {
        while *cursor < target && *cursor < bytes.len() {
            let b = bytes[*cursor];
            if b < 0x80 {
                *cursor += 1;
                *utf16 += 1;
                if b == b'\n' {
                    *line += 1;
                    *line_start_utf16 = *utf16;
                }
                continue;
            }
            let ch = source[*cursor..].chars().next().unwrap_or('\0');
            *cursor += ch.len_utf8();
            *utf16 += ch.len_utf16() as u32;
        }
    };

    for tag in raw {
        if tag.start < cursor {
            continue;
        }
        advance(tag.start, &mut cursor, &mut utf16, &mut line, &mut line_start_utf16);
        let tag_line = line;
        let tag_col = utf16 - line_start_utf16 + 1;
        advance(tag.name_end, &mut cursor, &mut utf16, &mut line, &mut line_start_utf16);
        out.push(JsxTag {
            offset: utf16,
            line: tag_line,
            col: tag_col,
            name: tag.name,
        });
    }

    out
}

#[napi]
pub fn jsx_tags(source: String, filename: String) -> Vec<JsxTag> {
    let allocator = Allocator::default();
    let source_type = source_type_for(&filename);
    let parsed = Parser::new(&allocator, &source, source_type).parse();
    let mut collector = TagCollector { tags: Vec::new() };
    collector.visit_program(&parsed.program);
    to_utf16_tags(&source, collector.tags)
}
