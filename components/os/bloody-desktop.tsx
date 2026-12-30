"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BloodCanvas, type BloodCanvasHandle } from "@/components/os/blood-canvas";
import { formatBloodError, runBlood, type Host } from "@/lib/blood/run";
import { CORTEX_PROTOCOL, parsePacket, type CortexPacket } from "@/lib/cortex";
import {
  listPaths,
  loadMarrow,
  readFile,
  saveMarrow,
  writeFile,
  type MarrowState,
} from "@/lib/os/filesystem";
import { APP_IDS, APP_META, SEED_FILES, type AppId } from "@/lib/os/sources";
import { consultPinHead, type PinAction } from "@/lib/pinhead";

type Win = {
  id: string;
  app: AppId;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
};

type ChatLine = { from: "you" | "pinhead" | "system"; text: string };

type CortexLog = { at: string; packet: string; reply: string };

const BOOT_FALLBACK = ["BLOODY OS", "marrow online", "PinHead listening"];

export function BloodyDesktop() {
  const canvasRef = useRef<BloodCanvasHandle>(null);
  const [phase, setPhase] = useState<"boot" | "desktop">("boot");
  const [bootLines, setBootLines] = useState<string[]>([]);
  const [marrow, setMarrow] = useState<MarrowState>({ files: {} });
  const [windows, setWindows] = useState<Win[]>([]);
  const [zTop, setZTop] = useState(10);
  const [clock, setClock] = useState("");
  const [mobile, setMobile] = useState(false);
  const [chat, setChat] = useState<ChatLine[]>([
    { from: "pinhead", text: "I am PinHead. The desktop is yours, and visiting agents may use the Cortex." },
  ]);
  const [pinDraft, setPinDraft] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [termLines, setTermLines] = useState<string[]>(["Vein terminal. Blood is the shell language."]);
  const [termDraft, setTermDraft] = useState("");
  const [scribePath, setScribePath] = useState("/veins/welcome.blood");
  const [scribeBody, setScribeBody] = useState("");
  const [scribeOut, setScribeOut] = useState("");
  const [scribeError, setScribeError] = useState("");
  const [marrowPick, setMarrowPick] = useState("/veins/welcome.blood");
  const [cortexDraft, setCortexDraft] = useState(
    JSON.stringify(
      {
        protocol: CORTEX_PROTOCOL,
        speaker: "visiting-agent",
        intent: "run",
        payload: { source: 'drip "agent online"' },
      },
      null,
      2,
    ),
  );
  const [cortexLog, setCortexLog] = useState<CortexLog[]>([]);
  const [cortexError, setCortexError] = useState("");
  const [heartLines, setHeartLines] = useState<string[]>([]);
  const [beats, setBeats] = useState(72);
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const paths = useMemo(() => listPaths(marrow), [marrow]);

  useEffect(() => {
    const loaded = loadMarrow();
    setMarrow(loaded);
    const welcome = readFile(loaded, "/veins/welcome.blood");
    setScribeBody(welcome?.body ?? "");
    const media = window.matchMedia("(max-width: 760px)");
    const sync = () => setMobile(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    const tick = () =>
      setClock(
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
      );
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (phase !== "desktop") return;
    const id = window.setInterval(() => {
      setBeats((value) => 68 + Math.round(Math.sin(Date.now() / 700) * 6) + (value % 2));
    }, 900);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const source =
        SEED_FILES.find((file) => file.path === "/boot/ignite.blood")?.body ??
        'drip "BLOODY OS"';
      let lines = BOOT_FALLBACK;
      try {
        const result = await runBlood(source, { host: { rite: () => null } });
        lines = result.output;
      } catch {
        lines = BOOT_FALLBACK;
      }
      for (const line of lines) {
        if (cancelled) return;
        setBootLines((current) => [...current, line]);
        await wait(reduceMotion() ? 40 : 280);
      }
      await wait(reduceMotion() ? 40 : 420);
      if (!cancelled) setPhase("desktop");
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (phase !== "desktop" || marrow.files["/system/shell.blood"] === undefined) return;
    void runBlood(marrow.files["/system/shell.blood"]!.body).then((result) => {
      setTermLines((current) => [...current, ...result.output]);
    });
    const heart = marrow.files["/veins/heartbeat.blood"];
    if (heart) {
      void runBlood(heart.body).then((result) => setHeartLines(result.output));
    }
    openApp("pinhead");
    // Open the helper once the desktop is alive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, marrow.files["/system/shell.blood"]?.body]);

  function persist(next: MarrowState) {
    setMarrow(next);
    saveMarrow(next);
  }

  function host(): Host {
    return {
      rite: (args) => {
        setChat((current) => [...current, { from: "system", text: `rite ${String(args[0] ?? "")}` }]);
        return null;
      },
      hear: () => pinDraft,
      consult: async (args) => {
        const reply = await consultPinHead(String(args[0] ?? ""), marrow, host);
        return reply.text;
      },
      open: (args) => {
        const app = String(args[0] ?? "") as AppId;
        if (APP_IDS.includes(app)) openApp(app);
        return null;
      },
      splatter: () => {
        canvasRef.current?.splatter();
        return null;
      },
    };
  }

  function openApp(app: AppId) {
    setWindows((current) => {
      const existing = current.find((win) => win.app === app);
      const nextZ = zTop + 1;
      setZTop(nextZ);
      if (existing) {
        return current.map((win) =>
          win.id === existing.id ? { ...win, minimized: false, z: nextZ } : win,
        );
      }
      const offset = current.length * 26;
      const wide = window.innerWidth;
      return [
        ...current,
        {
          id: `${app}-${Date.now()}`,
          app,
          x: mobile ? 8 : Math.min(300 + offset, Math.max(24, wide - 620)),
          y: mobile ? 56 : 28 + offset,
          w: mobile ? Math.max(280, window.innerWidth - 16) : Math.min(580, wide - 330),
          h: mobile ? Math.max(320, window.innerHeight - 150) : 440,
          z: nextZ,
          minimized: false,
        },
      ];
    });
  }

  function focusWin(id: string) {
    const nextZ = zTop + 1;
    setZTop(nextZ);
    setWindows((current) => current.map((win) => (win.id === id ? { ...win, z: nextZ } : win)));
  }

  async function runInTerminal(source: string) {
    const trimmed = source.trim();
    if (!trimmed) return;
    setTermLines((current) => [...current, `› ${trimmed}`]);
    const runFile = trimmed.match(/^run\s+(\/\S+)$/i);
    const openMatch = trimmed.match(/^open\s+([a-z]+)$/i);
    try {
      if (openMatch && APP_IDS.includes(openMatch[1] as AppId)) {
        openApp(openMatch[1] as AppId);
        setTermLines((current) => [...current, `opened ${openMatch[1]}`]);
        return;
      }
      let blood = trimmed;
      if (runFile) {
        const file = readFile(marrow, runFile[1] ?? "");
        if (!file) throw new Error(`no vein at ${runFile[1]}`);
        blood = file.body;
      }
      const result = await runBlood(blood, { host: host() });
      setTermLines((current) => [
        ...current,
        ...(result.output.length ? result.output : ["(quiet)"]),
      ]);
    } catch (error) {
      setTermLines((current) => [...current, formatBloodError(error)]);
    }
  }

  async function runScribe() {
    setScribeError("");
    setScribeOut("");
    try {
      const result = await runBlood(scribeBody, { host: host() });
      setScribeOut(result.output.join("\n") || "(quiet)");
      canvasRef.current?.splatter();
    } catch (error) {
      setScribeError(formatBloodError(error));
    }
  }

  function saveScribe() {
    try {
      const next = writeFile(marrow, scribePath, scribeBody, "blood");
      persist(next);
      setScribeError("");
      setScribeOut(`saved ${scribePath}`);
    } catch (error) {
      setScribeError(error instanceof Error ? error.message : "could not save");
    }
  }

  async function sendPin(text = pinDraft) {
    const heard = text.trim();
    if (!heard || pinBusy) return;
    setPinDraft("");
    setChat((current) => [...current, { from: "you", text: heard }]);
    setPinBusy(true);
    try {
      const source = readFile(marrow, "/system/pinhead.blood")?.body;
      let replyText = "";
      let actions: PinAction[] = [];
      if (source) {
        const consulted = await consultPinHead(heard, marrow, host);
        replyText = consulted.text;
        actions = consulted.actions;
        await runBlood(source, {
          host: {
            hear: () => heard,
            consult: () => replyText,
          },
        });
      } else {
        const consulted = await consultPinHead(heard, marrow, host);
        replyText = consulted.text;
        actions = consulted.actions;
      }
      for (const action of actions) await applyAction(action);
      setChat((current) => [...current, { from: "pinhead", text: replyText }]);
    } catch (error) {
      setChat((current) => [...current, { from: "pinhead", text: formatBloodError(error) }]);
    } finally {
      setPinBusy(false);
    }
  }

  async function applyAction(action: PinAction) {
    if (action.type === "open") openApp(action.app);
    if (action.type === "splatter") canvasRef.current?.splatter();
    if (action.type === "write") {
      const next = writeFile(marrow, action.path, action.body, "blood");
      persist(next);
      setScribePath(action.path);
      setScribeBody(action.body);
    }
  }

  async function sendCortex() {
    setCortexError("");
    let packet: CortexPacket;
    try {
      packet = parsePacket(JSON.parse(cortexDraft));
    } catch (error) {
      setCortexError(error instanceof Error ? error.message : "invalid packet");
      return;
    }

    let reply: unknown;
    try {
      if (packet.intent === "list") {
        reply = { protocol: CORTEX_PROTOCOL, ok: true, veins: paths };
      } else if (packet.intent === "read") {
        const file = readFile(marrow, packet.payload?.path ?? "");
        reply = file
          ? { protocol: CORTEX_PROTOCOL, ok: true, path: file.path, body: file.body }
          : { protocol: CORTEX_PROTOCOL, ok: false, error: "vein not found" };
      } else if (packet.intent === "speak") {
        const consulted = await consultPinHead(packet.payload?.text ?? "", marrow, host);
        for (const action of consulted.actions) await applyAction(action);
        reply = { protocol: CORTEX_PROTOCOL, ok: true, speaker: "PinHead", reply: consulted.text };
      } else {
        const result = await runBlood(packet.payload?.source ?? "", { host: host() });
        reply = { protocol: CORTEX_PROTOCOL, ok: true, output: result.output, steps: result.steps };
      }
    } catch (error) {
      reply = { protocol: CORTEX_PROTOCOL, ok: false, error: formatBloodError(error) };
    }

    try {
      await fetch("/api/cortex", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(packet),
      });
    } catch {
      // The session reply already stands if the door is unreachable.
    }

    setCortexLog((current) => [
      {
        at: new Date().toLocaleTimeString(),
        packet: JSON.stringify(packet),
        reply: JSON.stringify(reply, null, 2),
      },
      ...current,
    ]);
  }

  const selected = readFile(marrow, marrowPick);

  return (
    <div className="relative min-h-dvh overflow-hidden bg-[#090103] text-[#f6e6e4]">
      <BloodCanvas ref={canvasRef} active={phase === "desktop"} />
      <div className="pointer-events-none fixed inset-0 z-[1] bg-[radial-gradient(circle_at_50%_0%,rgba(120,10,24,0.28),transparent_42%)]" />

      {phase === "boot" ? (
        <div className="relative z-10 flex min-h-dvh flex-col items-center justify-center px-6">
          <p className="font-heading text-5xl tracking-[0.28em] text-[#f3d2d0] sm:text-7xl">BLOODY</p>
          <p className="mt-3 text-sm tracking-[0.35em] text-[#e7a0a4]">OPERATING SYSTEM</p>
          <div className="mt-10 w-full max-w-md rounded-2xl border border-[#7a1d28]/70 bg-[#140306]/70 p-5 font-mono text-sm text-[#ffb3b8] shadow-[0_0_40px_rgba(140,10,24,0.35)]">
            {bootLines.length === 0 ? <p>filling the first vein…</p> : null}
            {bootLines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
          <Button
            className="mt-6"
            variant="outline"
            onClick={() => setPhase("desktop")}
          >
            Enter now
          </Button>
        </div>
      ) : (
        <div className="relative z-10 flex min-h-dvh flex-col">
          <header
            data-os-chrome
            className="flex items-center justify-between border-b border-[#6d1822]/80 bg-[#120306]/75 px-3 py-2 backdrop-blur-md sm:px-4"
          >
            <div className="flex items-center gap-3">
              <span className="font-heading text-lg tracking-[0.22em]">BLOODY</span>
              <span className="hidden text-xs text-[#e7a0a4] sm:inline">Blood language · PinHead</span>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs text-[#ffb3b8]">
              <span>{beats} bpm</span>
              <span>{clock}</span>
            </div>
          </header>

          <main className="relative flex-1">
            <div className="absolute left-3 top-3 z-[5] grid w-[min(100%-1.5rem,16.5rem)] grid-cols-1 gap-2 sm:left-4 sm:top-4">
              {APP_IDS.map((app) => (
                <button
                  key={app}
                  data-os-chrome
                  onClick={() => openApp(app)}
                  className="rounded-xl border border-[#7a2430]/70 bg-[#1a0609]/78 px-3 py-2.5 text-left shadow-[inset_0_1px_0_rgba(255,180,180,0.08)] backdrop-blur-sm transition hover:border-[#d14b58]"
                >
                  <span className="block text-sm text-[#ffe8e6]">{APP_META[app].title}</span>
                  <span className="mt-1 block text-[11px] text-[#e0a0a4]">{APP_META[app].blurb}</span>
                </button>
              ))}
            </div>

            {windows
              .filter((win) => !win.minimized)
              .filter((win) => !mobile || win.z === Math.max(...windows.filter((item) => !item.minimized).map((item) => item.z)))
              .map((win) => (
                <section
                  key={win.id}
                  data-os-chrome
                  className="absolute overflow-hidden rounded-2xl border border-[#8d2a36]/80 bg-[#140407]/92 shadow-[0_18px_50px_rgba(0,0,0,0.45)]"
                  style={{
                    left: mobile ? 8 : win.x,
                    top: mobile ? 8 : win.y,
                    width: mobile ? "calc(100% - 16px)" : win.w,
                    height: mobile ? "calc(100% - 72px)" : win.h,
                    zIndex: win.z,
                  }}
                  onPointerDown={() => focusWin(win.id)}
                >
                  <div
                    className="flex cursor-grab items-center justify-between border-b border-[#6d1822] bg-[#22070c] px-3 py-2 active:cursor-grabbing"
                    onPointerDown={(event) => {
                      if (mobile) return;
                      focusWin(win.id);
                      drag.current = { id: win.id, dx: event.clientX - win.x, dy: event.clientY - win.y };
                      (event.target as HTMLElement).setPointerCapture(event.pointerId);
                    }}
                    onPointerMove={(event) => {
                      if (!drag.current || drag.current.id !== win.id) return;
                      const x = Math.max(0, event.clientX - drag.current.dx);
                      const y = Math.max(0, event.clientY - drag.current.dy);
                      setWindows((current) =>
                        current.map((item) => (item.id === win.id ? { ...item, x, y } : item)),
                      );
                    }}
                    onPointerUp={() => {
                      drag.current = null;
                    }}
                  >
                    <p className="text-sm tracking-wide">{APP_META[win.app].title}</p>
                    <div className="flex gap-1">
                      <button
                        className="rounded-md px-2 py-0.5 text-xs text-[#ffb3b8] hover:bg-[#3a1016]"
                        onClick={() =>
                          setWindows((current) =>
                            current.map((item) =>
                              item.id === win.id ? { ...item, minimized: true } : item,
                            ),
                          )
                        }
                      >
                        hide
                      </button>
                      <button
                        className="rounded-md px-2 py-0.5 text-xs text-[#ffb3b8] hover:bg-[#3a1016]"
                        onClick={() =>
                          setWindows((current) => current.filter((item) => item.id !== win.id))
                        }
                      >
                        close
                      </button>
                    </div>
                  </div>
                  <div className="h-[calc(100%-41px)] overflow-auto p-3">
                    {win.app === "terminal" ? (
                      <TerminalPane
                        lines={termLines}
                        draft={termDraft}
                        setDraft={setTermDraft}
                        onRun={() => {
                          const value = termDraft;
                          setTermDraft("");
                          void runInTerminal(value);
                        }}
                      />
                    ) : null}
                    {win.app === "marrow" ? (
                      <div className="grid h-full gap-3 md:grid-cols-[180px_1fr]">
                        <div className="space-y-1">
                          {paths.length === 0 ? (
                            <p className="text-sm text-[#e0a0a4]">No veins in the marrow.</p>
                          ) : (
                            paths.map((path) => (
                              <button
                                key={path}
                                className={`block w-full rounded-lg px-2 py-1.5 text-left font-mono text-xs ${
                                  marrowPick === path ? "bg-[#4a121a] text-white" : "text-[#f0c8c8] hover:bg-[#2a0b10]"
                                }`}
                                onClick={() => setMarrowPick(path)}
                              >
                                {path}
                              </button>
                            ))
                          )}
                        </div>
                        <div className="rounded-xl border border-[#5c1820] bg-[#0d0305] p-3">
                          {selected ? (
                            <>
                              <div className="mb-2 flex items-center justify-between gap-2">
                                <p className="font-mono text-xs text-[#ffb3b8]">{selected.path}</p>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setScribePath(selected.path);
                                    setScribeBody(selected.body);
                                    openApp("scribe");
                                  }}
                                >
                                  Open in Scribe
                                </Button>
                              </div>
                              <pre className="whitespace-pre-wrap font-mono text-xs leading-5 text-[#f6e6e4]">
                                {selected.body}
                              </pre>
                            </>
                          ) : (
                            <p className="text-sm text-[#e0a0a4]">Choose a vein to read it.</p>
                          )}
                        </div>
                      </div>
                    ) : null}
                    {win.app === "scribe" ? (
                      <div className="flex h-full flex-col gap-2">
                        <div className="flex flex-wrap gap-2">
                          <Input
                            value={scribePath}
                            onChange={(event) => setScribePath(event.target.value)}
                            className="max-w-xs border-[#6d1822] bg-[#0d0305] font-mono text-xs"
                          />
                          <Button size="sm" onClick={saveScribe}>
                            Save vein
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => void runScribe()}>
                            Run Blood
                          </Button>
                        </div>
                        <Textarea
                          value={scribeBody}
                          onChange={(event) => setScribeBody(event.target.value)}
                          className="min-h-40 flex-1 border-[#6d1822] bg-[#0d0305] font-mono text-xs"
                        />
                        {scribeError ? <p className="text-sm text-[#ff8d96]">{scribeError}</p> : null}
                        {scribeOut ? (
                          <pre className="max-h-28 overflow-auto rounded-lg bg-[#0d0305] p-2 font-mono text-xs text-[#ffd0d2]">
                            {scribeOut}
                          </pre>
                        ) : (
                          <p className="text-xs text-[#c9898d]">Run a vein to see its drip.</p>
                        )}
                      </div>
                    ) : null}
                    {win.app === "pinhead" ? (
                      <PinPane
                        chat={chat}
                        draft={pinDraft}
                        busy={pinBusy}
                        setDraft={setPinDraft}
                        onSend={() => void sendPin()}
                      />
                    ) : null}
                    {win.app === "cortex" ? (
                      <div className="flex h-full flex-col gap-2">
                        <p className="text-xs leading-5 text-[#e0a0a4]">
                          Visiting agents post {CORTEX_PROTOCOL} packets. This window speaks the same
                          protocol against your session marrow, then mirrors the packet to the cortex door.
                        </p>
                        <Textarea
                          value={cortexDraft}
                          onChange={(event) => setCortexDraft(event.target.value)}
                          className="min-h-36 border-[#6d1822] bg-[#0d0305] font-mono text-xs"
                        />
                        <Button size="sm" className="w-fit" onClick={() => void sendCortex()}>
                          Send packet
                        </Button>
                        {cortexError ? <p className="text-sm text-[#ff8d96]">{cortexError}</p> : null}
                        {cortexLog.length === 0 ? (
                          <p className="text-xs text-[#c9898d]">No agent packets yet.</p>
                        ) : (
                          <div className="space-y-2">
                            {cortexLog.map((entry) => (
                              <pre
                                key={entry.at + entry.packet}
                                className="overflow-auto rounded-lg bg-[#0d0305] p-2 font-mono text-[11px] text-[#ffd0d2]"
                              >
                                {entry.at}
                                {"\n"}
                                {entry.reply}
                              </pre>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : null}
                    {win.app === "heartbeat" ? (
                      <div className="space-y-3">
                        <p className="font-heading text-4xl tracking-wide text-[#ff6b76]">{beats}</p>
                        <p className="text-sm text-[#e0a0a4]">beats each minute, held by the living shell</p>
                        <pre className="rounded-xl bg-[#0d0305] p-3 font-mono text-xs text-[#ffd0d2]">
                          {(heartLines.length ? heartLines : ["listening for a pulse"]).join("\n")}
                        </pre>
                        <p className="text-xs text-[#c9898d]">
                          Open windows: {windows.filter((item) => !item.minimized).length}. Veins: {paths.length}.
                        </p>
                      </div>
                    ) : null}
                    {win.app === "primer" ? <Primer /> : null}
                  </div>
                </section>
              ))}
          </main>

          <footer
            data-os-chrome
            className="flex items-center gap-2 overflow-x-auto border-t border-[#6d1822]/80 bg-[#120306]/80 px-3 py-2 backdrop-blur-md [scrollbar-width:thin]"
          >
            {windows.length === 0 ? (
              <p className="text-xs text-[#c9898d]">No windows open. Choose a vein on the desktop.</p>
            ) : (
              windows.map((win) => (
                <button
                  key={win.id}
                  className="rounded-full border border-[#7a2430] px-3 py-1 text-xs text-[#ffe8e6] hover:bg-[#3a1016]"
                  onClick={() => {
                    if (win.minimized) openApp(win.app);
                    else focusWin(win.id);
                  }}
                >
                  {APP_META[win.app].title}
                </button>
              ))
            )}
            <Button
              size="sm"
              variant="outline"
              className="ml-auto"
              onClick={() => canvasRef.current?.splatter()}
            >
              Pulse
            </Button>
          </footer>
        </div>
      )}
    </div>
  );
}

function TerminalPane({
  lines,
  draft,
  setDraft,
  onRun,
}: {
  lines: string[];
  draft: string;
  setDraft: (value: string) => void;
  onRun: () => void;
}) {
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="min-h-0 flex-1 overflow-auto rounded-xl bg-[#0d0305] p-3 font-mono text-xs leading-5 text-[#ffd0d2]">
        {lines.map((line, index) => (
          <p key={`${index}-${line}`}>{line}</p>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onRun();
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder='drip "hello"   or   run /veins/welcome.blood'
          className="border-[#6d1822] bg-[#0d0305] font-mono text-xs"
        />
        <Button type="submit" size="sm">
          Drip
        </Button>
      </form>
    </div>
  );
}

function PinPane({
  chat,
  draft,
  busy,
  setDraft,
  onSend,
}: {
  chat: ChatLine[];
  draft: string;
  busy: boolean;
  setDraft: (value: string) => void;
  onSend: () => void;
}) {
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 grid-cols-3 gap-1 rounded-full border border-[#8d2a36] bg-[#2a0a10] p-2">
          {Array.from({ length: 9 }).map((_, index) => (
            <span key={index} className="rounded-full bg-[#ff6b76]" />
          ))}
        </div>
        <div>
          <p className="text-sm">PinHead</p>
          <p className="text-xs text-[#e0a0a4]">{busy ? "consulting the cortex" : "listening"}</p>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-auto">
        {chat.map((line, index) => (
          <div
            key={`${index}-${line.text}`}
            className={`rounded-xl px-3 py-2 text-sm leading-5 whitespace-pre-wrap ${
              line.from === "you" ? "ml-8 bg-[#4a121a]" : "mr-8 bg-[#0d0305] text-[#ffd0d2]"
            }`}
          >
            {line.text}
          </div>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          onSend();
        }}
      >
        <Input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Ask PinHead to open, write, or run"
          className="border-[#6d1822] bg-[#0d0305]"
        />
        <Button type="submit" size="sm" disabled={busy}>
          Speak
        </Button>
      </form>
    </div>
  );
}

function Primer() {
  return (
    <div className="space-y-3 text-sm leading-6 text-[#f3d6d4]">
      <p>Blood is how Bloody thinks. A vein is a text of rites.</p>
      <pre className="overflow-auto rounded-xl bg-[#0d0305] p-3 font-mono text-xs text-[#ffd0d2]">{`clot name = "Bloody"
drip name

bleed greet(who) {
  pour "hello, " + who
}

when true {
  drip greet("PinHead")
} otherwise {
  drip "quiet"
}

pulse 3 {
  drip "beat"
}`}</pre>
      <ul className="list-disc space-y-1 pl-5 text-[#e7c4c2]">
        <li>clot binds or refreshes a name.</li>
        <li>drip speaks a value.</li>
        <li>bleed defines a rite. pour returns from it.</li>
        <li>when and otherwise choose a path.</li>
        <li>pulse repeats a count. while repeats a condition.</li>
        <li>Host rites include open, rite, hear, consult, and splatter.</li>
      </ul>
    </div>
  );
}

function wait(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function reduceMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
