// The verify run. It checks the structure of the repository.
// It has no dependencies. Run it with: make verify
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const errors = [];
const isText = (value) => typeof value === "string" && value.trim() !== "";
const fail = (message) => errors.push(message);

const requiredFiles = [
  "README.md",
  "AGENTS.md",
  "Makefile",
  "docs/PLAN.md",
  "docs/DECISIONS.md",
  "docs/DONE-RECORD.md",
  "docs/OPEN-QUESTIONS.md",
  "docs/PRD.md",
  "docs/STACK.md",
  "bots/README.md",
];
for (const file of requiredFiles) {
  if (!existsSync(join(root, file))) fail(`Missing file: ${file}`);
}

// Each numbered table must count 1, 2, 3 with no gap and no repeat.
const checkNumbers = (file) => {
  const path = join(root, file);
  if (!existsSync(path)) return;
  const numbers = readFileSync(path, "utf8")
    .split("\n")
    .map((line) => /^\|\s*(\d+)\s*\|/.exec(line))
    .filter(Boolean)
    .map((match) => Number(match[1]));
  if (numbers.length === 0) fail(`${file}: no numbered rows found`);
  numbers.forEach((n, i) => {
    if (n !== i + 1) fail(`${file}: row ${i + 1} has number ${n}`);
  });
};
checkNumbers("docs/DECISIONS.md");
checkNumbers("docs/OPEN-QUESTIONS.md");

// The requirements in the PRD. Each row: ID, requirement, status, check, how we verify, blocked by, build.
// The layer of a requirement comes from the section that holds its row: "## N. Requirements of layer L".
const requirementStatuses = ["decided", "proposed", "unknown", "later"];
const checkTypes = ["test", "model", "record", "person"];
const readText = (file) => (existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : "");
// Each open question has a state in its last cell: open or closed.
const questionStates = new Map();
for (const line of readText("docs/OPEN-QUESTIONS.md").split("\n")) {
  const match = /^\|\s*(\d+)\s*\|/.exec(line);
  if (!match) continue;
  const cells = line.split("|").slice(1, -1).map((cell) => cell.trim());
  const state = cells[cells.length - 1];
  if (!["open", "closed"].includes(state)) fail(`docs/OPEN-QUESTIONS.md question ${match[1]}: the state must be "open" or "closed"`);
  questionStates.set(Number(match[1]), state);
}
const prd = readText("docs/PRD.md");
const requirements = prd
  .split("\n")
  .filter((line) => /^\| [A-Z]{3}-\d+ \|/.test(line))
  .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
if (prd && requirements.length === 0) fail("docs/PRD.md: no requirement rows found");
const seenIds = new Set();
const numbersOf = {};
const buildStates = ["not-built", "in-work", "built"];
const layerOf = new Map();
{
  let layer = null;
  for (const line of prd.split("\n")) {
    const heading = /^## \d+\. (.*)$/.exec(line);
    if (heading) layer = (/layer (\d)/.exec(heading[1]) ?? [])[1] ?? null;
    const row = /^\| ([A-Z]{3}-\d+) \|/.exec(line);
    if (row) layerOf.set(row[1], layer ? `layer ${layer}` : null);
  }
}
const partOf = (id) => layerOf.get(id);
const layers = ["layer 1", "layer 2", "layer 3"];
const progress = Object.fromEntries(layers.map((layer) => [layer, { decided: 0, proposed: 0, unknown: 0, later: 0, built: 0 }]));
// The text of each file in tests/, models/ and records/. A built requirement must have its ID in one of them.
const evidenceText = ["tests", "models", "records"]
  .filter((folder) => existsSync(join(root, folder)))
  .flatMap((folder) => readdirSync(join(root, folder), { recursive: true }).map((name) => join(root, folder, String(name))))
  .filter((path) => statSync(path).isFile())
  .map((path) => readFileSync(path, "utf8"))
  .join("\n");
for (const cells of requirements) {
  const [id, text, status, check, how, blockedBy, build] = cells;
  const bad = (message) => fail(`docs/PRD.md ${id}: ${message}`);
  if (cells.length !== 7) bad(`the row has ${cells.length} cells, not 7`);
  if (seenIds.has(id)) bad("the ID is used twice");
  seenIds.add(id);
  const [prefix, number] = id.split("-");
  (numbersOf[prefix] ??= []).push(Number(number));
  if (!layers.includes(partOf(id))) bad("the row is not in a section of layer 1, 2 or 3");
  if (!isText(text)) bad("the requirement has no text");
  if (!requirementStatuses.includes(status)) bad(`the status must be one of: ${requirementStatuses.join(", ")}`);
  else if (progress[partOf(id)]) progress[partOf(id)][status] += 1;
  if (!buildStates.includes(build)) bad(`"Build" must be one of: ${buildStates.join(", ")}`);
  if (build === "built") {
    if (progress[partOf(id)]) progress[partOf(id)].built += 1;
    if (status !== "decided") bad("a requirement that is not decided cannot be built");
    if (!new RegExp(`\\b${id}\\b`).test(evidenceText)) bad("it is built, but no file in tests/, models/ or records/ names this ID");
  }
  const checks = (check ?? "").split(",").map((item) => item.trim());
  if (checks.some((item) => !checkTypes.includes(item))) bad(`the check must be one or more of: ${checkTypes.join(", ")}`);
  if (!isText(how)) bad(`"How we verify" is empty`);
  const questions = [...(blockedBy ?? "").matchAll(/Q(\d+)/g)].map((match) => Number(match[1]));
  if (blockedBy !== "None" && questions.length === 0) bad(`"Blocked by" must be "None" or name a question, for example Q5`);
  for (const q of questions) {
    if (!questionStates.has(q)) bad(`Q${q} is not in docs/OPEN-QUESTIONS.md`);
    else if (questionStates.get(q) === "closed") bad(`Q${q} is closed, so it cannot block a requirement`);
  }
  if (status === "unknown" && questions.length === 0) bad("an unknown requirement must name the question that blocks it");
}
// The numbers of one prefix must be 1 to n, with no gap. The rows can be in different sections.
for (const [prefix, numbers] of Object.entries(numbersOf)) {
  const sorted = [...numbers].sort((a, b) => a - b);
  sorted.forEach((n, i) => {
    if (n !== i + 1) fail(`docs/PRD.md: the numbers of ${prefix} have a gap or a repeat near ${prefix}-${n}`);
  });
}
for (const part of layers) {
  const stated = new RegExp(`^\\| ${part} \\| (\\d+) \\| (\\d+) \\| (\\d+) \\| (\\d+) \\| (\\d+) \\|$`, "m").exec(prd);
  const real = progress[part];
  if (prd && !stated) fail(`docs/PRD.md: the Progress table has no row for "${part}"`);
  else if (stated) {
    const [decided, proposed, unknown, later, built] = stated.slice(1).map(Number);
    if (decided !== real.decided || proposed !== real.proposed || unknown !== real.unknown || later !== real.later || built !== real.built) {
      fail(`docs/PRD.md: the Progress row for "${part}" must be ${real.decided}, ${real.proposed}, ${real.unknown}, ${real.later}, ${real.built}`);
    }
  }
}

// Simplified Technical English: no sentence longer than 25 words.
// This check covers sentence length only. It does not check the other rules.
const maxWords = 25;
const markdownFiles = [
  "README.md",
  "AGENTS.md",
  "bots/README.md",
  ...(existsSync(join(root, "docs")) ? readdirSync(join(root, "docs")).filter((name) => name.endsWith(".md")).map((name) => `docs/${name}`) : []),
];
for (const file of markdownFiles) {
  const text = readText(file).replace(/```[\s\S]*?```/g, "");
  for (const line of text.split("\n")) {
    if (line.startsWith("#") || /^\|\s*-/.test(line)) continue;
    const parts = line.startsWith("|") ? line.split("|") : [line];
    for (const part of parts) {
      const plain = part.replace(/`[^`]*`/g, "CODE").replace(/^\s*([-*]|\d+\.)\s+/, "").replaceAll("**", "").trim();
      for (const sentence of plain.split(/(?<=[.!?])\s+/)) {
        const words = sentence.match(/[A-Za-z0-9'+\-\[\]]+/g) ?? [];
        if (words.length > maxWords) fail(`${file}: a sentence has ${words.length} words, more than ${maxWords}: "${sentence.slice(0, 60)}..."`);
      }
    }
  }
}

// Each bot folder must have a valid bot.json.
const kinds = ["master", "bot"];
const statuses = ["not-built", "in-work", "built"];
const deciders = ["jev", "model", "code", "person", "tool"];
const isTextList = (value) => Array.isArray(value) && value.length > 0 && value.every(isText);

const botsDir = join(root, "bots");
const botNames = existsSync(botsDir)
  ? readdirSync(botsDir).filter((name) => statSync(join(botsDir, name)).isDirectory())
  : [];
if (botNames.length === 0) fail("bots/: no bot folder found");

let masters = 0;
for (const folder of botNames) {
  const file = `bots/${folder}/bot.json`;
  const path = join(root, file);
  if (!existsSync(path)) {
    fail(`Missing file: ${file}`);
    continue;
  }
  let bot;
  try {
    bot = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    fail(`${file}: not valid JSON (${error.message})`);
    continue;
  }
  const bad = (message) => fail(`${file}: ${message}`);

  for (const key of ["name", "what", "model", "startedBy", "stoppedBy"]) {
    if (!isText(bot[key])) bad(`"${key}" must be text`);
  }
  if (isText(bot.name) && bot.name.toLowerCase() !== folder) bad(`"name" must match the folder "${folder}"`);
  if (!kinds.includes(bot.kind)) bad(`"kind" must be one of: ${kinds.join(", ")}`);
  if (bot.kind === "master") masters += 1;
  if (!statuses.includes(bot.status)) bad(`"status" must be one of: ${statuses.join(", ")}`);
  for (const key of ["in", "out", "rules"]) {
    if (!isTextList(bot[key])) bad(`"${key}" must be a list of text with one item or more`);
  }

  const loop = Array.isArray(bot.loop) ? bot.loop : [];
  if (loop.length === 0) bad(`"loop" must have one step or more`);
  const ids = new Set();
  for (const step of loop) {
    if (!isText(step.id) || !isText(step.title)) bad("each step needs an id and a title");
    if (ids.has(step.id)) bad(`step id "${step.id}" is used twice`);
    ids.add(step.id);
    if (!deciders.includes(step.decidedBy)) bad(`step "${step.id}": "decidedBy" must be one of: ${deciders.join(", ")}`);
    if (!statuses.includes(step.status)) bad(`step "${step.id}": bad status`);
  }

  const tools = Array.isArray(bot.tools) ? bot.tools : [];
  const toolNames = new Set();
  for (const tool of tools) {
    if (!isText(tool.name) || !isText(tool.what)) bad("each tool needs a name and a description");
    if (!statuses.includes(tool.status)) bad(`tool "${tool.name}": bad status`);
    toolNames.add(tool.name);
  }
  const skills = Array.isArray(bot.skills) ? bot.skills : [];
  for (const skill of skills) {
    if (!isText(skill.name) || !isText(skill.what)) bad("each skill needs a name and a description");
    if (!statuses.includes(skill.status)) bad(`skill "${skill.name}": bad status`);
    if (!isTextList(skill.uses)) bad(`skill "${skill.name}": "uses" must name one tool or more`);
    for (const used of skill.uses ?? []) {
      if (!toolNames.has(used)) bad(`skill "${skill.name}" uses the tool "${used}", which the bot does not have`);
    }
  }

  // A bot is built only when each of its parts is built.
  const parts = [...loop, ...tools, ...skills];
  if (bot.status === "built" && parts.some((part) => part.status !== "built")) {
    bad(`the bot is "built", but a step, a tool or a skill is not`);
  }
  if (bot.status === "not-built" && parts.some((part) => part.status !== "not-built")) {
    bad(`the bot is "not-built", but a step, a tool or a skill has a different status`);
  }
}
if (botNames.length > 0 && masters !== 1) fail(`bots/: there must be one master. Found ${masters}.`);

if (errors.length > 0) {
  console.error(`verify failed: ${errors.length} problem(s)`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}
console.log(`verify passed: ${requiredFiles.length} files, ${botNames.length} bots, ${requirements.length} requirements`);
