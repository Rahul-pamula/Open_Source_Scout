# Optional local MCP companion

The browser workflow does not require an IDE agent. The optional package in `packages/scout-mcp` supplies local repository tools, isolated Git worktrees, and test execution for supported MCP clients.

The application is branded GitPick, while the published companion currently retains its compatibility name, `open-source-scout-mcp`. Do not substitute an unverified package name.

Follow the package’s client setup guide in the GitHub repository. Review the commands and permissions before granting a local agent access. Worktree isolation is not a complete operating-system security sandbox: repository code and tests can execute commands on your machine.

Use a disposable environment for untrusted repositories. Keep secrets out of the target repository and inspect generated changes before submitting them. The companion’s local execution states are separate from the browser contribution stages.
