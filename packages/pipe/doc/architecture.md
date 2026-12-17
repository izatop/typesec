## Architecture and concepts

State Action Model (SAM) builds typed pipelines that combine validation, actions, transforms, refinements, and state transition selection.

```text
unknown input
    -> validation
    -> action or transform
    -> transition validation
    -> state-specific handler
    -> output
```

Each stage is a plain function. A pipeline stays synchronous until a stage returns a thenable. Every later stage receives the awaited value.

A pipeline may also carry a context, which every stage receives as a second argument. That is for what a stage needs but the value flow should not carry: a repository, a clock, a snapshot taken when the run started.
