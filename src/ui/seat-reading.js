export function installSeatReading(ctx) {
  const legend = ctx.$("#legend");
  function clear() {
    for (const node of ctx.$$(".seat-dot")) node.classList.remove("seat-peer", "seat-muted");
    legend.querySelector(".seat-hover-reading")?.remove();
  }
  legend.addEventListener("pointerover", (event) => {
    const target = event.target.closest("[data-seat-party],[data-seat-kind-key]");
    if (!target || !ctx.parliamentData) return;
    if (target.contains(event.relatedTarget)) return;
    // A multi-party trial remains the visible selection until cleared.
    if (legend.querySelector('[data-seat-party][aria-pressed="true"]')) return;
    const { seatParty: party, seatKindKey: kind } = target.dataset;
    const matches = (d) => party ? d.party === party : kind === "原住民" ? d.kind.includes(kind) : d.kind === kind;
    const seats = ctx.$$(".seat-dot"), count = seats.filter((n) => matches(n.__data__)).length;
    for (const node of seats) {
      node.classList.toggle("seat-peer", matches(node.__data__));
      node.classList.toggle("seat-muted", !matches(node.__data__));
    }
    let reading = legend.querySelector(".seat-hover-reading");
    if (!reading) { reading = document.createElement("p"); reading.className = "seat-hover-reading"; legend.append(reading); }
    reading.textContent = (party || kind) + " " + count + " / " + seats.length + " 席 · 完整國會過半門檻 57 席";
  });
  legend.addEventListener("pointerout", (event) => {
    const target = event.target.closest("[data-seat-party],[data-seat-kind-key]");
    if (target && !target.contains(event.relatedTarget)) clear();
  });
}
