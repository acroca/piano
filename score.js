// Shows a MusicXML score and turns it into the list of steps the player has to play.
/* global opensheetmusicdisplay */

const NAMES = { 0: "Do", 2: "Re", 4: "Mi", 5: "Fa", 7: "Sol", 9: "La", 11: "Si" };
const SHARP_NAMES = ["Do", "Do♯", "Re", "Re♯", "Mi", "Fa", "Fa♯", "Sol", "Sol♯", "La", "La♯", "Si"];
const ACCIDENTALS = { "-2": "𝄫", "-1": "♭", 0: "", 1: "♯", 2: "𝄪" };

export const midiName = (midi) => SHARP_NAMES[midi % 12] + (Math.floor(midi / 12) - 1);

export class Score {
  #osmd;
  #colors = new Map(); // note → color
  #cursorAt = 0; // cursor position, counted in calls to next()

  constructor(container) {
    this.#osmd = new opensheetmusicdisplay.OpenSheetMusicDisplay(container, {
      drawPartNames: false,
      drawMetronomeMarks: false,
      measureNumberInterval: 4,
      cursorsOptions: [{ type: 0, color: "#ffb300", alpha: 0.5, follow: false }],
      onRender: () => this.#paint(),
    });
  }

  // content: MusicXML text, or the bytes of an .mxl file as a binary string.
  async load(content) {
    await this.#osmd.load(content);
    this.#colors.clear();
    this.#osmd.render();
    this.notes = this.#readNotes();
    this.staves = [...new Set(this.notes.map((n) => n.staff))].sort((a, b) => a - b);
  }

  get title() {
    return this.#osmd.Sheet.TitleString || "Sin título";
  }

  // Steps with the notes of one staff, or of all of them if staff is null:
  // [{ position, measure, start, midis, notes }]. Times are in quarter notes from the beginning.
  steps(staff) {
    const steps = [];
    for (const note of this.notes) {
      if (staff !== null && note.staff !== staff) continue;
      let step = steps.at(-1);
      if (step?.position !== note.position) steps.push((step = { position: note.position, measure: note.measure, start: note.start, midis: [], notes: [] }));
      step.notes.push(note);
      if (!step.midis.includes(note.midi)) step.midis.push(note.midi);
    }
    return steps;
  }

  color(step, color) {
    for (const note of step.notes) {
      this.#colors.set(note.source, color);
      this.#paintNote(note.source, color);
    }
  }

  clearColors() {
    for (const note of this.#colors.keys()) this.#paintNote(note, "#000000");
    this.#colors.clear();
  }

  // Highlights a step. Returns the element of the highlight, or null when there is no step.
  highlight(step) {
    const cursor = this.#osmd.cursor;
    if (!step) {
      cursor.hide();
      return null;
    }
    if (step.position < this.#cursorAt) {
      cursor.reset();
      this.#cursorAt = 0;
    }
    for (; this.#cursorAt < step.position; this.#cursorAt++) cursor.next();
    cursor.show();
    return cursor.cursorElement;
  }

  // The step drawn closest to a point of the window.
  nearestStep(steps, x, y) {
    const distance = (step) =>
      Math.min(
        ...step.notes.map(({ source }) => {
          const box = this.#heads(source)[0]?.getBoundingClientRect();
          return box ? Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y) : Infinity;
        }),
      );
    return steps.map(distance).reduce((best, d, i, all) => (d < all[best] ? i : best), 0);
  }

  // Walks the whole score, repeats included.
  #readNotes() {
    const cursor = this.#osmd.cursor;
    const notes = [];
    this.measures = []; // [{ start, number }]
    this.extras = []; // rests, and notes held from others: like notes, but not struck
    let measure = null;
    cursor.reset();
    for (let position = 0; !cursor.Iterator.EndReached; position++, cursor.next()) {
      const start = cursor.Iterator.CurrentEnrolledTimestamp.RealValue * 4;
      if (cursor.Iterator.CurrentMeasure !== measure) {
        measure = cursor.Iterator.CurrentMeasure;
        this.measures.push({ start, number: measure.MeasureNumberXML });
      }
      for (const source of cursor.NotesUnderCursor()) {
        const staff = source.ParentStaff.idInMusicSheet;
        const written = source.Length.RealValue * 4;
        if (source.isRest() && source.PrintObject !== false) this.extras.push({ start, staff, written });
        if (source.isRest() || source.IsGraceNote || !source.Pitch) continue;
        const [drawn, head] = this.#osmd.EngravingRules.GNote(source)?.vfnote ?? [];
        const { FundamentalNote, AccidentalHalfTones, Octave } = source.Pitch;
        const note = {
          start,
          staff,
          written, // its own length, without the notes tied to it
          name: NAMES[FundamentalNote] + (ACCIDENTALS[AccidentalHalfTones] ?? "") + (Octave + 3),
          clef: drawn?.clef, // "treble", "bass"...
          line: drawn?.getKeyProps()[head].line - 1, // where it is on the staff: 0 is the lowest line
        };
        if (source.NoteTie && source.NoteTie.StartNote !== source) {
          const before = source.NoteTie.Notes[source.NoteTie.Notes.indexOf(source) - 1];
          this.extras.push({ ...note, tiedTo: start - (before?.Length.RealValue ?? 0) * 4 });
          continue;
        }
        notes.push({
          ...note,
          source,
          position,
          beats: (source.NoteTie?.Duration ?? source.Length).RealValue * 4,
          midi: source.halfTone + 12,
          measure: source.SourceMeasure.MeasureNumberXML,
        });
      }
    }
    cursor.reset();
    this.#cursorAt = 0;
    return notes;
  }

  #heads(note) {
    return this.#osmd.EngravingRules.GNote(note)?.getNoteheadSVGs?.() ?? [];
  }

  #paintNote(note, color) {
    this.#osmd.EngravingRules.GNote(note)?.setColor?.(color, {
      applyToNoteheads: true,
      applyToStem: false,
      applyToBeams: false,
      applyToFlag: false,
      applyToLedgerLines: false,
      applyToModifiers: false,
      applyToTies: false,
      applyToSlurs: false,
    });
  }

  #paint() {
    for (const [note, color] of this.#colors) this.#paintNote(note, color);
  }
}
