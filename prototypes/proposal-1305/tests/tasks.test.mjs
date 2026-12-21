import test from "node:test";
import assert from "node:assert/strict";
import { addTask, toggleTask, deleteTask, encodeTasks, decodeTasks } from "../tasks.mjs";

test("a new list is empty, without synthetic seed tasks", () => {
  assert.deepEqual(decodeTasks(null), []);
});
test("add trims input and leaves the previous list unchanged", () => {
  const before = [];
  const after = addTask(before, "  Read a book  ", "task-1");
  assert.deepEqual(after, [{ id: "task-1", text: "Read a book", completed: false }]);
  assert.deepEqual(before, []);
});
test("blank and oversized input are rejected", () => {
  const text = "a".repeat(240);
  assert.equal(addTask([], text, "task-1")[0].text, text);
  for (const invalid of ["  ", text + "a", null]) {
    assert.throws(() => addTask([], invalid, "task-1"), /between 1 and 240 characters/);
  }
});
test("completion can be toggled both ways without changing another task", () => {
  const tasks = addTask(addTask([], "First", "task-1"), "Second", "task-2");
  const done = toggleTask(tasks, "task-1");
  assert.equal(done[0].completed, true);
  assert.equal(done[1].completed, false);
  assert.deepEqual(toggleTask(done, "task-1"), tasks);
  assert.equal(tasks[0].completed, false);
});
test("delete affects only the selected task and unknown identities fail", () => {
  const tasks = addTask(addTask([], "First", "task-1"), "Second", "task-2");
  assert.deepEqual(deleteTask(tasks, "task-1"), [tasks[1]]);
  assert.throws(() => toggleTask(tasks, "unknown"), /no longer in this list/);
  assert.throws(() => deleteTask(tasks, "unknown"), /no longer in this list/);
});
test("saved data round-trips text and completion, including inert HTML-looking text", () => {
  const tasks = toggleTask(addTask([], '<img src=x onerror="alert(1)">', "task-1"), "task-1");
  assert.deepEqual(decodeTasks(encodeTasks(tasks)), tasks);
});
test("corrupt or future data is rejected, never silently converted into an empty saved list", () => {
  assert.throws(() => decodeTasks("broken-json"), SyntaxError);
  for (const value of ["null", "[]", '{"version":2,"tasks":[]}']) {
    assert.throws(() => decodeTasks(value), /Unsupported saved task list/);
  }
  assert.throws(() => decodeTasks('{"version":1,"tasks":{}}'), /Invalid saved task list/);
});
test("invalid types and duplicate identities are rejected", () => {
  const task = { id: "task-1", text: "First", completed: false };
  for (const tasks of [[task, task], [{ ...task, completed: "false" }], [{ ...task, text: " " }], [{ ...task, text: "a".repeat(241) }], [{ ...task, id: "bad id" }]]) {
    assert.throws(() => encodeTasks(tasks), /Invalid saved task list/);
    assert.throws(() => decodeTasks(JSON.stringify({ version: 1, tasks })), /Invalid saved task list/);
  }
});
test("list and serialized data bounds are explicit", () => {
  const tasks = Array.from({ length: 499 }, (_, i) => ({ id: `task-${i}`, text: "Task", completed: false }));
  const full = addTask(tasks, "Last task", "last");
  assert.equal(full.length, 500);
  assert.deepEqual(decodeTasks(encodeTasks(full)), full);
  assert.throws(() => addTask(full, "One more", "extra"), /list is full/);
  const tooMany = [...full, { id: "extra", text: "Task", completed: false }];
  assert.throws(() => encodeTasks(tooMany), /Invalid saved task list/);
  assert.throws(() => decodeTasks(JSON.stringify({ version: 1, tasks: tooMany })), /Invalid saved task list/);

  // Both inputs are valid JSON. Only the length changes.
  const atLimit = JSON.stringify({ version: 1, tasks: [] }).padEnd(512_000);
  assert.deepEqual(decodeTasks(atLimit), []);
  assert.throws(() => decodeTasks(atLimit + " "), /Invalid saved task list/);
});
