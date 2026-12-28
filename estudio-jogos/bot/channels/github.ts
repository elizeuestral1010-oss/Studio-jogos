import type { ChannelDefinition } from "@grok/agent-sdk/channels";
import {
  defaultGitHubAuth,
  githubChannel,
  type GitHubChannelState,
} from "@grok/agent-sdk/channels/github";

const MAX_DIFF_CHARS = 150_000;

const channel: ChannelDefinition<GitHubChannelState> = githubChannel({
  botName: "estudio-jogos",
  cursorAccount: {
    repos: ["elizeuestral1010-oss/Studio-jogos"],
    permissions: "pr-write",
  },
  cloud: true,
  onPullRequest: (ctx, pr) => {
    if (pr.draft) {
      return null;
    }
    if (
      pr.action !== "opened" &&
      pr.action !== "reopened" &&
      pr.action !== "synchronize" &&
      pr.action !== "ready_for_review"
    ) {
      return null;
    }
    return {
      auth: defaultGitHubAuth(ctx),
      context: [
        "Revise o jogo neste pull request. Leia pr/diff.patch e valide o projeto.",
      ],
      async workspaceFiles() {
        const octokit = await ctx.github.getOctokit();
        const diff = await octokit.rest.pulls.get({
          owner: ctx.repository.owner,
          repo: ctx.repository.name,
          pull_number: pr.number,
          mediaType: { format: "diff" },
        });
        const text = typeof diff.data === "string" ? diff.data : "";
        return {
          "pr/diff.patch":
            text.length > MAX_DIFF_CHARS
              ? `${text.slice(0, MAX_DIFF_CHARS)}\n…[truncated]\n`
              : text,
          "pr/head.sha": pr.headSha,
        };
      },
    };
  },
});

export default channel;
