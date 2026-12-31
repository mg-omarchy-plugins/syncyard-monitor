# Syncyard monitor

[![Version](https://img.shields.io/github/v/release/mg-omarchy-plugins/syncyard-monitor?label=version)](https://github.com/mg-omarchy-plugins/syncyard-monitor/releases)

A page for [Systems monitor](https://github.com/mg-omarchy-plugins/systems-monitor), an [Omarchy](https://omarchy.org) shell plugin that sets one screen aside for full-screen pages. This one shows the local model that is running, and the machine under it.

- How full the context window is, as one bar: what was cached, what is new, what is still to be read, and the answer.
- How fast the model reads and writes, and the fastest it has been.
- What it is doing: loading, reading, thinking, answering, idle, and how many requests wait.
- Load, temperature, memory and power of the graphics card, load and temperature of the processor, memory in use, and one bar for each processor thread.

It works with [llama.cpp](https://github.com/ggml-org/llama.cpp)'s `llama-server` and with Basalt, started by [Syncyard](https://github.com/mamounalghaslan/syncyard) or by hand.

## Install

It needs Systems monitor, and `python`. NVIDIA cards also need `nvidia-smi`.

```bash
omarchy plugin add https://github.com/mg-omarchy-plugins/syncyard-monitor
omarchy plugin enable mg.syncyard-monitor
```

The page then takes its turn with the others. To go straight to it:

```bash
omarchy-shell mg.systems-monitor show mg.syncyard-monitor
```

## The figures

Each is current / max. A dash means unknown, or that it does not apply.

| | current | max |
|---|---|---|
| Context | tokens in the context window | its size |
| Input | prompt tokens, cached ones included | context size |
| Output | tokens written | the request's limit, or the room left |
| Cached | prompt tokens reused from before | input |
| Read, Write | tokens per second | the fastest so far |
| Drafts | tokens guessed ahead that were right | all that were guessed |

- When an answer ends, its numbers stay until the next one.
- **Drafts** is a dash until the server counts them, which Basalt does and llama.cpp does not.
- With llama.cpp the speeds are timed from one look to the next, so a prompt that is read in under half a second has none. The fastest speeds start over with another model.
- With Basalt the fastest speeds are its own records.

## Settings

The page looks for a server on ports 9931 and 9932, which are Syncyard's. For others, create `~/.config/omarchy/syncyard-monitor.json`; it applies when you save it. The first port with a server that is ready is shown, and stays until that server stops or the page comes back.

```json
{ "ports": [8080, 9931, 9932] }
```

## Good to know

- Only this PC is asked, two to four times a second, and only while the page is on the screen. Nothing runs while another page shows.
- If something else is on a named port and redirects to another address, that address is asked once, because QML follows redirects by itself. The port is then left alone until the settings change or the shell restarts.
- So an answer that llama.cpp gives meanwhile is not timed. Its context still shows, in grey. Basalt remembers finished answers itself.
- A server that needs an API key, or a `llama-server` started with `--no-slots`, shows as "Server does not share its status".
- The dials are those of [System gauges](https://github.com/mg-omarchy-plugins/system-gauges), which is not needed for them. Each of the two reads the sensors by itself, while its page shows.
- Asking an NVIDIA card for its readings keeps it awake.
- The RAM temperatures need [RAM temperature reader](https://github.com/mg-omarchy-plugins/ram-temp-reader) on many laptops. Without it those dials are dimmed.

## Develop

```bash
node --test tests/
python3 tests/test_sampler.py
omarchy plugin validate .
```

The tests run the code in `Server.qml` on a made-up clock and network. To look at one state of the page without a model, name a free port in the settings and start a server that always says the same:

```bash
python3 tests/fake.py 18431 tests/replies/basalt-writing
```

## Versions

The [releases page](https://github.com/mg-omarchy-plugins/syncyard-monitor/releases) says what changed in each version. The middle number goes up for new features, the last one for fixes. `omarchy plugin update mg.syncyard-monitor` brings the newest.

## License

[MIT](LICENSE)
