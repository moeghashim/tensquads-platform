// The verify run. It checks the structure of the repository.
// It has no dependencies. Run it with: make verify
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const errors = [];
const fail = (message) => errors.push(message);

const requiredFiles = [
  "README.md",
  "AGENTS.md",
  "Makefile",
  "docs/PLAN.md",
  "docs/DECISIONS.md",
  "docs/DONE-RECORD.md",
  "docs/OPEN-QUESTIONS.md",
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

// Each bot folder must have a valid bot.json.
const kinds = ["master", "bot"];
const statuses = ["not-built", "in-work", "built"];
const deciders = ["jev", "model", "code", "person", "tool"];
const isText = (value) => typeof value === "string" && value.trim() !== "";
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
console.log(`verify passed: ${requiredFiles.length} files, ${botNames.length} bots`);
