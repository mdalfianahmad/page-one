//! The twelve tools (CONTRACTS.md 11.6): their `tools/list` entries and the validator every call passes
//! before anything is relayed, on the stdio side and again in the running app's server.

use serde_json::{json, Map, Value};

use crate::limits::{
    MAX_BEAT_DESCRIPTION_CHARS, MAX_BEAT_TITLE_CHARS, MAX_HEADING_CHARS, MAX_NOTE_CHARS, MAX_SUGGESTION_TEXT_BYTES, MAX_SUMMARY_CHARS, MAX_TITLE_FIELD_CHARS,
};
use crate::{ErrorCode, ToolError};

/// The tool names, in CONTRACTS.md order.
pub const TOOL_NAMES: [&str; 12] = [
    "get_script_summary",
    "read_scene",
    "read_script",
    "list_suggestions",
    "suggest_scene_body",
    "suggest_new_scene",
    "suggest_scene_summary",
    "suggest_beat",
    "suggest_scene_heading",
    "suggest_title_page",
    "save_script",
    "new_script",
];

/// The title page fields `suggest_title_page` takes (US-060's six), in the Title Page view's order.
const TITLE_FIELDS: [&str; 6] = ["title", "credit", "author", "source", "copyright", "contact"];

const ID_PATTERN: &str = "^[A-Za-z0-9_-]{1,32}$";
const HASH_PATTERN: &str = "^[0-9a-f]{64}$";
const ONE_LINE_PATTERN: &str = "^[^\\r\\n]*$";

pub fn is_tool(name: &str) -> bool {
    TOOL_NAMES.contains(&name)
}

fn id(desc: &str) -> Value {
    json!({"type": "string", "pattern": ID_PATTERN, "description": desc})
}
fn hash(desc: &str) -> Value {
    json!({"type": "string", "pattern": HASH_PATTERN, "description": desc})
}
fn one_line(max: usize, desc: &str) -> Value {
    json!({"type": "string", "minLength": 1, "maxLength": max, "pattern": ONE_LINE_PATTERN, "description": desc})
}
fn one_line_or_empty(max: usize, desc: &str) -> Value {
    json!({"type": "string", "maxLength": max, "pattern": ONE_LINE_PATTERN, "description": desc})
}
fn text(max: usize, desc: &str) -> Value {
    json!({"type": "string", "maxLength": max, "description": desc})
}
fn note() -> Value {
    text(MAX_NOTE_CHARS, "Optional. Your reason, shown to the writer next to the suggestion.")
}
fn object(props: Value, required: &[&str]) -> Value {
    let mut o = json!({"type": "object", "additionalProperties": false, "properties": props});
    if !required.is_empty() {
        o["required"] = json!(required);
    }
    o
}
fn out(props: Value) -> Value {
    let required: Vec<String> = props.as_object().map(|m| m.keys().cloned().collect()).unwrap_or_default();
    json!({"type": "object", "properties": props, "required": required})
}
fn string() -> Value {
    json!({"type": "string"})
}
fn integer() -> Value {
    json!({"type": "integer"})
}
fn nullable_string() -> Value {
    json!({"type": ["string", "null"]})
}

fn suggest_result() -> Value {
    out(json!({"suggestionId": string(), "status": {"type": "string", "enum": ["pending", "applied"]}}))
}
fn status(value: &str) -> Value {
    out(json!({"status": {"type": "string", "enum": [value]}}))
}

fn script_summary() -> Value {
    let scene = out(json!({
        "id": string(), "number": integer(), "heading": string(), "summary": string(), "storyline": nullable_string(),
        "fixed": {"type": "boolean", "description": "The writer fixed this scene in place: do not move it."},
        "beatId": nullable_string(), "page": integer(), "length": string(), "hash": string()
    }));
    let beat = out(json!({
        "id": string(), "number": integer(), "title": string(), "description": string(),
        "status": {"type": "string", "enum": ["no_scenes", "in_progress", "done"]}, "length": string(),
        "sceneIds": {"type": "array", "items": string()}
    }));
    out(json!({
        "title": nullable_string(), "pageCount": integer(), "wordCount": integer(), "emptyBeats": string(),
        "pendingSuggestions": integer(),
        "scenes": {"type": "array", "items": scene},
        "beats": {"type": "array", "items": beat}
    }))
}

fn suggestion_info() -> Value {
    out(json!({
        "id": string(),
        "kind": {"type": "string", "enum": ["scene_body", "new_scene", "scene_summary", "beat", "scene_heading", "title_page"]},
        "status": {"type": "string", "enum": ["pending", "stale"]},
        "label": string(), "sceneId": nullable_string(), "beatId": nullable_string(), "note": string()
    }))
}

const ONLY_PROPOSES: &str = "By default this only suggests: it creates a pending suggestion that the writer must accept in Page One before anything in the script changes. If the writer has turned on \"Let AI write without asking\" in Page One, the edit is applied at once instead (one undo step) and the result's status is \"applied\"; the same checks still refuse it.";

/// One `tools/list` entry per tool: name, description, input schema, output schema (`null` for a name
/// that is not a tool).
fn tool(name: &str) -> Value {
    let (desc, input, output): (String, Value, Value) = match name {
        "get_script_summary" => (
            "Summarise the script open in Page One: its title, page and word counts, every scene (id, number, heading, summary, storyline, whether it is fixed in place, beat, page, length, hash) and every beat (id, number, title, description, status, length, scene ids), and how many suggestions are waiting.".into(),
            object(json!({}), &[]),
            script_summary(),
        ),
        "read_scene" => (
            "Read one scene of the open script as Fountain text, with its hash. Give exactly one of sceneId or number. Pass the hash as baseHash when you suggest a change to this scene.".into(),
            object(json!({
                "sceneId": id("The scene's id from get_script_summary. Give this or number, not both."),
                "number": {"type": "integer", "minimum": 1, "description": "The scene number. Give this or sceneId, not both."}
            }), &[]),
            out(json!({"id": string(), "number": integer(), "heading": string(), "hash": string(), "text": string()})),
        ),
        "read_script" => (
            "Read the whole open script as Fountain text, including the title page and scratchpad and any unsaved edits, with its hash and scene count.".into(),
            object(json!({}), &[]),
            out(json!({"text": string(), "hash": string(), "sceneCount": integer()})),
        ),
        "list_suggestions" => (
            "List the suggestions waiting for the writer in Page One (pending or stale), in the order they were made.".into(),
            object(json!({}), &[]),
            out(json!({"suggestions": {"type": "array", "items": suggestion_info()}})),
        ),
        "suggest_scene_body" => (
            format!("Suggest new body text (everything after the heading) for one scene, as Fountain. The body may not contain a scene heading, beat, act, title page, or settings. {ONLY_PROPOSES}"),
            object(json!({
                "sceneId": id("The scene's id."),
                "baseHash": hash("The hash read_scene returned for this scene."),
                "body": text(MAX_SUGGESTION_TEXT_BYTES, "The new body, as Fountain."),
                "note": note()
            }), &["sceneId", "baseHash", "body"]),
            suggest_result(),
        ),
        "suggest_new_scene" => (
            format!("Suggest a new scene. Give exactly one of afterSceneId (with baseHash, the hash of that scene) or atBeatId (the new scene goes at the end of that beat). {ONLY_PROPOSES}"),
            object(json!({
                "afterSceneId": id("Put the new scene after this scene. Requires baseHash. Give this or atBeatId, not both."),
                "atBeatId": id("Put the new scene at the end of this beat. Give this or afterSceneId, not both."),
                "baseHash": hash("With afterSceneId only: the hash read_scene returned for that scene."),
                "heading": one_line(MAX_HEADING_CHARS, "The scene heading, one line, for example INT. KITCHEN - NIGHT."),
                "body": text(MAX_SUGGESTION_TEXT_BYTES, "The scene's body as Fountain; may be empty."),
                "summary": text(MAX_SUMMARY_CHARS, "Optional scene summary."),
                "note": note()
            }), &["heading", "body"]),
            suggest_result(),
        ),
        "suggest_scene_summary" => (
            format!("Suggest a new summary for one scene; an empty summary clears it. {ONLY_PROPOSES}"),
            object(json!({
                "sceneId": id("The scene's id."),
                "baseHash": hash("The hash read_scene returned for this scene."),
                "summary": text(MAX_SUMMARY_CHARS, "The new summary."),
                "note": note()
            }), &["sceneId", "baseHash", "summary"]),
            suggest_result(),
        ),
        "suggest_beat" => (
            format!("Suggest a new beat in the outline, before beforeBeatId or, when it is null or absent, at the end of the script. {ONLY_PROPOSES}"),
            object(json!({
                "title": one_line(MAX_BEAT_TITLE_CHARS, "The beat's title, one line."),
                "description": text(MAX_BEAT_DESCRIPTION_CHARS, "Optional description."),
                "beforeBeatId": {"type": ["string", "null"], "pattern": ID_PATTERN, "description": "Put the new beat before this beat; null or absent: at the end."},
                "note": note()
            }), &["title"]),
            suggest_result(),
        ),
        "suggest_scene_heading" => (
            format!("Suggest a new heading for one scene. {ONLY_PROPOSES}"),
            object(json!({
                "sceneId": id("The scene's id."),
                "baseHash": hash("The hash read_scene returned for this scene."),
                "heading": one_line(MAX_HEADING_CHARS, "The new heading, one line."),
                "note": note()
            }), &["sceneId", "baseHash", "heading"]),
            suggest_result(),
        ),
        "suggest_title_page" => (
            format!("Suggest title page fields: title, credit (the byline, for example \"Written by\"), author, source (based on), copyright, and contact (may be several lines). Give at least one; an empty value clears that field; fields you leave out stay as they are. {ONLY_PROPOSES}"),
            object(json!({
                "title": one_line_or_empty(MAX_TITLE_FIELD_CHARS, "The script's title."),
                "credit": one_line_or_empty(MAX_TITLE_FIELD_CHARS, "The byline, for example Written by."),
                "author": one_line_or_empty(MAX_TITLE_FIELD_CHARS, "The author or authors."),
                "source": one_line_or_empty(MAX_TITLE_FIELD_CHARS, "What the script is based on."),
                "copyright": one_line_or_empty(MAX_TITLE_FIELD_CHARS, "The copyright line."),
                "contact": text(MAX_TITLE_FIELD_CHARS, "Contact details; may be several lines."),
                "note": note()
            }), &[]),
            suggest_result(),
        ),
        "save_script" => (
            "Save the script open in Page One now, as the writer's Save now (Ctrl/Cmd+S) does. It changes no text and works whether or not the writer lets AI write without asking.".into(),
            object(json!({}), &[]),
            status("saved"),
        ),
        "new_script" => (
            "Start a new script, as the writer's File > New script does: Page One first completes the open script's save, then shows its save dialog, where the writer names the new script and picks its folder. This answers at once, before the writer has chosen; call get_script_summary later to see the new script. beats is a beat template id: free (no beats, the default) or story-spine.".into(),
            object(json!({"beats": id("Optional beat template id: free or story-spine.")}), &[]),
            status("waiting_for_writer"),
        ),
        _ => return Value::Null,
    };
    json!({"name": name, "description": desc, "inputSchema": input, "outputSchema": output})
}

/// The `tools/list` result: `{"tools": [...]}`, the twelve tools in CONTRACTS.md order.
pub fn tools_list() -> Value {
    json!({"tools": TOOL_NAMES.iter().map(|n| tool(n)).collect::<Vec<_>>()})
}

/// The input schema of a known tool.
fn input_schema(name: &str) -> Option<Value> {
    if is_tool(name) {
        Some(tool(name)["inputSchema"].clone())
    } else {
        None
    }
}

fn invalid(prop: &str, problem: &str) -> ToolError {
    ToolError { code: ErrorCode::InvalidInput, message: format!("{prop}: {problem}") }
}

fn matches_pattern(pattern: &str, s: &str) -> bool {
    match pattern {
        ID_PATTERN => (1..=32).contains(&s.len()) && s.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-'),
        HASH_PATTERN => s.len() == 64 && s.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b)),
        ONE_LINE_PATTERN => !s.contains(['\r', '\n']),
        _ => false, // every pattern this file uses is listed above
    }
}

fn type_name(v: &Value) -> &'static str {
    match v {
        Value::Null => "null",
        Value::Bool(_) => "boolean",
        Value::Number(n) if n.is_i64() || n.is_u64() || n.as_f64().is_some_and(|f| f.fract() == 0.0) => "integer",
        Value::Number(_) => "number",
        Value::String(_) => "string",
        Value::Array(_) => "array",
        Value::Object(_) => "object",
    }
}

/// The subset of JSON Schema the input schemas use: `type` (one or a list), `minLength`, `maxLength`
/// (Unicode scalar values), `pattern`, `minimum`.
fn check_value(prop: &str, schema: &Value, v: &Value) -> Result<(), ToolError> {
    let allowed: Vec<&str> = match &schema["type"] {
        Value::String(t) => vec![t.as_str()],
        Value::Array(ts) => ts.iter().filter_map(|t| t.as_str()).collect(),
        _ => vec![],
    };
    let actual = type_name(v);
    if !allowed.contains(&actual) {
        return Err(invalid(prop, &format!("expected {}", allowed.join(" or "))));
    }
    if let Value::String(s) = v {
        let chars = s.chars().count();
        if let Some(min) = schema["minLength"].as_u64() {
            if (chars as u64) < min {
                return Err(invalid(prop, &format!("at least {min} characters")));
            }
        }
        if let Some(max) = schema["maxLength"].as_u64() {
            if chars as u64 > max {
                return Err(invalid(prop, &format!("at most {max} characters")));
            }
        }
        if let Some(p) = schema["pattern"].as_str() {
            if !matches_pattern(p, s) {
                let what = match p {
                    ID_PATTERN => "expected an id of 1 to 32 letters, digits, '_' or '-'",
                    HASH_PATTERN => "expected 64 lower-case hex characters",
                    _ => "must be one line",
                };
                return Err(invalid(prop, what));
            }
        }
    }
    if let (Some(min), Some(n)) = (schema["minimum"].as_f64(), v.as_f64()) {
        if n < min {
            return Err(invalid(prop, &format!("at least {min}")));
        }
    }
    Ok(())
}

fn check_schema(schema: &Value, args: &Value) -> Result<(), ToolError> {
    let Some(obj) = args.as_object() else {
        return Err(invalid("arguments", "expected an object"));
    };
    let empty = Map::new();
    let props: &Map<String, Value> = schema["properties"].as_object().unwrap_or(&empty);
    if let Some(extra) = obj.keys().find(|k| !props.contains_key(k.as_str())) {
        return Err(invalid(extra, "not allowed"));
    }
    if let Some(required) = schema["required"].as_array() {
        for r in required.iter().filter_map(|r| r.as_str()) {
            if !obj.contains_key(r) {
                return Err(invalid(r, "required"));
            }
        }
    }
    for (k, v) in obj {
        check_value(k, &props[k.as_str()], v)?;
    }
    Ok(())
}

/// Validates `args` against the tool's input schema, then the rules the schema cannot say ("exactly
/// one", "with baseHash", "at least one"). Messages name the property, never its value. An unknown tool is
/// `unknown_tool`.
pub fn validate(tool: &str, args: &Value) -> Result<(), ToolError> {
    let Some(schema) = input_schema(tool) else {
        return Err(ToolError::new(ErrorCode::UnknownTool, "not one of the Page One tools"));
    };
    check_schema(&schema, args)?;
    let has = |k: &str| args.get(k).is_some();
    match tool {
        "read_scene" if has("sceneId") == has("number") => Err(invalid("sceneId", "give exactly one of sceneId or number")),
        "suggest_new_scene" if has("afterSceneId") == has("atBeatId") => Err(invalid("afterSceneId", "give exactly one of afterSceneId or atBeatId")),
        "suggest_new_scene" if has("afterSceneId") && !has("baseHash") => Err(invalid("baseHash", "required with afterSceneId")),
        "suggest_new_scene" if has("atBeatId") && has("baseHash") => Err(invalid("baseHash", "only with afterSceneId")),
        "suggest_title_page" if !TITLE_FIELDS.iter().any(|f| has(f)) => Err(invalid("title", "give at least one of title, credit, author, source, copyright, or contact")),
        _ => Ok(()),
    }
}
