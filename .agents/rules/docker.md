# Docker context

- `.dockerignore` denies by default: its first pattern is `*`, and only what is allowed explicitly
  gets into the image. What is not allowed is forbidden.
- Allow by name, one line per file or directory the image needs, as the template does for `src`,
  `bin` and the manifests of the packages. Never allow a whole tree such as `packages/**` or
  `vendor/**`.
