# Optional local MCP companion

The browser workflow does not require an IDE agent. The optional package in `packages/scout-mcp` supplies local repository tools, isolated Git worktrees, and test execution for supported MCP clients.

The application is branded GitPick, while the published companion currently retains its compatibility name, `open-source-scout-mcp`. Do not substitute an unverified package name.

Follow the [client setup guide](../../packages/scout-mcp/docs/CLIENT_SETUP_GUIDE.md) in the GitHub repository. Review the commands and permissions before granting a local agent access. Worktree isolation is not a complete operating-system security sandbox: repository code and tests can execute commands on your machine.

Use a disposable environment for untrusted repositories. Keep secrets out of the target repository and inspect generated changes before submitting them. The companion’s local execution states are separate from the browser contribution stages.

## Start with a known configuration

Open [MCP setup in GitPick](https://rahul-pamula.github.io/gitpick/mcp-setup) for a copyable client configuration. Confirm the package source before running `npx`, merge the configuration with existing servers, and restart the MCP client.

Verify that the tools appear in your client's tool list before giving it a repository task. If you run from source, build the package first and use the absolute path to its compiled entry point. Client-specific locations and examples belong in the package guide linked above.

## Keep browser and local state distinct

GitPick's Saved, Claimed, and Review stages describe contributions. The local companion's execution sessions describe commands and worktrees on your computer. Installing MCP does not assign a GitHub issue, send a browser draft, or automatically merge a contribution.
