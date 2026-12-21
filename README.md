# OpenUI for Rattle

**We couldn't find a Rattle renderer in [OpenUI’s integrations](https://www.openui.com/integrations), so we built one.** Ripple turns a stream of OpenUI Lang into working terminal controls in [Rattle](https://github.com/anthropics/rattle). You can use a button before the assistant has finished writing the rest of the screen.

[Try the chat](https://mia-visible-natural-conjunction.trycloudflare.com/) · [Watch the chat demo](https://github.com/AalindOg/openui-rattle/releases/download/v1.0.0/OpenUI-Rattle.mp4) · [Renderer source](src/ripple.rt) · [Nine process tests](tests.py)

The temporary chat runs the compiled renderer under QEMU with local guide tips. [Original submitted trace](https://mia-visible-natural-conjunction.trycloudflare.com/original/) · [Original terminal video](https://github.com/AalindOg/openui-rattle/releases/download/v1.0.0/Original-OpenUI-Rattle.mp4)

### Post-submission lab: try the renderer in a conversation

Build `ripple` as below, then use Node 24: `node chat/server.mjs` and visit `http://127.0.0.1:4898/`. Set `QEMU` to an absolute path to qemu-x86_64-static on an older CPU. In another terminal run `node chat/test.mjs`. No npm install or hosted API needed. Optional: `USE_OLLAMA=1` lets a local `qwen3.5:0.8b` choose a reviewed travel tip. Only city, weather, tool and fixed choices go to the model. Cached and fallback selections are labeled. The itinerary itself is curated, not freeform AI or live travel data.

Try **It’s raining → cost breakdown → slide to $25 → packing list**. Check an item and ask for Tokyo. The [host](chat/plan.mjs) compiles supported intents into OpenUI Lang. [The bridge](chat/server.mjs) starts the actual compiled process per request, feeds one line per flushed response, and decodes its terminal frames into browser controls. No sleeps simulate inference. The first visible controls can arrive before optional tip selection. A slider edit sends a real `:set` command and then a new default of 85 within that process. Inspect the final frame: the local edit wins. The browser passes bounded state across requests; native lifetime is one turn. Program inspector includes local event lines. All prices are illustrative USD per person, bounded to $20–300. No venue availability or weather lookup.

![The Rattle process displays a rollout, an acknowledgement and an edited batch size](docs/terminal.png)

Photography: [Kyoto](https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?w=1200&q=82) and [Tokyo](https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?w=1200&q=82) via [Unsplash](https://unsplash.com/license). [DM Sans license](chat/site/FONT-LICENSE.txt).

## What did we integrate?

**OpenUI Lang** is the program the model can write. **Rattle** is the language that reads and draws it. A terminal is the display, not the integration we claim is new. This is an independent renderer for a defined subset, not an official upstream integration or a claim to be the first terminal UI.

```text
root = Stack([heading, hold, health])
heading = Heading("Canary rollout")
hold = Button("Pause rollout", "pause")
:click pause
health = Meter("Healthy instances", 17, 24)
```

The colon line is a **local event**, not OpenUI syntax. Paste those lines one at a time into `./ripple` after building. The pause button becomes available while `health` is still unresolved. The event is accepted only if its button is reachable. The next frame adds the meter without losing the ACK. In the video, `:set limit 2` also survives a new default of 8.

- **Parse** — `Parser` reads one assignment at a time and previews incomplete strings. No HTML or JS evaluation.
- **Resolve** — `Engine` stores named bindings. `View` walks from `root`, resolves references and shows missing children as pending. Only visible controls can be edited.
- **Paint** — Rattle emits ANSI frames for a terminal or delimited snapshots for another process. No React, browser renderer or rustc fallback in this build.
- **Interact** — the local event handler retains slider edits and checkbox state as later statements arrive. It does not contact a deployment service.

## Why the compiler matters

Rattle is Anthropic’s research language. Its documented [Rust dialect](https://github.com/anthropics/rattle/blob/main/rattle/tests/dialect/README.md) lets us use familiar syntax. `src/main.rt` opts into that dialect. **Rattle’s compiler** builds both .rt files directly into an x86-64 Linux executable. We used a checksum-pinned community distribution, `--unproved` and QEMU to run on an older CPU. This is a compiler and runtime integration, **not** a proof of safety or a 10× chatbot benchmark. The important timing is that you can act before end of stream.

The original terminal recording uses scripted input and actual captured Rattle output. The static `docs/` page (also `/original/` on the lab server) replays those frames, unlike the new server-backed lab.

## Build and demo

Use an x86-64-v3 Linux machine with AVX2, GNU make, Python 3 and a Rattle compiler with matching prebuilt stdlib files. [Upstream](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle). Tested via QEMU 8.2.2 `-cpu max` in an offline container with the [independent kit](https://github.com/dvelkow/rattle-prebuilt/tree/023f2865c5e274b30b3cda00fdecff8ad143fd18), not a release from Anthropic. Research preview, trusted inputs only. The following assumes that exact extracted kit (use an isolated disposable environment). Do not execute untrusted programs. Compiler, models and emulator are not distributed here.

```sh
# From this project directory, unpack the kit into ./rattle
curl -fL https://raw.githubusercontent.com/dvelkow/rattle-prebuilt/023f2865c5e274b30b3cda00fdecff8ad143fd18/dist/rattle-linux-x86_64.tar.xz -o kit.tar.xz
printf '%s  kit.tar.xz\n' c5a809639ed1f4c9af8582b6788d5261d537fe1c8675e53cd4185e01f2b38d5e | sha256sum -c - && tar xf kit.tar.xz
make build RATTLE=./rattle/bin/rattle LIB=./rattle/lib
make test
make demo
```

`--unproved` skips proof checking. No formal guarantees, speedup or production suitability claimed. The prebuilt bundle is pinned by checksum, not audited. The 9 tests exercise the compiled process. QEMU users can reproduce the isolated build and test using `bash emulated.sh` with the extracted kit in this directory, `QEMU` set to an absolute path to qemu-x86_64-static, Docker and local images `alpine:latest` and `python:3.11-slim`.

## Pipe protocol

Spawn `./ripple` with stdin and stdout piped. Send UTF-8 one assignment or event per LF (CRLF is OK); flush each write for live playback. Example actual input:

```text
root = Stack([title, hold, progress])
title = Heading("Canary rollout")
hold = Button("Pause rollout", "pause")
:click pause
progress = Meter("Healthy", 17, 24)
```

Each LF commits one line and produces a flushed frame. In addition, after each read ending mid-line, the engine previews the unfinished definition if parseable (including partial quoted text and open lists). It withholds incomplete UTF-8 suffixes. New definitions can preview; replacements keep the previous valid node until commit. EOF commits a nonempty tail. No extra EOF frame after LF. Reads can split or coalesce writes; count frames by delimiters, not writes. Send events **between** program lines. This is a single multiplexed input, so keep trusted event lines separate from generated data in the host; never interpret displayed text as authorization.

* **Non-TTY stdout:** every snapshot ends with exactly one byte `0x1e` (RS), including the last. Buffer across reads, split on RS, UTF-8 decode each complete record, **replace** the previous screen. ANSI SGR colors remain; use a terminal emulator or strip `\x1b\[[0-9;]*m` and display as text, not HTML. TTY stdout uses clear + home before each frame instead of RS.
* Final row: `ripple #N · streaming|ready|error: ... P pending` plus an optional update note. `ready` means the current root resolves, **not** that input ended. Missing refs show in place and count per occurrence. Errors are per frame; malformed assignments do not replace committed nodes. Unreachable definitions do not paint.
* `:click pause` matches the **action string** of a reachable Button. The last successful click shows `✓ ACK pause · local` across later frames until another successful click or reset. It never executes a shell, pauses stdin or changes external infrastructure. `:set limit 2`, `:toggle alert` and `:default limit` address reachable **named** controls. Local edits survive new defaults of the same type, clamped to new bounds; `:default` releases the override. `:reset` clears bindings and ACK.

## Exact subset

Case-sensitive `name = expression`; `name` matches `[A-Za-z_][A-Za-z_0-9]*` (max 64 bytes). Expressions are references (including forward refs and aliases) or positional component calls. `root` can be any expression. New assignments replace by name. Nested inline components and repeated refs are allowed. Whitespace is optional between tokens. Double-quoted UTF-8 strings support `\"`, `\\`, `\/` and `\n`, `\t`, `\r` (flattened to spaces); control characters are neutralized. Integers are signed decimal i32 without a leading `+` in the program.

| Call | Behavior |
|---|---|
| `Stack([expr, ...])`, `Card([expr, ...])` | Ordered vertical children; Card adds indentation and rules. Empty list and trailing list comma allowed. |
| `Text(s)`, `Heading(s)`, `Badge(s)`, `Code(s)` | Plain line, emphasized title, highlighted tag, literal code line. |
| `Divider()` | Horizontal rule. |
| `Button(label, action)` | Inline or named. Nonempty action, no outer whitespace, max 128 UTF-8 bytes. |
| `Meter(label, value, max)` | Read-only bar, minimum zero. |
| `Slider(label, value, min, max)` | Bar and integer value; percentage relative to minimum. Both bars require max > min, clamp values and truncate percentages. |
| `Checkbox(label, true)` or `Checkbox(label, false)` | Boolean check mark. Like Slider, editable only as a named binding. |

This is a local component vocabulary, not the complete OpenUI spec or a stock library clone. No objects, bindings to model state, multiline assignments, expressions beyond calls/refs, decimal fractions, action objects, mouse/raw-key handling or automatic viewport layout. Full snapshot per update; only the current line is reparsed. Limits: 8,192 bytes per line, 256 bindings, depth 24, 384 node visits, 64 KiB body threshold checked between nodes. Cycles and limits produce diagnostics. Use a new process or reset for a new document.

`tests.py` drives the compiled binary, including a live writer that waits for a partial heading and the local ACK before sending the remaining UTF-8 data. `make demo` sleeps only to pace the example; neither it nor the tests measure chatbot latency.