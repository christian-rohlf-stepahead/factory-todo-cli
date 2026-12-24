import { createApiClient } from './apiClient.js';

export function formatTask(task) {
  const done = task.completed ?? task.done;
  const marker = done ? '[x]' : '[ ]';
  const due = task.due ? ` (due: ${task.due})` : '';
  const tags = task.tags && task.tags.length > 0 ? ` (tags: ${task.tags.join(', ')})` : '';
  const priority = task.priority && task.priority !== 'normal' ? ` (priority: ${task.priority})` : '';
  const group = ` (group: ${task.groupName})`;
  const colour = task.color ? ` (colour: ${task.color})` : '';
  const note = task.note ? `\n  note: ${task.note}` : '';
  return `${task.id}  ${marker} ${task.title}${due}${tags}${priority}${group}${colour}${note}`;
}

export const COLOURS = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'];

// Turns a --colour value into the API's "color": a colour name, or null for
// "none". Anything else is refused before the API is asked, so the todo
// stays unchanged.
function parseColour(value, usage) {
  if (value === undefined) throw new Error(usage);
  if (value === 'none') return null;
  if (COLOURS.includes(value)) return value;
  throw new Error(`Unknown colour "${value}". Accepted colours: ${COLOURS.join(', ')}, none.`);
}

function formatGroup(group) {
  return `${group.id}  ${group.name}${group.isDefault ? ' (default)' : ''}`;
}

const ADD_USAGE = 'Usage: todo add <title> [--due YYYY-MM-DD] [--tag <tag>]... [--priority <level>] [--group <id>] [--colour <name>]';
const LIST_USAGE = 'Usage: todo list [--overdue] [--tag <tag>] [--sort priority] [--group <id>]';
const UPDATE_USAGE = 'Usage: todo update <id> [--priority <level>] [--note "<text>"] [--group <id>] [--colour <name>]';
const GROUP_ADD_USAGE = 'Usage: todo group add <name>';
const GROUP_DEFAULT_USAGE = 'Usage: todo group default <id>';
const GROUP_DELETE_USAGE = 'Usage: todo group delete <id>';

const USAGE = `Usage: todo <command> [arguments]

Commands:
  add <title> [--due YYYY-MM-DD] [--tag <tag>]... [--priority <level>] [--group <id>] [--colour <name>]   Add a new task, optionally with a due date, tags, priority (low, normal, or high), group, and colour
  list [--overdue] [--tag <tag>] [--sort priority] [--group <id>]                      List all tasks, optionally filtered by overdue/tag/group or sorted by priority
  update <id> [--priority <level>] [--note "<text>"] [--group <id>] [--colour <name>]  Change a task's priority (low, normal, or high), note (empty string clears it), group, and/or colour
                                                                       Colours: red, orange, yellow, green, blue, purple; --colour none clears it
  complete <id>                                                        Mark a task as done
  reopen <id>                                                          Mark a task as not done
  delete <id>                                                          Delete a task
  group add <name>                                                     Create a new group and print its id and name
  group list                                                           List every group, marking the default one
  group default <id>                                                   Set a group as the default
  group delete <id>                                                    Delete a group`;

export async function run(argv, { baseUrl, fetchImpl, stdout = console.log, stderr = console.error } = {}) {
  const client = createApiClient(baseUrl, fetchImpl);
  const [command, ...args] = argv;

  try {
    switch (command) {
      case 'add': {
        let due;
        let priority;
        let groupId;
        let colour;
        const tags = [];
        const titleArgs = [];
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '--due') {
            due = args[++i];
            if (!due) {
              throw new Error(ADD_USAGE);
            }
          } else if (args[i] === '--tag') {
            const tag = args[++i];
            if (!tag) {
              throw new Error(ADD_USAGE);
            }
            tags.push(tag);
          } else if (args[i] === '--priority') {
            priority = args[++i];
            if (!priority) {
              throw new Error(ADD_USAGE);
            }
          } else if (args[i] === '--group') {
            groupId = args[++i];
            if (!groupId) {
              throw new Error(ADD_USAGE);
            }
          } else if (args[i] === '--colour') {
            colour = parseColour(args[++i], ADD_USAGE);
          } else {
            titleArgs.push(args[i]);
          }
        }
        const title = titleArgs.join(' ').trim();
        if (!title) {
          throw new Error(ADD_USAGE);
        }
        const task = await client.addTask(title, due, tags.length > 0 ? tags : undefined, priority, groupId, colour ?? undefined);
        stdout(`Added task ${formatTask(task)}`);
        return 0;
      }

      case 'list': {
        let overdue = false;
        let tag;
        let sort;
        let group;
        for (let i = 0; i < args.length; i++) {
          if (args[i] === '--overdue') {
            overdue = true;
          } else if (args[i] === '--tag') {
            tag = args[++i];
            if (!tag) {
              throw new Error(LIST_USAGE);
            }
          } else if (args[i] === '--sort') {
            sort = args[++i];
            if (!sort) {
              throw new Error(LIST_USAGE);
            }
          } else if (args[i] === '--group') {
            group = args[++i];
            if (!group) {
              throw new Error(LIST_USAGE);
            }
          }
        }
        const tasks = await client.listTasks({ overdue, tag, sort, group });
        if (tasks.length === 0) {
          stdout('No tasks.');
        } else {
          tasks.forEach((task) => stdout(formatTask(task)));
        }
        return 0;
      }

      case 'update': {
        const id = args[0];
        if (!id) {
          throw new Error(UPDATE_USAGE);
        }
        let priority;
        let note;
        let groupId;
        let colour;
        for (let i = 1; i < args.length; i++) {
          if (args[i] === '--priority') {
            priority = args[++i];
            if (!priority) {
              throw new Error(UPDATE_USAGE);
            }
          } else if (args[i] === '--note') {
            note = args[++i];
            if (note === undefined) {
              throw new Error(UPDATE_USAGE);
            }
          } else if (args[i] === '--group') {
            groupId = args[++i];
            if (!groupId) {
              throw new Error(UPDATE_USAGE);
            }
          } else if (args[i] === '--colour') {
            colour = parseColour(args[++i], UPDATE_USAGE);
          }
        }
        if (!priority && note === undefined && !groupId && colour === undefined) {
          throw new Error(UPDATE_USAGE);
        }
        const task = await client.updateTask(id, { priority, note, groupId, color: colour });
        stdout(`Updated task ${formatTask(task)}`);
        return 0;
      }

      case 'group': {
        const [subcommand, ...subArgs] = args;
        switch (subcommand) {
          case 'add': {
            const name = subArgs.join(' ').trim();
            if (!name) {
              throw new Error(GROUP_ADD_USAGE);
            }
            const group = await client.createGroup(name);
            stdout(`Added group ${group.id} ${group.name}`);
            return 0;
          }

          case 'list': {
            const groups = await client.listGroups();
            groups.forEach((group) => stdout(formatGroup(group)));
            return 0;
          }

          case 'default': {
            const id = subArgs[0];
            if (!id) {
              throw new Error(GROUP_DEFAULT_USAGE);
            }
            const group = await client.setDefaultGroup(id);
            stdout(`Default group is now ${group.name}`);
            return 0;
          }

          case 'delete': {
            const id = subArgs[0];
            if (!id) {
              throw new Error(GROUP_DELETE_USAGE);
            }
            await client.deleteGroup(id);
            stdout(`Deleted group ${id}`);
            return 0;
          }

          default: {
            stdout(USAGE);
            return 1;
          }
        }
      }

      case 'complete':
      case 'reopen': {
        const id = args[0];
        if (!id) {
          throw new Error(`Usage: todo ${command} <id>`);
        }
        const task = await client.setTaskDone(id, command === 'complete');
        stdout(`${command === 'complete' ? 'Completed' : 'Reopened'} task ${formatTask(task)}`);
        return 0;
      }

      case 'delete': {
        const id = args[0];
        if (!id) {
          throw new Error('Usage: todo delete <id>');
        }
        await client.deleteTask(id);
        stdout(`Deleted task ${id}`);
        return 0;
      }

      default: {
        stdout(USAGE);
        return command ? 1 : 0;
      }
    }
  } catch (err) {
    stderr(`Error: ${err.message}`);
    return 1;
  }
}
