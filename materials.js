"use strict";

window.addEventListener("afterprint", () => {
  document.body.classList.remove("print-selected");
  document.querySelector(".print-sheet")?.remove();
});

for (const button of document.querySelectorAll("[data-print-guide]")) {
  button.hidden = false;
  button.addEventListener("click", () => {
    const guide = button.closest("[data-guide]");
    const content = guide.querySelector(".guide-content");
    const sheet = document.createElement("article");
    sheet.className = "print-sheet";
    const label = document.createElement("p");
    label.textContent = content.querySelector(".guide-print-label").textContent;
    const title = document.createElement("h1");
    title.textContent = guide.querySelector("h3").textContent;
    const topic = document.createElement("p");
    topic.textContent = document.querySelector(".unit-hero h1").textContent;
    sheet.append(label, title, topic, content.cloneNode(true));
    document.querySelector(".print-sheet")?.remove();
    document.body.append(sheet);
    document.body.classList.add("print-selected");
    window.print();
  });
}
