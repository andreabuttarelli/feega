use std::{env, error::Error, fs, ops::Range, path::Path, thread, time::Duration};

use dioxus_rsx::{
    AttributeName, AttributeValue, BodyNode, CallBody, Element, HotLiteral, IfChain, IfmtInput,
    Segment,
};
use syn::visit::Visit;

const LOC_ATTRIBUTE: &str = "data-feega-loc";
const MACRO_NAME: &str = "rsx";
const POLL: Duration = Duration::from_millis(50);
const SKIPPED: [&str; 3] = ["target", ".git", "dist"];

type Outcome<T> = Result<T, Box<dyn Error>>;

#[derive(Default)]
struct Bodies(Vec<CallBody>);

impl<'ast> Visit<'ast> for Bodies {
    fn visit_macro(&mut self, node: &'ast syn::Macro) {
        if node.path.segments.last().is_some_and(|s| s.ident == MACRO_NAME) {
            if let Ok(body) = syn::parse2::<CallBody>(node.tokens.clone()) {
                self.0.push(body);
            }
        }

        syn::visit::visit_macro(self, node);
    }
}

fn collect<'a>(nodes: &'a [BodyNode], found: &mut Vec<&'a Element>) {
    for node in nodes {
        match node {
            BodyNode::Element(element) => {
                found.push(element);
                collect(&element.children, found);
            }
            BodyNode::Component(component) => collect(&component.children.roots, found),
            BodyNode::ForLoop(each) => collect(&each.body.roots, found),
            BodyNode::IfChain(chain) => collect_chain(chain, found),
            _ => {}
        }
    }
}

fn collect_chain<'a>(chain: &'a IfChain, found: &mut Vec<&'a Element>) {
    collect(&chain.then_branch.roots, found);

    if let Some(next) = &chain.else_if_branch {
        collect_chain(next, found);
    }

    if let Some(last) = &chain.else_branch {
        collect(&last.roots, found);
    }
}

fn position(element: &Element) -> String {
    let start = element.name.span().start();
    format!("{}:{}", start.line, start.column + 1)
}

fn mark(source: &str, file: &str) -> Outcome<String> {
    let mut bodies = Bodies::default();
    bodies.visit_file(&syn::parse_file(source)?);

    let mut elements = Vec::new();
    for body in &bodies.0 {
        collect(&body.body.roots, &mut elements);
    }

    let mut inserts: Vec<(usize, String)> = elements
        .iter()
        .filter_map(|element| {
            let brace = element.brace.as_ref()?;
            let at = brace.span.open().byte_range().end;
            let loc = format!("{file}:{}", position(element));
            Some((at, format!(" \"{LOC_ATTRIBUTE}\": \"{loc}\",")))
        })
        .collect();
    inserts.sort_by_key(|(at, _)| *at);

    let mut marked = source.to_string();
    for (at, text) in inserts.iter().rev() {
        marked.insert_str(*at, text);
    }

    Ok(marked)
}

enum Target {
    Class,
    Text,
}

fn literal<'a>(element: &'a Element, target: &Target) -> Option<&'a IfmtInput> {
    match target {
        Target::Class => element.raw_attributes.iter().find_map(|attribute| {
            let AttributeName::BuiltIn(name) = &attribute.name else {
                return None;
            };
            let AttributeValue::AttrLiteral(HotLiteral::Fmted(value)) = &attribute.value else {
                return None;
            };
            (name == "class").then_some(&value.formatted_input)
        }),
        Target::Text => element.children.iter().find_map(|child| match child {
            BodyNode::Text(text) => Some(&text.input.formatted_input),
            _ => None,
        }),
    }
}

fn edit(source: &str, at: &str, target: Target, value: &str) -> Outcome<String> {
    let mut bodies = Bodies::default();
    bodies.visit_file(&syn::parse_file(source)?);

    let mut elements = Vec::new();
    for body in &bodies.0 {
        collect(&body.body.roots, &mut elements);
    }

    let element = elements
        .into_iter()
        .find(|element| position(element) == at)
        .ok_or("no element at that position")?;
    let found = literal(element, &target).ok_or("no literal to write there")?;

    if found.segments.iter().any(|s| matches!(s, Segment::Formatted(_))) {
        return Err("the literal has an expression inside".into());
    }

    let range: Range<usize> = found.source.span().byte_range();
    let escaped = value.replace('{', "{{").replace('}', "}}");
    let mut written = source.to_string();
    written.replace_range(range, &format!("{escaped:?}"));

    Ok(written)
}

fn mirror(from: &Path, to: &Path, root: &Path) -> Outcome<()> {
    fs::create_dir_all(to)?;

    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let name = entry.file_name();
        if SKIPPED.iter().any(|skipped| name == *skipped) {
            continue;
        }

        let path = entry.path();
        let copy = to.join(&name);
        if entry.file_type()?.is_dir() {
            mirror(&path, &copy, root)?;
            continue;
        }

        let mut content = fs::read(&path)?;
        if path.extension().is_some_and(|ext| ext == "rs") {
            let file = path.strip_prefix(root)?.to_string_lossy().into_owned();
            let source = String::from_utf8(content)?;
            content = mark(&source, &file).unwrap_or(source).into_bytes();
        }

        if fs::read(&copy).ok().as_ref() != Some(&content) {
            fs::write(&copy, content)?;
        }
    }

    Ok(())
}

fn main() -> Outcome<()> {
    let args: Vec<String> = env::args().skip(1).collect();
    let args: Vec<&str> = args.iter().map(String::as_str).collect();

    match args.as_slice() {
        ["mirror", from, to] => loop {
            if let Err(error) = mirror(Path::new(from), Path::new(to), Path::new(from)) {
                eprintln!("{error}");
            }
            thread::sleep(POLL);
        },
        [kind @ ("class" | "text"), file, at, value] => {
            let target = if *kind == "class" { Target::Class } else { Target::Text };
            let written = edit(&fs::read_to_string(file)?, at, target, value)?;
            fs::write(file, written)?;
            Ok(())
        }
        _ => Err("usage: mirror <from> <to> | class|text <file> <line:col> <value>".into()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SOURCE: &str = "// kept\nfn a() -> E {\n    rsx! {\n        ul {   class: \"p-1\",\n            for n in 0..3 {\n                li { \"é {n}\" }\n            }\n            Card { b { \"hi\" } }\n        }\n    }\n}\n";

    #[test]
    fn writes_one_literal_and_keeps_the_rest() {
        let written = edit(SOURCE, "4:9", Target::Class, "p-4 {x}").unwrap();

        assert_eq!(written, SOURCE.replace("\"p-1\"", "\"p-4 {{x}}\""));
    }

    #[test]
    fn marks_elements_without_moving_lines() {
        let marked = mark(SOURCE, "src/a.rs").unwrap();

        assert_eq!(marked.lines().count(), SOURCE.lines().count());
        for at in ["4:9", "6:17", "8:20"] {
            assert!(marked.contains(&format!("src/a.rs:{at}")), "{at}");
        }
        assert_eq!(marked.matches(LOC_ATTRIBUTE).count(), 3);
    }

    #[test]
    fn refuses_a_text_with_an_expression() {
        assert!(edit(SOURCE, "6:17", Target::Text, "x").is_err());
    }
}
