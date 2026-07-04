# Processes

Before starting any task, ask the user which process to follow. 

| Process           | Triggers                                          | Inputs                           | Outputs                                                                                                                  | Method                                 |
|-------------------|---------------------------------------------------|----------------------------------|--------------------------------------------------------------------------------------------------------------------------|----------------------------------------|
| Bug investigation | User reports a bug, crash, or unexpected behavior | Bug description; optional logcat | Fixed code; BUGS/ and BACKLOG.md updated; CHANGES.md, SDK_DOC.md, FEEDBACK.md, CORNER_CASES.md updated as needed; commit | `.claude/methods/bug-investigation.md` |
| Feature           | User requests new functionality                   | Feature description              | Implemented feature; BACKLOG.md updated; CHANGES.md, DECISIONS.md, SPEC.md updated; commit                               | `.claude/methods/feature.md`           |
| Implementation    | User approves implementation                      | PLAN.md                          | Implemented code; PLAN.md marked up; commit per step                                                                     | `.claude/methods/implementation.md`    |
| Release           | User asks for a release                           | Codebase; CHANGES.md             | Reviewed code; updated README.md; release build                                                                          | `.claude/methods/release.md`           |
| Testing           | Before a release or after a non-trivial change    | CORNER_CASES.md                  | All scenarios verified or entries updated                                                                                | `.claude/methods/testing.md`           |

Follow the method for the active process step by step, impersonating the role indicated in the corresponding step (every time as 'senior', i.e., if you see the role is 'developer', impersonate a 'senior developer'). All roles are described in `.claude/roles.md`.

@.claude/roles.md
@.claude/methods/bug-investigation.md
@.claude/methods/bug-lifecycle.md
@.claude/methods/feature.md
@.claude/methods/implementation.md
@.claude/methods/build-and-deploy.md
@.claude/methods/release.md
@.claude/methods/testing.md

---

# File ownership

Each file is owned by a role. When editing a file (no matter outside a formal process step or not), adopt that file's owner role.
NEVER edit those files without being in the corresponding role.

| File / pattern    | Owner role            |
|-------------------|-----------------------|
| `SPEC.md`         | Requirements Engineer |
| `DECISIONS.md`    | Architect             |
| `PLAN.md`         | Architect             |
| `BACKLOG.md`      | Product Owner         |
| `BUGS/*.md`       | Triage Engineer       |
| `CHANGES.md`      | Technical Writer      |
| `FEEDBACK.md`     | Technical Writer      |
| `SDK_DOC.md`      | Technical Writer      |
| `README.md`       | Technical Writer      |
| `CORNER_CASES.md` | Test Manager          |

---

# Process banner

Start every reply with a process banner — NO EXCEPTIONS, even for short answers or questions.

- **Entering a process** (first reply where a process begins):
  ```
  # ═══ Entering the <name> process ═══
  ```
- **Mid-process** (already inside a process):
  ```
  > **<Name> process — step N — Acting as <Role>**
  ```
- **No active process**:
  ```
  > **No active process**
  ```

The banner must be the very first line of every reply.

---

# Process interruption

When a new topic arises mid-process (e.g. a bug discovered while testing a feature), push the current context to `STACK.md` before switching, then start the new process. When the new process completes, read the top frame of `STACK.md`, remove it, and offer to resume.

**Push** — append a frame to `STACK.md`:
```
## Frame N
- Process: <name>
- Step: <number> — <step name>
- Role: <role>
- Context: <one sentence: what was being done and any key finding so far>
- Resume: <concrete instruction: exactly what to do next when returning>
```

**Pop** — once the interrupting process is done, read the top frame aloud, delete it from `STACK.md`, and ask the user if they want to resume now.

If `STACK.md` has frames, add `[↩ N interrupted]` to the process banner.
