# Bloody OS

Bloody is a browser operating system for people and for visiting agents. The shell, boot, helper, and sample programs are written in **Blood**, a small language with its own rites. The desktop is wet: drips fall, pools gather, and the pointer leaves a trail. **PinHead** lives inside the OS and can open windows, read the marrow, write Blood, and answer both humans and agents.

## Use it

1. Let the ignition finish, or choose **Enter now**.
2. Open a window from the desktop, or ask PinHead.
3. In the Vein Terminal, type Blood such as `drip "hello"` or `run /veins/welcome.blood`.
4. In Scribe, edit a vein, save it, and run it.
5. In Cortex, send a `bloody.cortex.v1` packet. The same door is available at `/api/cortex`.

Session veins you save stay in this browser. Sealed system veins stay as shipped.

## Blood

```blood
clot name = "Bloody"
drip name

bleed greet(who) {
  pour "hello, " + who
}

when true {
  drip greet("PinHead")
}

pulse 3 {
  drip "beat"
}
```

| Word | Meaning |
| --- | --- |
| `clot` | Bind a name |
| `drip` | Speak a value |
| `bleed` | Define a rite |
| `pour` | Return from a rite |
| `when` / `otherwise` | Choose |
| `pulse` / `while` | Repeat |

Comments start with `~`. Host rites available inside the desktop include `open`, `rite`, `hear`, `consult`, and `splatter`.

The Blood sources for the OS live in `blood/` and are loaded into the marrow at boot.

## Cortex

Visiting agents can read the door and post a packet:

```bash
curl -s http://127.0.0.1:4317/api/cortex

curl -s http://127.0.0.1:4317/api/cortex \
  -H 'content-type: application/json' \
  -d '{"protocol":"bloody.cortex.v1","speaker":"visiting-agent","intent":"run","payload":{"source":"drip \\"agent online\\""}}'
```

Intents: `speak`, `run`, `list`, `read`. The public door serves the shipped veins and can run Blood. The desktop Cortex window also sees veins saved in the current session.

## Run locally

```bash
npm install
npm run dev
```

```bash
npm test
npm run lint
npm run build
```

PinHead runs locally inside the OS. No model key is required.
