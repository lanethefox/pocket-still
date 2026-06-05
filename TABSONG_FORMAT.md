# `.tabsong` — a software-friendly tab format

A `.tabsong` file is plain JSON describing a fretted-string tab (banjo, guitar, etc.)
in a form that's trivial for software to read and play. It replaces the visual
PDF/TablEdit layout with explicit notes, durations, pitches, and tunings.

## Top-level fields

| field | meaning |
|-------|---------|
| `format` | always `"tabsong"` |
| `version` | format version (currently `1`) |
| `title`, `artist`, `credit`, `note` | metadata strings |
| `instrument` | e.g. `"banjo"` |
| `tuning` | the tuning the tab was **written** in (see below) |
| `timeSignature` | `[numerator, denominator]`, e.g. `[2,4]` |
| `tempo` | default beats-per-minute (quarter notes) |
| `swing` | `0.0` straight … `1.0` hard swing |
| `durationUnit` | base unit for `d` — `"eighth"` |
| `events` | the ordered list of notes/chords to play |

## Tuning

```json
"tuning": {
  "name": "Sawmill (gDGCD)",
  "strings": [
    {"n":1, "note":"D4", "midi":62},
    {"n":2, "note":"C4", "midi":60},
    {"n":3, "note":"G3", "midi":55},
    {"n":4, "note":"D3", "midi":50},
    {"n":5, "note":"G4", "midi":67}
  ]
}
```

`n` is the string number (1 = first/highest string). `midi` is the open-string
pitch. A player derives any fretted pitch as `open_string_midi + fret`, so the
same tab plays correctly in any tuning the user selects.

## Events

Each event is one rhythmic slot — a single note or a chord struck together.

```json
{"d":1, "notes":[{"str":3,"fret":0,"midi":55,"lh":2,"rh":"I"}], "tech":"Sl"}
```

| field | meaning |
|-------|---------|
| `d` | duration in eighth-note units: `1`=eighth, `2`=quarter, `3`=dotted quarter, `4`=half |
| `notes` | one or more simultaneous notes |
| `notes[].str` | string number (matches a tuning string `n`) |
| `notes[].fret` | fret number (0 = open) |
| `notes[].midi` | precomputed MIDI pitch in the written tuning (a convenience/fallback) |
| `notes[].lh` | optional left-hand fretting finger: `1`,`2`,`3`,`4` (drawn in blue above the staff) |
| `notes[].rh` | optional right-hand picking finger: `"T"`,`"I"`,`"M"` (drawn in orange below the staff) |
| `tech` | optional technique marker(s): `H` hammer-on, `Po` pull-off, `Sl` slide, `T` thumb |

`lh`/`rh` are the fingering annotations. They are edited in the app's **Edit**
mode (click a fret number to select a note), persist on **Save**, and appear on
the **Print / Export PDF** output.

Events play strictly in order; total song length is the sum of all `d` values.

## How `Julie.tabsong` was produced

The source `julie-ch-tab-*.pdf` is a vector PDF exported from TablEdit. It was
parsed directly (no OCR): the fret-number glyphs give string + fret, the staff
geometry gives which string each glyph sits on, and the engraved **beams** give
the rhythm — beamed note pairs are eighth notes, un-beamed notes are quarters.
Pitches come from the sawmill tuning (gDGCD) printed on the tab.
