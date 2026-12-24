# Todo Cli

A command-line client for the todo HTTP API. It lets you add, list, complete,
reopen, and delete tasks by calling the API — it never touches the task data
directly.

## Requirements

- Node.js 18 or later (uses the built-in `fetch`).
- A running instance of the todo API (see `todo-api`'s own README for how to
  start it locally).

## Running it locally

From this directory, point the CLI at your local API with the `TODO_API_URL`
environment variable (defaults to `http://localhost:3000` if unset), then run
commands with `node bin/todo.js`:

```sh
export TODO_API_URL=http://localhost:3000   # the address your todo-api is listening on

node bin/todo.js add "Buy milk"
node bin/todo.js add "Renew passport" --due 2026-11-01
node bin/todo.js add "Buy milk" --tag home --tag urgent
node bin/todo.js add "Ship the release" --priority high
node bin/todo.js add "Write report" --group g2
node bin/todo.js add "Pack lunch" --colour blue
node bin/todo.js list
node bin/todo.js list --overdue
node bin/todo.js list --tag home
node bin/todo.js list --sort priority
node bin/todo.js list --group g2
node bin/todo.js update 1 --priority high
node bin/todo.js update 1 --note "Ask Sam about the delivery window."
node bin/todo.js update 1 --note ""
node bin/todo.js update 1 --group g2
node bin/todo.js update 1 --colour green
node bin/todo.js update 1 --colour none
node bin/todo.js complete 1
node bin/todo.js reopen 1
node bin/todo.js delete 1
node bin/todo.js group add Work
node bin/todo.js group list
node bin/todo.js group default g2
node bin/todo.js group delete g2
```

## Commands

| Command                                                              | Description                                                        |
|------------------------------------------------------------------------|------------------------------------------------------------------------|
| `add <title> [--due YYYY-MM-DD] [--tag <tag>]... [--priority <level>] [--group <id>] [--colour <name>]` | Create a new task, optionally with a due date, tags, priority, group, and colour. |
| `list [--overdue] [--tag <tag>] [--sort priority] [--group <id>]`      | Show every task, optionally filtered by overdue/tag/group or sorted by priority. |
| `update <id> [--priority <level>] [--note "<text>"] [--group <id>] [--colour <name>]` | Change an existing task's priority, note, group (moves it to another group), and/or colour. |
| `complete <id>`                                                        | Mark a task as done.                                                 |
| `reopen <id>`                                                          | Mark a task as not done.                                             |
| `delete <id>`                                                          | Delete a task.                                                        |
| `group add <name>`                                                     | Create a new group and print its id and name.                        |
| `group list`                                                           | List every group, marking the default one.                           |
| `group default <id>`                                                   | Set a group as the default.                                          |
| `group delete <id>`                                                    | Delete a group (the API refuses while it still holds todos or is the default). |

`--tag <tag>` may be given more than once on `add` to attach several tags to
the new task. `--priority <level>` accepts `low`, `normal`, or `high`; the API
defaults a task to `normal` priority when `--priority` is omitted, and rejects
any other value. `--note "<text>"` on `update` sets the task's free-text note
(up to 500 characters); passing `--note ""` clears it. A note over 500
characters is rejected with the API's error message. `--group <id>` on `add`
puts the new task in that group, defaulting to the API's current default
group when omitted; on `list`, it filters to that group's todos; on `update`,
it moves an existing task to another group.

`--colour <name>` on `add` gives the new task a colour, and on `update`
changes an existing task's colour. The accepted names are `red`, `orange`,
`yellow`, `green`, `blue` and `purple`; `--colour none` clears the colour
(on `add` it is the same as leaving the option out: a new task has no colour
unless one is given). Any other name is refused before anything is sent:
the CLI prints `Error: Unknown colour "<name>". Accepted colours: red,
orange, yellow, green, blue, purple, none.` to stderr, exits with a non-zero
status, and the task stays unchanged.

Tasks are printed as `<id>  [x] <title>` for done tasks and `<id>  [ ] <title>`
for open tasks. A task with a due date has `(due: YYYY-MM-DD)` appended, a
task with tags has `(tags: tag1, tag2)` appended, a task with `low` or `high`
priority has `(priority: low)` or `(priority: high)` appended (a
`normal`-priority task shows no priority annotation), and every task has
`(group: <name>)` appended showing its group's name (every task always has a
group, so this annotation is never omitted). A task with a colour has
`(colour: <name>)` appended at the end of its line, for example
`(colour: blue)`; a task with no colour shows nothing extra. For example
`<id>  [ ] <title> (due: 2026-11-01) (tags: home, urgent) (priority: high) (group: Work) (colour: blue)`.
A task with a note shows it on its own line beneath the title, as
`  note: <text>`; a task with no note shows nothing extra.

`list --overdue` asks the API for only the todos that are not done and past
their due date, and prints exactly what it returns. `list --tag <tag>` asks
the API for only the todos carrying that tag, and prints exactly what it
returns; combined with `--overdue`, both filters narrow the list together.
`list --sort priority` asks the API to sort the results by priority and
prints them in the order returned, without any client-side re-sorting.
`list --group <id>` asks the API for only that group's todos, and combines
with the other filters.

`group add <name>` prints `Added group <id> <name>`. `group list` prints one
line per group as `<id>  <name>`, with `(default)` appended to the current
default group. `group default <id>` prints `Default group is now <name>`.
`group delete <id>` prints `Deleted group <id>`; the API refuses to delete a
group that still holds todos or that is the current default, and the CLI
prints that refusal message to stderr instead.

If the API can't be reached, or it responds with an error (for example, an
unknown task ID), the CLI prints a message starting with `Error:` to stderr
and exits with a non-zero status instead of crashing.

## Web terminal

A small Node server serves a page where you can type the same commands (`add`,
`list`, `update`, `complete`, `reopen`, `delete`, `group add`, `group list`,
`group default`, `group delete`) in a browser and see the CLI's output, run
against `TODO_API_URL` exactly as `bin/todo.js` does locally.

```sh
export TODO_API_URL=http://localhost:3000   # the address your todo-api is listening on
node bin/web.js                             # listens on PORT (defaults to 3000)
```

Open the server's address in a browser, type a command into the input box,
and its output appears below, line by line.

Commands may be typed with or without a leading `todo` (`todo list` and
`list` do the same), and "double" or 'single' quotes keep spaces inside one
argument, as in `todo add "Pack lunch" --colour blue`.

## Running the tests

```sh
npm test
```
