// The webview's answer to each tool call (CONTRACTS.md 11.6). Reads come from the document in the editor
// now; suggest tools create pending suggestions, or, with "Let AI write without asking" on (US-108), apply
// them at once through the store's Accept path. `save_script` and `new_script` reuse the writer's Save now
// and New script. Nothing here writes the file itself, and no result holds a file path. Every number and
// status is copied from src/core/derive.
import type { AppContext } from '../../app/types';
import { beats, emptyBeatCount, formatEighths, scenes, wordCount } from '../../core/derive';
import { read, write } from '../../core/fountain';
import { layout } from '../../core/layout';
import { heading as headingBlock, type Block, type Doc, type ElementBlock } from '../../core/model';
import { sha256Hex } from '../../core/sync';
import type { AssistantErrorCode, AssistantOutcome, AssistantRequest } from '../../platform/types';
import { FIELDS } from '../../views/title/fields';
import { filesFor } from '../files/controller';
import { newScriptDialogOpen, startNewScript } from '../files/newScriptFlow';
import { TEMPLATES } from '../templates';
import { anchorText, beatText, fragment, NO_LAYOUT, sceneText, titlePageText } from './anchors';
import { openScript, paperOf, type OpenScript } from './document';
import { ASSISTANT_DIRECT_SETTING, ASSISTANT_ENABLED_SETTING } from './setting';
import {
  MAX_BEAT_DESCRIPTION_CHARS,
  MAX_BEAT_TITLE_CHARS,
  MAX_BODY_CHARS,
  MAX_HEADING_CHARS,
  MAX_NOTE_CHARS,
  MAX_PENDING_SUGGESTIONS,
  MAX_SUGGESTION_TEXT_BYTES,
  MAX_SUMMARY_CHARS,
  MAX_TITLE_FIELD_CHARS,
} from './limits';
import { internal, labelOf, type NewSuggestion } from './store';
import { EMPTY_FIELD, MESSAGES, notFound } from './text';
import type { Anchor, ScriptSummary, SuggestionInfo, SuggestResult, TitleKey } from './types';

type Args = AssistantRequest['args'];
type Json = Extract<AssistantOutcome, { ok: unknown }>['ok'];

class ToolFailure extends Error {
  constructor(
    readonly code: AssistantErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const fail = (code: AssistantErrorCode, message: string): never => {
  throw new ToolFailure(code, message);
};

// ---- argument checks (the native side validates the schema first; these are the webview's own) ----

const ID = /^[A-Za-z0-9_-]{1,32}$/;
const HASH = /^[0-9a-f]{64}$/;
const chars = (s: string) => [...s].length;
const LINE_BREAK = /[\r\n\u2028\u2029]/;

function only(args: Args, allowed: string[]) {
  for (const k of Object.keys(args)) if (!allowed.includes(k)) fail('invalid_input', `${k}: not a property of this tool`);
}

function text(args: Args, name: string, opts: { required?: boolean; min?: number; max: number; pattern?: RegExp }): string | undefined {
  const v = args[name];
  if (v === undefined) {
    if (opts.required) fail('invalid_input', `${name}: required`);
    return undefined;
  }
  if (typeof v !== 'string') return fail('invalid_input', `${name}: must be a string`);
  const n = chars(v);
  if (n < (opts.min ?? 0)) fail('invalid_input', `${name}: must not be empty`);
  if (n > opts.max) fail('invalid_input', `${name}: longer than ${opts.max} characters`);
  if (opts.pattern && !opts.pattern.test(v)) fail('invalid_input', `${name}: not in the expected form`);
  return v;
}

const idArg = (args: Args, name: string, required = false) => text(args, name, { required, max: 32, pattern: ID });
const hashArg = (args: Args, name: string, required = false) => text(args, name, { required, max: 64, pattern: HASH });
const noteArg = (args: Args) => text(args, 'note', { max: MAX_NOTE_CHARS }) ?? '';

function oneLine(name: string, v: string): string {
  if (LINE_BREAK.test(v)) fail('invalid_input', `${name}: must be one line`);
  return v;
}

/** US-054-AC2: a summary is one line; its line breaks become spaces. */
const oneLineSummary = (v: string) => v.replace(/\r\n|[\r\n\u2028\u2029]/g, ' ');

/** A body is script lines only: no scene heading, beat, act, title page, scratchpad, or paper setting. */
function parseBody(body: string): Block[] {
  const d = read(body) as Doc; // a string never gives an encoding error
  const lines = d.blocks.every((b) => (b.kind === 'element' && b.type !== 'scene_heading') || b.kind === 'raw');
  if (!lines || d.titlePage.length > 0 || d.scratchpad !== '' || d.paper !== null) {
    fail('invalid_input', 'body: may hold only action, dialogue, and other script lines; no scene heading, beat, act, title page, or settings');
  }
  return d.blocks.map((b) => {
    const copy = { ...b };
    delete copy.src; // written in the script's own form and line endings
    return copy;
  });
}

/** `suggest_title_page`'s properties and the title page keys they set (US-060's six fields, in its order). */
const TITLE_ARGS: readonly (readonly [string, TitleKey])[] = [
  ['title', 'Title'],
  ['credit', 'Credit'],
  ['author', 'Author'],
  ['source', 'Source'],
  ['copyright', 'Copyright'],
  ['contact', 'Contact'],
];

/** "<label>: <value>" lines for the preview, with the Title Page view's labels (Byline, Based on). */
const fieldLines = (fields: readonly { key: string; value: string }[]) =>
  fields.map((f) => `${FIELDS.find((d) => d.key === f.key)?.label ?? f.key}: ${f.value || EMPTY_FIELD}`).join('\n');

const bytes = (...parts: (string | undefined)[]) => new TextEncoder().encode(parts.filter((p) => p !== undefined).join('')).length;

// ---- the open document ----

function need(ctx: AppContext): OpenScript {
  return openScript(ctx) ?? fail('no_script', MESSAGES.no_script);
}

function needWritable(ctx: AppContext): OpenScript {
  const open = need(ctx);
  if (open.readOnly) fail('read_only', MESSAGES.read_only);
  return open;
}

const sceneById = (model: Doc, id: string) => scenes(model, NO_LAYOUT).find((s) => s.id === id) ?? fail('not_found', notFound('scene'));
const beatById = (model: Doc, id: string) => beats(model, NO_LAYOUT).find((b) => b.id === id) ?? fail('not_found', notFound('beat'));

async function checkBase(model: Doc, sceneId: string, baseHash: string): Promise<string> {
  const current = sceneText(model, sceneId, NO_LAYOUT)!;
  if ((await sha256Hex(current)) !== baseHash) fail('stale_base', MESSAGES.stale_base);
  return current;
}

// ---- read tools ----

async function summary(ctx: AppContext): Promise<ScriptSummary> {
  const { model } = need(ctx);
  const l = layout(model, { paper: paperOf(ctx, model) });
  const sceneList = scenes(model, l);
  const title = model.titlePage.find((f) => f.key.toLowerCase() === 'title');
  return {
    title: title ? title.value : null,
    pageCount: l.pages.length,
    wordCount: wordCount(model),
    emptyBeats: emptyBeatCount(model).label,
    pendingSuggestions: internal(ctx).count(),
    scenes: await Promise.all(
      sceneList.map(async (s) => ({
        id: s.id,
        number: s.number,
        heading: s.heading,
        summary: s.summary,
        storyline: s.storyline,
        fixed: s.fixed,
        beatId: s.beatId,
        page: s.page,
        length: formatEighths(s.eighths),
        hash: await sha256Hex(sceneText(model, s.id, l)!),
      })),
    ),
    beats: beats(model, l).map((b) => ({
      id: b.id,
      number: b.number,
      title: b.title,
      description: b.description,
      status: b.status,
      length: formatEighths(b.eighths),
      sceneIds: b.sceneIds,
    })),
  };
}

async function readScene(ctx: AppContext, args: Args) {
  const { model } = need(ctx);
  only(args, ['sceneId', 'number']);
  const sceneId = idArg(args, 'sceneId');
  const number = args.number;
  if ((sceneId === undefined) === (number === undefined)) fail('invalid_input', 'sceneId, number: give exactly one');
  if (number !== undefined && (typeof number !== 'number' || !Number.isInteger(number) || number < 1)) {
    fail('invalid_input', 'number: must be a whole number from 1');
  }
  const list = scenes(model, NO_LAYOUT);
  const s = (sceneId !== undefined ? list.find((x) => x.id === sceneId) : list.find((x) => x.number === number)) ?? fail('not_found', notFound('scene'));
  const t = sceneText(model, s.id, NO_LAYOUT)!;
  return { id: s.id, number: s.number, heading: s.heading, hash: await sha256Hex(t), text: t };
}

async function readScript(ctx: AppContext) {
  const { model } = need(ctx);
  const t = write(model);
  return { text: t, hash: await sha256Hex(t), sceneCount: scenes(model, NO_LAYOUT).length };
}

function listSuggestions(ctx: AppContext): { suggestions: SuggestionInfo[] } {
  need(ctx);
  return {
    suggestions: internal(ctx)
      .items()
      .map(({ suggestion: s, status, label }) => {
        const a = s.anchor;
        return {
          id: s.id,
          kind: s.kind,
          status,
          label,
          sceneId: a.kind === 'scene' ? a.id : null,
          beatId: a.kind === 'beat' ? a.id : null,
          note: s.note,
        };
      }),
  };
}

// ---- suggest tools ----

interface Draft {
  suggestion: NewSuggestion;
  before: string;
  after: string;
  /** Every text field, for the size limit. */
  texts: (string | undefined)[];
}

async function draft(ctx: AppContext, tool: AssistantRequest['tool'], args: Args): Promise<Draft> {
  const { model } = needWritable(ctx);
  const note = noteArg(args);
  switch (tool) {
    case 'suggest_scene_body': {
      only(args, ['sceneId', 'baseHash', 'body', 'note']);
      const sceneId = idArg(args, 'sceneId', true)!;
      const baseHash = hashArg(args, 'baseHash', true)!;
      const bodyIn = text(args, 'body', { required: true, max: MAX_BODY_CHARS })!;
      const scene = sceneById(model, sceneId);
      const anchorText = await checkBase(model, sceneId, baseHash);
      const body = parseBody(bodyIn);
      const head = model.blocks.find((b) => b.id === scene.id)!;
      const bodyText = write(fragment(model, body));
      return {
        suggestion: { kind: 'scene_body', note, anchor: { kind: 'scene', id: sceneId, text: anchorText }, body, bodyText },
        before: anchorText,
        after: write(fragment(model, [head, ...body])),
        texts: [bodyIn, note],
      };
    }
    case 'suggest_new_scene': {
      only(args, ['afterSceneId', 'atBeatId', 'baseHash', 'heading', 'body', 'summary', 'note']);
      const after = idArg(args, 'afterSceneId');
      const atBeat = idArg(args, 'atBeatId');
      const baseHash = hashArg(args, 'baseHash');
      const headingIn = text(args, 'heading', { required: true, min: 1, max: MAX_HEADING_CHARS })!;
      const bodyIn = text(args, 'body', { required: true, max: MAX_BODY_CHARS })!;
      const summaryIn = text(args, 'summary', { max: MAX_SUMMARY_CHARS }) ?? '';
      if ((after === undefined) === (atBeat === undefined)) fail('invalid_input', 'afterSceneId, atBeatId: give exactly one');
      if (after !== undefined && baseHash === undefined) fail('invalid_input', 'baseHash: required with afterSceneId');
      if (atBeat !== undefined && baseHash !== undefined) fail('invalid_input', 'baseHash: only with afterSceneId');
      let anchor: Anchor;
      if (after !== undefined) {
        sceneById(model, after);
        anchor = { kind: 'scene', id: after, text: await checkBase(model, after, baseHash!) };
      } else {
        beatById(model, atBeat!);
        anchor = { kind: 'beat', id: atBeat!, text: beatText(model, atBeat!)! };
      }
      const body = parseBody(bodyIn);
      const heading = oneLine('heading', headingIn).toUpperCase();
      const summaryText = oneLineSummary(summaryIn);
      const head = headingBlock(heading, summaryText ? { summary: summaryText } : {});
      return {
        suggestion: {
          kind: 'new_scene',
          where: after !== undefined ? 'after_scene' : 'in_beat',
          note,
          anchor,
          heading,
          summary: summaryText,
          body,
          bodyText: write(fragment(model, body)),
        },
        before: '',
        after: write(fragment(model, [head as ElementBlock, ...body])),
        texts: [heading, bodyIn, summaryText, note],
      };
    }
    case 'suggest_scene_summary': {
      only(args, ['sceneId', 'baseHash', 'summary', 'note']);
      const sceneId = idArg(args, 'sceneId', true)!;
      const baseHash = hashArg(args, 'baseHash', true)!;
      const summaryIn = text(args, 'summary', { required: true, max: MAX_SUMMARY_CHARS })!;
      const scene = sceneById(model, sceneId);
      const anchorText = await checkBase(model, sceneId, baseHash);
      const s = oneLineSummary(summaryIn);
      return {
        suggestion: { kind: 'scene_summary', note, anchor: { kind: 'scene', id: sceneId, text: anchorText }, summary: s },
        before: scene.summary,
        after: s,
        texts: [s, note],
      };
    }
    case 'suggest_beat': {
      only(args, ['title', 'description', 'beforeBeatId', 'note']);
      const titleIn = text(args, 'title', { required: true, min: 1, max: MAX_BEAT_TITLE_CHARS })!;
      const description = text(args, 'description', { max: MAX_BEAT_DESCRIPTION_CHARS }) ?? '';
      const before = args.beforeBeatId === null ? undefined : idArg(args, 'beforeBeatId');
      let anchor: Anchor = { kind: 'end' };
      if (before !== undefined) {
        beatById(model, before);
        anchor = { kind: 'beat', id: before, text: beatText(model, before)! };
      }
      const title = oneLine('title', titleIn);
      return {
        suggestion: { kind: 'beat', note, anchor, title, description },
        before: '',
        after: description ? `${title}\n${description}` : title,
        texts: [title, description, note],
      };
    }
    case 'suggest_scene_heading': {
      only(args, ['sceneId', 'baseHash', 'heading', 'note']);
      const sceneId = idArg(args, 'sceneId', true)!;
      const baseHash = hashArg(args, 'baseHash', true)!;
      const headingIn = text(args, 'heading', { required: true, min: 1, max: MAX_HEADING_CHARS })!;
      const scene = sceneById(model, sceneId);
      const anchorText = await checkBase(model, sceneId, baseHash);
      const heading = oneLine('heading', headingIn).toUpperCase();
      return {
        suggestion: { kind: 'scene_heading', note, anchor: { kind: 'scene', id: sceneId, text: anchorText }, heading },
        before: scene.heading,
        after: heading,
        texts: [heading, note],
      };
    }
    case 'suggest_title_page': {
      only(args, [...TITLE_ARGS.map(([arg]) => arg), 'note']);
      const fields: { key: TitleKey; value: string }[] = [];
      for (const [arg, key] of TITLE_ARGS) {
        const v = text(args, arg, { max: MAX_TITLE_FIELD_CHARS });
        if (v === undefined) continue;
        // Contact may hold several lines (US-060-AC3); every other field is one line.
        fields.push({ key, value: key === 'Contact' ? v.replace(/\r\n?/g, '\n') : oneLine(arg, v) });
      }
      if (fields.length === 0) fail('invalid_input', MESSAGES.title_page_none);
      const current = (key: string) => model.titlePage.find((f) => f.key.toLowerCase() === key.toLowerCase())?.value ?? '';
      return {
        suggestion: { kind: 'title_page', note, anchor: { kind: 'title_page', text: titlePageText(model) }, fields },
        before: fieldLines(fields.map((f) => ({ key: f.key, value: current(f.key) }))),
        after: fieldLines(fields),
        texts: [...fields.map((f) => f.value), note],
      };
    }
    default:
      return fail('internal', MESSAGES.internal);
  }
}

/** Why an edit that passed its checks could not be applied a moment later: the script changed meanwhile. */
function refusal(ctx: AppContext, s: NewSuggestion): never {
  const { model } = needWritable(ctx);
  const a = s.anchor;
  if ((a.kind === 'scene' || a.kind === 'beat') && anchorText(model, a) === null) fail('not_found', notFound(a.kind));
  return fail('stale_base', a.kind === 'scene' ? MESSAGES.stale_base : MESSAGES.changed);
}

async function suggest(ctx: AppContext, tool: AssistantRequest['tool'], args: Args): Promise<SuggestResult> {
  const d = await draft(ctx, tool, args);
  if (bytes(...d.texts) > MAX_SUGGESTION_TEXT_BYTES) fail('too_large', MESSAGES.too_large);
  // US-108-AC10: the checks above wait for hashes; the settings are read again now, right before the edit.
  // "Allow AI assistants" turned off meanwhile refuses; "Let AI write without asking" turned off meanwhile
  // makes the edit a pending suggestion, as if it had been off from the start.
  if (ctx.settings.get(ASSISTANT_ENABLED_SETTING) !== true) fail('disabled', DISABLED_MESSAGE);
  const store = internal(ctx);
  const model = need(ctx).model;
  const label = labelOf(model, d.suggestion) ?? '';
  // US-108: applied at once through the Accept path; nothing waits, so the pending limit does not apply.
  if (ctx.settings.get(ASSISTANT_DIRECT_SETTING) === true) {
    const s = store.applyNow(d.suggestion, { label }) ?? refusal(ctx, d.suggestion);
    return { suggestionId: s.id, status: 'applied' };
  }
  if (store.count() >= MAX_PENDING_SUGGESTIONS) fail('limit_reached', MESSAGES.limit_reached);
  const s = store.add(d.suggestion, { label, before: d.before, after: d.after });
  return { suggestionId: s.id, status: 'pending' };
}

// ---- save and new script (US-110, US-111): the writer's own commands, whatever the direct-write setting ----

/** US-110: Save now. A script always has a file (New script names it first), so there is no untitled case. */
async function saveScript(ctx: AppContext, args: Args) {
  needWritable(ctx);
  only(args, []);
  if (!(await filesFor(ctx).saveNow())) fail('internal', MESSAGES.save_failed);
  return { status: 'saved' };
}

/**
 * US-111: File > New script… once the beat source is chosen. The writer's answer to the system dialog can
 * take longer than the call may (CALL_TIMEOUT_MS), so this answers at once and the flow carries on.
 */
function newScript(ctx: AppContext, args: Args) {
  only(args, ['beats']);
  const beats = idArg(args, 'beats') ?? 'free';
  if (!TEMPLATES.some((t) => t.id === beats)) fail('invalid_input', `beats: not a beat template; use one of ${TEMPLATES.map((t) => t.id).join(', ')}`);
  // One New script dialog at a time, whether the writer's own (File > New script…) or an earlier call's.
  if (newScriptDialogOpen(ctx)) fail('busy', MESSAGES.new_script_busy);
  void startNewScript(ctx, beats).catch(() => false); // the files controller shows and logs its own failures
  return { status: 'waiting_for_writer' };
}

// ---- entry point ----

async function run(ctx: AppContext, r: AssistantRequest): Promise<Json> {
  const args: Args = r.args && typeof r.args === 'object' && !Array.isArray(r.args) ? r.args : {};
  switch (r.tool) {
    case 'get_script_summary':
      need(ctx);
      only(args, []);
      return (await summary(ctx)) as unknown as Json;
    case 'read_scene':
      return readScene(ctx, args);
    case 'read_script':
      need(ctx);
      only(args, []);
      return readScript(ctx);
    case 'list_suggestions':
      need(ctx);
      only(args, []);
      return listSuggestions(ctx) as unknown as Json;
    case 'suggest_scene_body':
    case 'suggest_new_scene':
    case 'suggest_scene_summary':
    case 'suggest_beat':
    case 'suggest_scene_heading':
    case 'suggest_title_page':
      return (await suggest(ctx, r.tool, args)) as unknown as Json;
    case 'save_script':
      return saveScript(ctx, args);
    case 'new_script':
      return newScript(ctx, args);
    default:
      return fail('unknown_tool', 'Not one of the Page One tools.');
  }
}

const TOOLS: ReadonlySet<string> = new Set<AssistantRequest['tool']>([
  'get_script_summary', 'read_scene', 'read_script', 'list_suggestions', 'suggest_scene_body',
  'suggest_new_scene', 'suggest_scene_summary', 'suggest_beat', 'suggest_scene_heading',
  'suggest_title_page', 'save_script', 'new_script',
]);

const queues = new WeakMap<AppContext, Promise<unknown>>();

/** Defence in depth: the native side does not listen while the setting is off, but a request that reaches
 * the webview anyway (one in flight when it was turned off, or a stop that failed) is refused. */
const DISABLED_MESSAGE = '"Allow AI assistants" is off in Page One.';

/** Answers one request. Requests are handled one at a time, in arrival order. While "Allow AI assistants"
 * is off, checked when the request's turn comes, every request is refused with `disabled`. */
export function handleAssistantRequest(ctx: AppContext, r: AssistantRequest): Promise<AssistantOutcome> {
  const prev = queues.get(ctx) ?? Promise.resolve();
  const next = prev.then(async (): Promise<AssistantOutcome> => {
    let outcome: AssistantOutcome;
    try {
      if (ctx.settings.get(ASSISTANT_ENABLED_SETTING) !== true) fail('disabled', DISABLED_MESSAGE);
      outcome = { ok: await run(ctx, r) };
    } catch (e) {
      outcome =
        e instanceof ToolFailure
          ? { error: { code: e.code, message: e.message } }
          : { error: { code: 'internal', message: MESSAGES.internal } };
    }
    // The tool name and the result code only (US-107-AC1).
    const tool = TOOLS.has(r.tool) ? r.tool : 'unknown';
    void ctx.platform.log.event({ type: 'assistant_call', tool, result: 'ok' in outcome ? 'ok' : outcome.error.code });
    return outcome;
  });
  queues.set(ctx, next.catch(() => undefined));
  return next;
}
