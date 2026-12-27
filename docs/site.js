const tabs = document.querySelectorAll("[data-tab]");
const panels = document.querySelectorAll("[data-panel]");

for (const tab of tabs) {
  tab.addEventListener("click", () => {
    const id = tab.getAttribute("data-tab");
    for (const other of tabs) other.setAttribute("aria-selected", String(other === tab));
    for (const panel of panels) panel.classList.toggle("active", panel.getAttribute("data-panel") === id);
  });
}

for (const button of document.querySelectorAll("[data-copy]")) {
  button.addEventListener("click", async () => {
    const target = document.querySelector(button.getAttribute("data-copy"));
    if (!target) return;
    await navigator.clipboard.writeText(target.innerText);
    const previous = button.textContent;
    button.textContent = "Copied";
    setTimeout(() => {
      button.textContent = previous;
    }, 1200);
  });
}

const search = document.querySelector("#tool-search");
if (search) {
  search.addEventListener("input", () => {
    const q = search.value.trim().toLowerCase();
    for (const group of document.querySelectorAll("[data-tool-group]")) {
      let visible = 0;
      for (const chip of group.querySelectorAll(".chip")) {
        const hit = !q || chip.textContent.toLowerCase().includes(q) || group.getAttribute("data-tool-group").includes(q);
        chip.classList.toggle("hidden", !hit);
        if (hit) visible += 1;
      }
      group.classList.toggle("hidden", visible === 0);
    }
  });
}
