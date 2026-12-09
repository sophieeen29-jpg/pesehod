"use strict";

const ui = Object.fromEntries([...document.querySelectorAll("[id]")].map(node => [node.id, node]));
const params = new URLSearchParams(location.search);
const requestedTopic = params.get("topic");
const requestedGrade = params.get("grade");
const topicScope = Object.hasOwn(quizCatalog.topics, requestedTopic);
const gradeScope = Object.hasOwn(quizCatalog.grades, requestedGrade);
const scope = topicScope ? { type: "topic", key: requestedTopic, label: quizCatalog.topics[requestedTopic] } :
  gradeScope ? { type: "grade", key: requestedGrade, label: quizCatalog.grades[requestedGrade] } : null;
const lookup = new Map(questionBank.map(question => [question.id, question]));
const storageKey = scope ? "pedestrian-v2:quiz:1:" + scope.type + ":" + scope.key : null;
const pool = !scope ? [] : scope.type === "grade" ?
  questionBank.filter(question => question.grade === scope.key) :
  Object.keys(quizCatalog.grades).flatMap(grade =>
    questionBank.filter(question => question.grade === grade && question.topic === scope.key).slice(0, 4)
  );

let attempt = null;
let missed = [];

function shuffle(list) {
  const values = [...list];
  for (let index = values.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [values[index], values[other]] = [values[other], values[index]];
  }
  return values;
}

function readSaved() {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (!value || !Array.isArray(value.items) || value.items.length !== pool.length ||
        !value.answers || !Number.isInteger(value.index) || value.index < 0 || value.index >= pool.length) return null;
    const available = new Set(pool.map(question => question.id));
    if (new Set(value.items.map(item => item.id)).size !== pool.length ||
        !value.items.every(item => available.has(item.id) && Array.isArray(item.order) && [...item.order].sort().join(",") === "0,1,2") ||
        !Object.entries(value.answers).every(([id, answer]) => available.has(id) && Number.isInteger(answer) && answer >= 0 && answer < 3)) {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

function persist() {
  if (attempt.practice) return;
  try { localStorage.setItem(storageKey, JSON.stringify(attempt)); } catch {}
}

function clearSaved() {
  try { localStorage.removeItem(storageKey); } catch {}
}

function show(panel) {
  for (const id of ["quiz-start", "quiz-intro", "quiz-run", "quiz-result"]) {
    ui[id].hidden = id !== panel;
  }
}

function begin(questions, practice = false) {
  attempt = {
    items: shuffle(questions).map(question => ({ id: question.id, order: shuffle([0, 1, 2]) })),
    answers: {},
    index: 0,
    practice
  };
  show("quiz-run");
  renderQuestion();
}

function goTo(index) {
  attempt.index = index;
  persist();
  renderQuestion();
}

function activeQuestion() {
  return lookup.get(attempt.items[attempt.index].id);
}

function answeredCount() {
  return Object.keys(attempt.answers).length;
}

function makeOption(question, value, position) {
  const label = document.createElement("label");
  label.className = "quiz-option";
  const input = document.createElement("input");
  input.type = "radio";
  input.name = "option";
  input.value = String(value);
  const number = document.createElement("span");
  number.className = "option-number";
  number.setAttribute("aria-hidden", "true");
  number.textContent = String(position + 1) + ".";
  const copy = document.createElement("span");
  copy.textContent = question.options[value];
  const answer = attempt.answers[question.id];
  if (answer !== undefined) {
    input.disabled = true;
    input.checked = value === answer;
    if (value === 0) label.dataset.state = "right";
    if (value === answer && value !== 0) label.dataset.state = "wrong";
  }
  label.append(input, number, copy);
  return label;
}

function renderMap(count) {
  const map = ui["quiz-map"];
  map.replaceChildren();
  const firstPending = attempt.items.findIndex(item => !Object.hasOwn(attempt.answers, item.id));
  attempt.items.forEach((item, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = String(index + 1);
    const answer = attempt.answers[item.id];
    const state = answer === undefined ? "без ответа" : answer === 0 ? "верно" : "неверно";
    button.setAttribute("aria-label", "Вопрос " + (index + 1) + ", " + state);
    if (index === attempt.index) button.setAttribute("aria-current", "true");
    if (answer !== undefined) button.dataset.answer = answer === 0 ? "correct" : "incorrect";
    button.disabled = firstPending !== -1 && index > firstPending && answer === undefined;
    button.addEventListener("click", () => goTo(index));
    map.append(button);
  });
  ui["quiz-progress"].max = attempt.items.length;
  ui["quiz-progress"].value = count;
  ui["quiz-progress-copy"].textContent = "Проверено " + count + " из " + attempt.items.length;
}

function renderQuestion(focus = true) {
  const question = activeQuestion();
  const answered = Object.hasOwn(attempt.answers, question.id);
  const count = answeredCount();
  const total = attempt.items.length;
  ui["quiz-label"].textContent = (attempt.practice ? "ПОВТОРЕНИЕ ОШИБОК · " : "") + scope.label;
  ui["quiz-step"].textContent = "Вопрос " + (attempt.index + 1) + " из " + total;
  ui["question-text"].textContent = question.prompt;
  ui["quiz-options"].replaceChildren(...attempt.items[attempt.index].order.map((value, position) => 
    makeOption(question, value, position)
  ));
  ui["quiz-back"].disabled = attempt.index === 0;
  ui["quiz-check"].hidden = answered;
  ui["quiz-check"].disabled = true;
  ui["quiz-next"].hidden = !answered;
  ui["quiz-next"].textContent = count === total && attempt.index === total - 1 ? "Посмотреть результат" : "Следующий вопрос";
  const feedback = ui["quiz-feedback"];
  feedback.hidden = !answered;
  if (answered) {
    const correct = attempt.answers[question.id] === 0;
    feedback.dataset.correct = String(correct);
    const heading = document.createElement("strong");
    heading.textContent = correct ? "Верно" : "Верный ответ: " + question.options[0];
    const description = document.createElement("span");
    description.textContent = question.explanation;
    feedback.replaceChildren(heading, description);
  }
  renderMap(count);
  if (focus) ui["question-text"].focus({ preventScroll: true });
}

function result() {
  const review = ui["quiz-review"];
  review.replaceChildren();
  missed = [];
  let correct = 0;
  for (const item of attempt.items) {
    const question = lookup.get(item.id);
    const answer = attempt.answers[item.id];
    if (answer === 0) correct++;
    else missed.push(question);
    const listItem = document.createElement("li");
    const prompt = document.createElement("strong");
    prompt.textContent = question.prompt;
    const own = document.createElement("p");
    own.className = answer === 0 ? "" : "review-wrong";
    own.textContent = "Твой ответ: " + question.options[answer];
    const explanation = document.createElement("p");
    explanation.textContent = (answer === 0 ? "" : "Верный ответ: " + question.options[0] + ". ") + question.explanation;
    listItem.append(prompt, own, explanation);
    review.append(listItem);
  }
  if (!attempt.practice) clearSaved();
  ui["quiz-result-title"].textContent = correct + " из " + attempt.items.length + " верно";
  ui["quiz-result-copy"].textContent = missed.length ?
    "Разбери объяснения или отдельно повтори вопросы, в которых ошибся." :
    "Ты ответил верно на все вопросы этого теста.";
  ui["quiz-mistakes"].hidden = missed.length === 0;
  show("quiz-result");
  ui["quiz-result-title"].focus({ preventScroll: true });
}
for (const button of ui["quiz-start"].querySelectorAll("[data-grade]")) {
  button.addEventListener("click", () => { location.href = "test.html?grade=" + button.dataset.grade; });
}

function preparePrint() {
  const paper = ui["quiz-paper"];
  const sheet = document.createElement("section");
  const key = document.createElement("section");
  function add(parent, tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  }
  add(sheet, "h1", "Тест по ПДД · " + scope.label);
  add(sheet, "p", "Фамилия и имя __________________________  Класс ______  Дата __________");
  add(sheet, "p", "В каждом вопросе отметь один верный ответ.");
  add(key, "h1", "Ответы к печатному тесту · " + scope.label);
  add(key, "p", "За каждый верный ответ начисляется один балл. Всего " + pool.length + " баллов.");
  // Keep the paper key reproducible across sessions, independent of online shuffling.
  pool.forEach((question, index) => {
    let seed = 0;
    for (const character of scope.key + question.prompt) {
      seed = (31 * seed + character.charCodeAt(0)) >>> 0;
    }
    const correct = seed % question.options.length;
    const options = question.options.slice(1);
    options.splice(correct, 0, question.options[0]);
    const block = document.createElement("div");
    add(block, "strong", (index + 1) + ". " + question.prompt);
    options.forEach((option, number) => add(block, "p", (number + 1) + ") " + option));
    sheet.append(block);
    add(key, "p", (index + 1) + ". Вариант " + (correct + 1) + " — " + question.options[0]);
  });
  key.hidden = true;
  paper.append(sheet, key);
  document.body.classList.add("printable-quiz");
  ui["quiz-print-tools"].hidden = false;
  function selectKey(showKey) {
    sheet.hidden = showKey;
    key.hidden = !showKey;
  }
  for (const id of ["print-test", "print-key"]) {
    ui[id].addEventListener("click", () => {
      selectKey(id === "print-key");
      window.print();
    });
  }
  window.addEventListener("afterprint", () => selectKey(false));
}

if (scope) {
  preparePrint();
  const saved = readSaved();
  ui["quiz-intro-kind"].textContent = scope.type === "topic" ? "ИТОГОВЫЙ ТЕСТ ПО ТЕМЕ" : "ТЕСТ ПО КЛАССАМ";
  ui["quiz-intro-title"].textContent = scope.label;
  ui["quiz-intro-copy"].textContent = pool.length + " вопросов. Выбери ответ, нажми «Проверить ответ» и прочитай объяснение.";
  ui["quiz-begin"].textContent = saved ? "Начать заново" : "Начать";
  ui["quiz-resume"].hidden = !saved;
  if (scope.type === "topic") {
    const source = ui["quiz-result"].querySelector(".quiz-actions a");
    source.href = "topic-" + scope.key + ".html";
    source.textContent = "Вернуться к теме";
  }
  show("quiz-intro");

  ui["quiz-begin"].addEventListener("click", () => { clearSaved(); begin(pool); });
  ui["quiz-resume"].addEventListener("click", () => { attempt = saved; show("quiz-run"); renderQuestion(); });
  ui["quiz-options"].addEventListener("change", () => { ui["quiz-check"].disabled = false; });
  ui["quiz-answer"].addEventListener("submit", event => {
    event.preventDefault();
    const question = activeQuestion();
    const choice = ui["quiz-options"].querySelector("input:checked");
    if (!choice || Object.hasOwn(attempt.answers, question.id)) return;
    attempt.answers[question.id] = Number(choice.value);
    persist();
    renderQuestion(false);
    ui["quiz-next"].focus({ preventScroll: true });
  });
  ui["quiz-back"].addEventListener("click", () => goTo(attempt.index - 1));
  ui["quiz-next"].addEventListener("click", () => {
    if (attempt.index === attempt.items.length - 1) {
      if (answeredCount() === attempt.items.length) result();
      else goTo(attempt.items.findIndex(item => !Object.hasOwn(attempt.answers, item.id)));
    } else {
      goTo(attempt.index + 1);
    }
  });
  ui["quiz-repeat"].addEventListener("click", () => begin(pool));
  ui["quiz-mistakes"].addEventListener("click", () => begin(missed, true));

  document.addEventListener("keydown", event => {
    if (ui["quiz-run"].hidden || event.ctrlKey || event.altKey || event.metaKey || !/^[1-3]$/.test(event.key)) return;
    const input = ui["quiz-options"].querySelectorAll("input")[Number(event.key) - 1];
    if (input && !input.disabled) {
      event.preventDefault();
      input.click();
    }
  });
}
